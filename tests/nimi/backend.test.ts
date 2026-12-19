import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  NavidromeBackend,
  buildNavidromeBackendEnv,
  extractLiveAppConfigFromGoHtml,
  findFfmpegPath,
  hydrateNavidromeIndexHtml,
  isSandboxProtectedBackendPath,
  shouldProxyToBackend,
} from '../../src-electron/backend.js';
import {
  NavidromeLibraryCompanion,
  dispatchLibraryIntegrationOperation,
  type SubsonicAuthCredentials,
} from '../../src-electron/library-companion.js';

function generateTaggedMp3(
  ffmpegPath: string,
  outputPath: string,
  frequencyHz: number,
  tags: {
    readonly title: string;
    readonly artist: string;
    readonly album: string;
    readonly genre: string;
    readonly track: string;
    readonly date: string;
  },
): void {
  const result = spawnSync(
    ffmpegPath,
    [
      '-y',
      '-f', 'lavfi',
      '-i', `sine=frequency=${frequencyHz}:duration=1.5`,
      '-c:a', 'libmp3lame',
      '-b:a', '128k',
      '-metadata', `title=${tags.title}`,
      '-metadata', `artist=${tags.artist}`,
      '-metadata', `album_artist=${tags.artist}`,
      '-metadata', `album=${tags.album}`,
      '-metadata', `genre=${tags.genre}`,
      '-metadata', `track=${tags.track}`,
      '-metadata', `date=${tags.date}`,
      outputPath,
    ],
    { encoding: 'utf8', windowsHide: true },
  );
  if (result.status !== 0) {
    throw new Error(`ffmpeg failed to create ${outputPath}: ${result.stderr}`);
  }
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

  it('boots real navidrome.exe, scans ffmpeg-generated MP3s via TagLib, serves OpenSubsonic + CORS, and persists playlists in SQLite', async () => {
    const repoRoot = process.cwd();
    const exeName = process.platform === 'win32' ? 'navidrome.exe' : 'navidrome';
    const binaryPath = path.join(repoRoot, 'dist-electron', 'bin', exeName);
    if (!existsSync(binaryPath)) {
      throw new Error(`Expected compiled Navidrome Go binary at ${binaryPath}`);
    }

    const ffmpegPath = findFfmpegPath();
    if (!ffmpegPath) {
      throw new Error('Expected ffmpeg executable on host to generate tagged MP3 test fixtures.');
    }

    const tempProfile = mkdtempSync(path.join(os.tmpdir(), 'navidrome-vitest-'));
    const tempMusic = path.join(tempProfile, 'music-fixture');
    const albumFolder = path.join(tempMusic, 'Nimi Quartet', 'Loopback Sessions');
    mkdirSync(albumFolder, { recursive: true });

    generateTaggedMp3(ffmpegPath, path.join(albumFolder, '01-midnight-echo.mp3'), 440, {
      title: 'Midnight Echo',
      artist: 'Nimi Quartet',
      album: 'Loopback Sessions',
      genre: 'Ambient',
      track: '1',
      date: '2026',
    });
    generateTaggedMp3(ffmpegPath, path.join(albumFolder, '02-solar-drift.mp3'), 528, {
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

      // 8. Verify integration.provide dispatcher operations against real Navidrome SQLite.
      const infoOp = (await dispatchLibraryIntegrationOperation(
        companion,
        'library.server_info',
        '{}',
        auth,
      )) as { openSubsonicUrl: string; scannedSongCount: number; scannedAlbumCount: number };
      expect(infoOp.openSubsonicUrl).toBe(serverInfo.openSubsonicUrl);
      expect(infoOp.scannedSongCount).toBe(2);
      expect(infoOp.scannedAlbumCount).toBe(1);

      const searchOp = (await dispatchLibraryIntegrationOperation(
        companion,
        'library.search',
        JSON.stringify({ query: 'Midnight' }),
        auth,
      )) as { songs: Array<{ title: string }> };
      expect(searchOp.songs.some((s) => s.title === 'Midnight Echo')).toBe(true);

      const createdPlaylist = (await dispatchLibraryIntegrationOperation(
        companion,
        'library.create_playlist',
        JSON.stringify({
          name: 'Curated Loopback Focus',
          songIds: searchResult.songs.map((s) => s.id),
        }),
        auth,
      )) as { ok: true; playlist: { id: string; name: string; songCount: number } };
      expect(createdPlaylist.ok).toBe(true);
      expect(createdPlaylist.playlist.name).toBe('Curated Loopback Focus');
      expect(createdPlaylist.playlist.songCount).toBe(2);

      const listedPlaylists = (await dispatchLibraryIntegrationOperation(
        companion,
        'library.list_playlists',
        '{}',
        auth,
      )) as { playlists: Array<{ name: string; songCount: number }> };
      expect(listedPlaylists.playlists.some((p) => p.name === 'Curated Loopback Focus' && p.songCount === 2)).toBe(true);

      // 9. Verify real SQLite database file exists inside the isolated temp Nimi profile.
      expect(existsSync(path.join(tempProfile, 'navidrome-data', 'navidrome.db'))).toBe(true);
    } finally {
      await backend.stopAsync();
      await new Promise((resolve) => setTimeout(resolve, 400));
      rmSync(tempProfile, { recursive: true, force: true });
    }
  }, 45_000);
});
