import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  NavidromeBackend,
  buildNavidromeBackendEnv,
  extractLiveAppConfigFromGoHtml,
  hydrateNavidromeIndexHtml,
  isSandboxProtectedBackendPath,
  loadNavidromeHostSettings,
  saveNavidromeHostSettings,
  shouldProxyToBackend,
} from '../../src-electron/backend.js';
import {
  NavidromeLibraryCompanion,
  dispatchLibraryIntegrationOperation,
  type SubsonicAuthCredentials,
} from '../../src-electron/library-companion.js';

function encodeSynchsafe32(value: number): Buffer {
  return Buffer.from([
    (value >> 21) & 0x7f,
    (value >> 14) & 0x7f,
    (value >> 7) & 0x7f,
    value & 0x7f,
  ]);
}

function createId3v23TextFrame(frameId: string, value: string): Buffer {
  const textBytes = Buffer.from(value, 'latin1');
  const payload = Buffer.concat([Buffer.from([0x00]), textBytes]);
  const header = Buffer.alloc(10);
  header.write(frameId, 0, 4, 'ascii');
  header.writeUInt32BE(payload.length, 4);
  header.writeUInt16BE(0, 8);
  return Buffer.concat([header, payload]);
}

function generateTaggedMp3(
  outputPath: string,
  tags: {
    readonly title: string;
    readonly artist: string;
    readonly album: string;
    readonly genre: string;
    readonly track: string;
    readonly date: string;
  },
): void {
  const frames = Buffer.concat([
    createId3v23TextFrame('TIT2', tags.title),
    createId3v23TextFrame('TPE1', tags.artist),
    createId3v23TextFrame('TPE2', tags.artist),
    createId3v23TextFrame('TALB', tags.album),
    createId3v23TextFrame('TCON', tags.genre),
    createId3v23TextFrame('TRCK', tags.track),
    createId3v23TextFrame('TYER', tags.date),
  ]);
  const id3Header = Buffer.concat([
    Buffer.from('ID3', 'ascii'),
    Buffer.from([0x03, 0x00, 0x00]),
    encodeSynchsafe32(frames.length),
  ]);

  // 60 valid MPEG-1 Layer III frames (128 kbps, 44.1 kHz, stereo, 417 bytes/frame => ~1.57s)
  const frameSize = 417;
  const frameCount = 60;
  const mpegFrame = Buffer.alloc(frameSize);
  mpegFrame[0] = 0xff;
  mpegFrame[1] = 0xfb;
  mpegFrame[2] = 0x90;
  mpegFrame[3] = 0x04;
  const audioChunks = Array.from({ length: frameCount }, () => mpegFrame);

  writeFileSync(outputPath, Buffer.concat([id3Header, frames, ...audioChunks]));
}

describe('Navidrome Electron companion backend helpers', () => {
  it('builds canonical local-only ND_* env vars bound to 127.0.0.1 with insights disabled', () => {
    const env = buildNavidromeBackendEnv({
      port: 4533,
      dataFolder: 'C:\\Users\\demo\\navidrome-data',
      cacheFolder: 'C:\\Users\\demo\\navidrome-data\\cache',
      musicFolder: 'C:\\Users\\demo\\music',
      ffmpegPath: 'C:\\tools\\ffmpeg.exe',
      baseEnv: {},
    });

    expect(env.ND_ADDRESS).toBe('127.0.0.1');
    expect(env.ND_PORT).toBe('4533');
    expect(env.ND_DATAFOLDER).toBe('C:\\Users\\demo\\navidrome-data');
    expect(env.ND_CACHEFOLDER).toBe('C:\\Users\\demo\\navidrome-data\\cache');
    expect(env.ND_MUSICFOLDER).toBe('C:\\Users\\demo\\music');
    expect(env.ND_ENABLEINSIGHTSCOLLECTOR).toBe('false');
    expect(env.ND_ENABLEEXTERNALSERVICES).toBe('false');
    expect(env.ND_ENABLEGRAVATAR).toBe('false');
    expect(env.ND_AUTOIMPORTPLAYLISTS).toBe('true');
    expect(env.ND_SCANNER_SCHEDULE).toBe('0');
    expect(env.ND_EXTAUTH_TRUSTEDSOURCES).toBe('');
    expect(env.ND_FFMPEGPATH).toBe('C:\\tools\\ffmpeg.exe');
  });

  it('routes explicit Navidrome API, auth, OpenSubsonic, and ping paths to Go backend', () => {
    expect(shouldProxyToBackend('/ping')).toBe(true);
    expect(shouldProxyToBackend('/auth/login')).toBe(true);
    expect(shouldProxyToBackend('/auth/createAdmin')).toBe(true);
    expect(shouldProxyToBackend('/api/album')).toBe(true);
    expect(shouldProxyToBackend('/api/events')).toBe(true);
    expect(shouldProxyToBackend('/rest/ping.view')).toBe(true);
    expect(shouldProxyToBackend('/rest/stream')).toBe(true);
    expect(shouldProxyToBackend('/share/abc')).toBe(true);
    expect(shouldProxyToBackend('/')).toBe(false);
    expect(shouldProxyToBackend('/assets/index.js')).toBe(false);

    expect(isSandboxProtectedBackendPath('/api/song')).toBe(true);
    expect(isSandboxProtectedBackendPath('/rest/search3.view')).toBe(true);
    expect(isSandboxProtectedBackendPath('/index.html')).toBe(false);
  });

  it('extracts and hydrates Go window.__APP_CONFIG__ without corrupting dollar tokens', () => {
    const goHtml = `
      <meta name="description" content="Navidrome Music Server - v0.60.0" />
      <script>window.__APP_CONFIG__ = "{\\"version\\":\\"0.60.0\\",\\"firstTime\\":true,\\"welcome\\":\\"$& $1\\"}"</script>
    `;
    const extracted = extractLiveAppConfigFromGoHtml(goHtml);
    expect(extracted.version).toBe('v0.60.0');
    expect(extracted.appConfigLiteral).toContain('firstTime');

    const template = `
      <meta content="Navidrome Music Server - {{.Version}}" />
      <script>window.__APP_CONFIG__ = {{ .AppConfig }}</script>
      <script>window.__SHARE_INFO__ = {{ .ShareInfo }}</script>
    `;
    const hydrated = hydrateNavidromeIndexHtml(template, extracted);
    expect(hydrated).toContain('Navidrome Music Server - v0.60.0');
    expect(hydrated).toContain('\\"welcome\\":\\"$& $1\\"');
    expect(hydrated).not.toContain('{{');
  });

  it('serializes atomic host settings writes per canonical path without leaving temp files', async () => {
    const tempDir = mkdtempSync(path.join(os.tmpdir(), 'navidrome-settings-'));
    try {
      await Promise.all([
        saveNavidromeHostSettings(tempDir, { musicFolder: path.join(tempDir, 'm1'), preferredPort: 4533 }),
        saveNavidromeHostSettings(tempDir, { musicFolder: path.join(tempDir, 'm2'), preferredPort: 4534 }),
        saveNavidromeHostSettings(tempDir, { musicFolder: path.join(tempDir, 'm3'), preferredPort: 4535 }),
      ]);

      const loaded = await loadNavidromeHostSettings(tempDir);
      expect(loaded.musicFolder).toBe(path.join(tempDir, 'm3'));
      expect(loaded.preferredPort).toBe(4535);

      const entries = readdirSync(tempDir);
      expect(entries.filter((name) => name.endsWith('.tmp'))).toEqual([]);
      expect(entries).toContain('navidrome-nimi-settings.json');
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('boots real navidrome.exe, scans tagged MP3 fixtures via TagLib, serves OpenSubsonic + CORS, and persists/reopens playlists across restart', async () => {
    const repoRoot = process.cwd();
    const exeName = process.platform === 'win32' ? 'navidrome.exe' : 'navidrome';
    const binaryPath = path.join(repoRoot, 'dist-electron', 'bin', exeName);
    if (!existsSync(binaryPath)) {
      throw new Error(`Expected compiled Navidrome Go binary at ${binaryPath}`);
    }

    const tempProfile = mkdtempSync(path.join(os.tmpdir(), 'navidrome-vitest-'));
    const tempMusic = path.join(tempProfile, 'music-fixture');
    const albumFolder = path.join(tempMusic, 'Nimi Quartet', 'Loopback Sessions');
    mkdirSync(albumFolder, { recursive: true });

    generateTaggedMp3(path.join(albumFolder, '01-midnight-echo.mp3'), {
      title: 'Midnight Echo',
      artist: 'Nimi Quartet',
      album: 'Loopback Sessions',
      genre: 'Ambient',
      track: '1',
      date: '2026',
    });
    generateTaggedMp3(path.join(albumFolder, '02-solar-drift.mp3'), {
      title: 'Solar Drift',
      artist: 'Nimi Quartet',
      album: 'Loopback Sessions',
      genre: 'Ambient',
      track: '2',
      date: '2026',
    });

    const backend = new NavidromeBackend(repoRoot, tempProfile, false, {
      preferredPort: 0,
      musicFolder: tempMusic,
      startupTimeoutMs: 30_000,
    });
    const companion = new NavidromeLibraryCompanion(backend);

    try {
      const serverInfo = await backend.waitForReady();
      expect(serverInfo.port).toBeGreaterThan(0);
      expect(serverInfo.openSubsonicUrl).toBe(`http://127.0.0.1:${serverInfo.port}`);

      // 1. Verify /ping returns HTTP 200 directly on loopback.
      const pingRes = await fetch(`${serverInfo.openSubsonicUrl}/ping`);
      expect(pingRes.status).toBe(200);

      // 2. Verify embedded upstream UI /app/ renders live Go window.__APP_CONFIG__ with firstTime=true.
      const liveConfig = await backend.fetchLiveAppConfig();
      const parsedConfig = JSON.parse(JSON.parse(liveConfig.appConfigLiteral) as string) as {
        firstTime?: boolean;
        version?: string;
      };
      expect(parsedConfig.firstTime).toBe(true);

      // 3. Create real initial admin user via Navidrome's /auth/createAdmin endpoint.
      const createAdminRes = await backend.proxyRequest(
        '/auth/createAdmin',
        '',
        new Request('http://127.0.0.1:4481/auth/createAdmin', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            username: 'nimiadmin',
            password: 'nimi-test-password-123',
          }),
        }),
      );
      expect(createAdminRes.status).toBe(200);
      const adminPayload = (await createAdminRes.json()) as {
        token: string;
        username: string;
        subsonicSalt: string;
        subsonicToken: string;
        isAdmin: boolean;
      };
      expect(adminPayload.isAdmin).toBe(true);
      expect(adminPayload.token.length).toBeGreaterThan(16);
      expect(adminPayload.subsonicSalt.length).toBeGreaterThan(0);
      expect(adminPayload.subsonicToken.length).toBeGreaterThan(0);

      const auth: SubsonicAuthCredentials = {
        username: adminPayload.username,
        token: adminPayload.subsonicToken,
        salt: adminPayload.subsonicSalt,
      };

      // 4. Verify OpenSubsonic /rest/ping.view responds for Feishin with CORS headers enabled.
      const feishinPingUrl = `${serverInfo.openSubsonicUrl}/rest/ping.view?u=${encodeURIComponent(auth.username)}&t=${encodeURIComponent(auth.token!)}&s=${encodeURIComponent(auth.salt!)}&v=1.16.1&c=feishin&f=json`;
      const feishinPingRes = await fetch(feishinPingUrl, {
        headers: { Origin: 'http://127.0.0.1:4333' },
      });
      expect(feishinPingRes.status).toBe(200);
      expect(feishinPingRes.headers.get('access-control-allow-origin')).toBe('*');
      const feishinPingJson = (await feishinPingRes.json()) as {
        'subsonic-response': { status: string; openSubsonic?: boolean; version: string };
      };
      expect(feishinPingJson['subsonic-response'].status).toBe('ok');
      expect(feishinPingJson['subsonic-response'].openSubsonic).toBe(true);

      // 5. Trigger a real TagLib music folder scan via startScan.view and wait for completion.
      await companion.startScan(auth, true);
      let scanStatus = await companion.getScanStatus(auth);
      const scanDeadline = Date.now() + 20_000;
      while ((scanStatus.scanning || scanStatus.count < 2) && Date.now() < scanDeadline) {
        await new Promise((resolve) => setTimeout(resolve, 250));
        scanStatus = await companion.getScanStatus(auth);
      }
      expect(scanStatus.scanning).toBe(false);
      expect(scanStatus.count).toBe(2);

      // 6. Verify search3.view and getAlbumList2.view return the REAL TagLib-extracted ID3 tags.
      const searchResult = await companion.search(auth, { query: '' });
      expect(searchResult.songs.length).toBe(2);
      const titles = searchResult.songs.map((s) => s.title).sort();
      expect(titles).toEqual(['Midnight Echo', 'Solar Drift']);
      for (const song of searchResult.songs) {
        expect(song.artist).toBe('Nimi Quartet');
        expect(song.album).toBe('Loopback Sessions');
        expect(song.genre).toBe('Ambient');
        expect(song.duration).toBeGreaterThanOrEqual(1);
      }

      const albums = await companion.getAlbumList2(auth, 'alphabeticalByName', 20);
      expect(albums.length).toBe(1);
      expect(albums[0]!.name).toBe('Loopback Sessions');
      expect(albums[0]!.artist).toBe('Nimi Quartet');
      expect(albums[0]!.songCount).toBe(2);

      // 7. Verify stream.view streams real MP3 audio bytes from disk!
      const streamed = await companion.streamTrack(auth, searchResult.songs[0]!.id);
      expect(streamed.status).toBe(200);
      expect(streamed.contentType).toMatch(/^audio\//iu);
      expect(streamed.bytes.length).toBeGreaterThan(500);

      // 8. Verify integration.provide dispatcher operations against real Navidrome SQLite
      //    and exact Feishin collaboration contract compatibility.
      await expect(
        dispatchLibraryIntegrationOperation(companion, 'library.list_playlists', '{}', null),
      ).rejects.toThrow('NAVIDROME_AUTH_REQUIRED');

      const unauthInfo = (await dispatchLibraryIntegrationOperation(
        companion,
        'library.server_info',
        '{}',
        null,
      )) as { openSubsonicUrl: string; authenticated: boolean; status: string };
      expect(unauthInfo.openSubsonicUrl).toBe(serverInfo.openSubsonicUrl);
      expect(unauthInfo.authenticated).toBe(false);
      expect(unauthInfo.status).toBe('ok');

      const infoOp = (await dispatchLibraryIntegrationOperation(
        companion,
        'library.server_info',
        '{}',
        auth,
      )) as {
        openSubsonicUrl: string;
        port: number;
        musicFolder: string;
        status: string;
        serverVersion: string;
        openSubsonicVersion: string;
        authenticated: boolean;
        scanning: boolean;
        scannedSongCount: number;
        scannedAlbumCount: number;
        scannedArtistCount: number;
        playlistCount: number;
      };
      expect(infoOp.openSubsonicUrl).toBe(serverInfo.openSubsonicUrl);
      expect(infoOp.port).toBe(serverInfo.port);
      expect(infoOp.musicFolder).toBe(tempMusic);
      expect(infoOp.status).toBe('ok');
      expect(infoOp.serverVersion.length).toBeGreaterThan(0);
      expect(infoOp.openSubsonicVersion.length).toBeGreaterThan(0);
      expect(infoOp.authenticated).toBe(true);
      expect(infoOp.scanning).toBe(false);
      expect(infoOp.scannedSongCount).toBe(2);
      expect(infoOp.scannedAlbumCount).toBe(1);
      expect(infoOp.scannedArtistCount).toBe(1);
      expect(infoOp.playlistCount).toBe(0);

      const searchOp = (await dispatchLibraryIntegrationOperation(
        companion,
        'library.search',
        JSON.stringify({ query: 'Midnight', artistCount: 10, albumCount: 10, songCount: 30 }),
        auth,
      )) as { query: string; songs: Array<{ id: string; title: string; artist: string; album: string; duration: number }> };
      expect(searchOp.query).toBe('Midnight');
      expect(searchOp.songs.some((s) => s.title === 'Midnight Echo' && s.artist === 'Nimi Quartet')).toBe(true);

      const expectedSongIds = searchResult.songs.map((s) => s.id);
      const createdPlaylist = (await dispatchLibraryIntegrationOperation(
        companion,
        'library.create_playlist',
        JSON.stringify({
          name: 'Curated Loopback Focus',
          songIds: expectedSongIds,
        }),
        auth,
      )) as { ok: true; playlist: { id: string; name: string; songCount: number; duration: number; public: boolean } };
      expect(createdPlaylist.ok).toBe(true);
      expect(createdPlaylist.playlist.id.length).toBeGreaterThan(0);
      expect(createdPlaylist.playlist.name).toBe('Curated Loopback Focus');
      expect(createdPlaylist.playlist.songCount).toBe(2);

      const listedPlaylists = (await dispatchLibraryIntegrationOperation(
        companion,
        'library.list_playlists',
        '{}',
        auth,
      )) as { playlists: Array<{ id: string; name: string; songCount: number }> };
      expect(listedPlaylists.playlists.some((p) => p.id === createdPlaylist.playlist.id && p.name === 'Curated Loopback Focus' && p.songCount === 2)).toBe(true);

      // Reopen playlist immediately via OpenSubsonic getPlaylist.view.
      const reopenedBeforeRestart = await companion.getPlaylist(auth, createdPlaylist.playlist.id);
      expect(reopenedBeforeRestart.id).toBe(createdPlaylist.playlist.id);
      expect(reopenedBeforeRestart.name).toBe('Curated Loopback Focus');
      expect(reopenedBeforeRestart.entries.map((song) => song.id)).toEqual(expectedSongIds);

      // Disposing companion fails closed immediately with NAVIDROME_UNAVAILABLE.
      companion.dispose();
      expect(companion.isDisposed()).toBe(true);
      await expect(companion.getServerInfo(auth)).rejects.toThrow('NAVIDROME_UNAVAILABLE');

      // 9. Verify real SQLite database file exists inside the isolated temp Nimi profile.
      expect(existsSync(path.join(tempProfile, 'navidrome-data', 'navidrome.db'))).toBe(true);

      // 10. Stop backend and restart a fresh NavidromeBackend against the SAME userData profile,
      //     then verify the saved playlist and scanned tracks reopen cleanly from SQLite!
      await backend.stopAsync();
      expect(backend.isStopped()).toBe(true);

      const restartedBackend = new NavidromeBackend(repoRoot, tempProfile, false, {
        preferredPort: 0,
        musicFolder: tempMusic,
        startupTimeoutMs: 30_000,
      });
      const restartedCompanion = new NavidromeLibraryCompanion(restartedBackend);
      try {
        await restartedBackend.waitForReady();
        const playlistsAfterRestart = await restartedCompanion.listPlaylists(auth);
        expect(playlistsAfterRestart.playlists.some((p) => p.id === createdPlaylist.playlist.id && p.name === 'Curated Loopback Focus')).toBe(true);

        const reopenedAfterRestart = await restartedCompanion.getPlaylist(auth, createdPlaylist.playlist.id);
        expect(reopenedAfterRestart.id).toBe(createdPlaylist.playlist.id);
        expect(reopenedAfterRestart.name).toBe('Curated Loopback Focus');
        expect(reopenedAfterRestart.songCount).toBe(2);
        expect(reopenedAfterRestart.entries.map((song) => song.title).sort()).toEqual(['Midnight Echo', 'Solar Drift']);

        const streamAfterRestart = await restartedCompanion.streamTrack(auth, reopenedAfterRestart.entries[0]!.id);
        expect(streamAfterRestart.status).toBe(200);
        expect(streamAfterRestart.contentType).toMatch(/^audio\//iu);
        expect(streamAfterRestart.bytes.length).toBeGreaterThan(500);
      } finally {
        restartedCompanion.dispose();
        await restartedBackend.stopAsync();
      }
    } finally {
      await backend.stopAsync();
      await new Promise((resolve) => setTimeout(resolve, 400));
      rmSync(tempProfile, { recursive: true, force: true });
    }
  }, 60_000);
});
