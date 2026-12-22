import type { NavidromeBackend, NavidromeServerInfo } from './backend.js';

export const NAVIDROME_LIBRARY_INTEGRATION_ID = 'io.github.nimiplatform.navidrome.library.v1';
export const NAVIDROME_LIBRARY_DISPLAY_NAME = 'Navidrome · Music Library';
export const OPENSUBSONIC_PROTOCOL_VERSION = '1.16.1';
export const OPENSUBSONIC_CLIENT_NAME = 'NimiNavidrome';

export interface SubsonicAuthCredentials {
  readonly username: string;
  readonly token?: string;
  readonly salt?: string;
  readonly password?: string;
}

export interface LibraryServerInfoOutput {
  readonly openSubsonicUrl: string;
  readonly port: number;
  readonly musicFolder: string;
  readonly status: 'ok';
  readonly serverVersion: string;
  readonly openSubsonicVersion: string;
  readonly authenticated: boolean;
  readonly scanning: boolean;
  readonly scannedSongCount: number;
  readonly scannedAlbumCount: number;
  readonly scannedArtistCount: number;
  readonly playlistCount: number;
}

export interface LibraryArtistItem {
  readonly id: string;
  readonly name: string;
  readonly albumCount: number;
}

export interface LibraryAlbumItem {
  readonly id: string;
  readonly name: string;
  readonly artist: string;
  readonly artistId?: string;
  readonly year?: number;
  readonly genre?: string;
  readonly songCount: number;
  readonly duration: number;
}

export interface LibrarySongItem {
  readonly id: string;
  readonly title: string;
  readonly artist: string;
  readonly album: string;
  readonly albumId?: string;
  readonly artistId?: string;
  readonly track?: number;
  readonly year?: number;
  readonly genre?: string;
  readonly duration: number;
  readonly bitRate?: number;
  readonly suffix?: string;
  readonly path?: string;
}

export interface LibrarySearchInput {
  readonly query: string;
  readonly artistCount?: number;
  readonly albumCount?: number;
  readonly songCount?: number;
}

export interface LibrarySearchOutput {
  readonly query: string;
  readonly artists: readonly LibraryArtistItem[];
  readonly albums: readonly LibraryAlbumItem[];
  readonly songs: readonly LibrarySongItem[];
}

export interface LibraryPlaylistItem {
  readonly id: string;
  readonly name: string;
  readonly songCount: number;
  readonly duration: number;
  readonly public: boolean;
  readonly owner?: string;
  readonly created?: string;
  readonly changed?: string;
}

export interface LibraryListPlaylistsOutput {
  readonly playlists: readonly LibraryPlaylistItem[];
}

export interface LibraryPlaylistDetailOutput extends LibraryPlaylistItem {
  readonly entries: readonly LibrarySongItem[];
}

export interface LibraryCreatePlaylistInput {
  readonly name: string;
  readonly songIds: readonly string[];
}

export interface LibraryCreatePlaylistOutput {
  readonly ok: true;
  readonly playlist: LibraryPlaylistItem;
}

export interface ScanStatusOutput {
  readonly scanning: boolean;
  readonly count: number;
  readonly folderCount?: number;
  readonly lastScan?: string;
}

interface SubsonicEnvelope {
  readonly 'subsonic-response'?: {
    readonly status?: string;
    readonly version?: string;
    readonly serverVersion?: string;
    readonly openSubsonic?: boolean;
    readonly error?: { readonly code?: number; readonly message?: string };
    readonly scanStatus?: {
      readonly scanning?: boolean;
      readonly count?: number;
      readonly folderCount?: number;
      readonly lastScan?: string;
    };
    readonly searchResult3?: {
      readonly artist?: ReadonlyArray<Record<string, unknown>>;
      readonly album?: ReadonlyArray<Record<string, unknown>>;
      readonly song?: ReadonlyArray<Record<string, unknown>>;
    };
    readonly playlists?: {
      readonly playlist?: ReadonlyArray<Record<string, unknown>>;
    };
    readonly playlist?: Record<string, unknown>;
    readonly albumList2?: {
      readonly album?: ReadonlyArray<Record<string, unknown>>;
    };
    readonly artists?: {
      readonly index?: ReadonlyArray<{ readonly artist?: ReadonlyArray<Record<string, unknown>> }>;
    };
  };
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function mapArtist(raw: Record<string, unknown>): LibraryArtistItem {
  return {
    id: asString(raw.id),
    name: asString(raw.name),
    albumCount: asNumber(raw.albumCount),
  };
}

function mapAlbum(raw: Record<string, unknown>): LibraryAlbumItem {
  return {
    id: asString(raw.id),
    name: asString(raw.name) || asString(raw.title),
    artist: asString(raw.artist),
    ...(asString(raw.artistId) ? { artistId: asString(raw.artistId) } : {}),
    ...(typeof raw.year === 'number' ? { year: raw.year } : {}),
    ...(asString(raw.genre) ? { genre: asString(raw.genre) } : {}),
    songCount: asNumber(raw.songCount),
    duration: asNumber(raw.duration),
  };
}

function mapSong(raw: Record<string, unknown>): LibrarySongItem {
  return {
    id: asString(raw.id),
    title: asString(raw.title),
    artist: asString(raw.artist),
    album: asString(raw.album),
    ...(asString(raw.albumId) ? { albumId: asString(raw.albumId) } : {}),
    ...(asString(raw.artistId) ? { artistId: asString(raw.artistId) } : {}),
    ...(typeof raw.track === 'number' ? { track: raw.track } : {}),
    ...(typeof raw.year === 'number' ? { year: raw.year } : {}),
    ...(asString(raw.genre) ? { genre: asString(raw.genre) } : {}),
    duration: asNumber(raw.duration),
    ...(typeof raw.bitRate === 'number' ? { bitRate: raw.bitRate } : {}),
    ...(asString(raw.suffix) ? { suffix: asString(raw.suffix) } : {}),
    ...(asString(raw.path) ? { path: asString(raw.path) } : {}),
  };
}

function mapPlaylist(raw: Record<string, unknown>): LibraryPlaylistItem {
  return {
    id: asString(raw.id),
    name: asString(raw.name),
    songCount: asNumber(raw.songCount),
    duration: asNumber(raw.duration),
    public: raw.public === true,
    ...(asString(raw.owner) ? { owner: asString(raw.owner) } : {}),
    ...(asString(raw.created) ? { created: asString(raw.created) } : {}),
    ...(asString(raw.changed) ? { changed: asString(raw.changed) } : {}),
  };
}

function isValidAuth(auth: SubsonicAuthCredentials | null | undefined): auth is SubsonicAuthCredentials {
  if (!auth || typeof auth.username !== 'string' || !auth.username.trim()) {
    return false;
  }
  const hasTokenAuth = Boolean(auth.token?.trim() && auth.salt?.trim());
  const hasPasswordAuth = Boolean(auth.password);
  return hasTokenAuth || hasPasswordAuth;
}

export function buildOpenSubsonicUrl(
  baseUrl: string,
  endpoint: string,
  auth: SubsonicAuthCredentials,
  params: Record<string, string | number | boolean | readonly string[] | undefined> = {},
): URL {
  const normalizedEndpoint = endpoint.endsWith('.view') ? endpoint : `${endpoint}.view`;
  const url = new URL(`/rest/${normalizedEndpoint}`, baseUrl);
  url.searchParams.set('u', auth.username);
  if (auth.token && auth.salt) {
    url.searchParams.set('t', auth.token);
    url.searchParams.set('s', auth.salt);
  } else if (auth.password) {
    url.searchParams.set('p', auth.password);
  }
  url.searchParams.set('v', OPENSUBSONIC_PROTOCOL_VERSION);
  url.searchParams.set('c', OPENSUBSONIC_CLIENT_NAME);
  url.searchParams.set('f', 'json');

  for (const [key, value] of Object.entries(params)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      for (const item of value) {
        url.searchParams.append(key, String(item));
      }
    } else {
      url.searchParams.set(key, String(value));
    }
  }
  return url;
}

export class NavidromeLibraryCompanion {
  private readonly lifetime = new AbortController();

  constructor(private readonly backend: NavidromeBackend) {}

  dispose(): void {
    if (!this.lifetime.signal.aborted) {
      this.lifetime.abort();
    }
  }

  isDisposed(): boolean {
    return this.lifetime.signal.aborted;
  }

  private assertActive(): void {
    if (this.lifetime.signal.aborted || this.backend.isStopped()) {
      throw new Error('NAVIDROME_UNAVAILABLE');
    }
  }

  private async callSubsonic(
    endpoint: string,
    auth: SubsonicAuthCredentials,
    params: Record<string, string | number | boolean | readonly string[] | undefined> = {},
  ): Promise<NonNullable<SubsonicEnvelope['subsonic-response']>> {
    this.assertActive();
    if (!isValidAuth(auth)) {
      throw new Error('NAVIDROME_AUTH_REQUIRED');
    }
    const info = await this.backend.waitForReady();
    this.assertActive();
    const url = buildOpenSubsonicUrl(info.openSubsonicUrl, endpoint, auth, params);
    let response: Response;
    try {
      response = await fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: AbortSignal.any([this.lifetime.signal, AbortSignal.timeout(15_000)]),
      });
    } catch (error) {
      if (this.lifetime.signal.aborted || this.backend.isStopped()) {
        throw new Error('NAVIDROME_UNAVAILABLE');
      }
      throw error;
    }
    if (!response.ok) {
      throw new Error('NAVIDROME_API_ERROR');
    }
    const envelope = (await response.json()) as SubsonicEnvelope;
    const body = envelope['subsonic-response'];
    if (!body || body.status !== 'ok') {
      const code = body?.error?.code;
      if (code === 40 || code === 41 || code === 50) {
        throw new Error('NAVIDROME_AUTH_REQUIRED');
      }
      throw new Error('NAVIDROME_API_ERROR');
    }
    return body;
  }

  async getServerInfo(auth?: SubsonicAuthCredentials | null): Promise<LibraryServerInfoOutput> {
    this.assertActive();
    const info: NavidromeServerInfo = await this.backend.waitForReady();
    this.assertActive();
    let serverVersion = 'Navidrome';
    let openSubsonicVersion = OPENSUBSONIC_PROTOCOL_VERSION;
    let authenticated = false;
    let scanning = false;
    let scannedSongCount = 0;
    let scannedAlbumCount = 0;
    let scannedArtistCount = 0;
    let playlistCount = 0;

    if (isValidAuth(auth)) {
      try {
        const [scanRes, artistsRes, albumsRes, playlistsRes] = await Promise.all([
          this.callSubsonic('getScanStatus', auth),
          this.callSubsonic('getArtists', auth),
          this.callSubsonic('getAlbumList2', auth, { type: 'alphabeticalByName', size: 500 }),
          this.callSubsonic('getPlaylists', auth),
        ]);
        authenticated = true;
        serverVersion = scanRes.serverVersion || serverVersion;
        openSubsonicVersion = scanRes.version || openSubsonicVersion;
        scanning = scanRes.scanStatus?.scanning === true;
        scannedSongCount = asNumber(scanRes.scanStatus?.count);
        scannedArtistCount = (artistsRes.artists?.index ?? []).reduce(
          (acc, group) => acc + (group.artist?.length ?? 0),
          0,
        );
        scannedAlbumCount = albumsRes.albumList2?.album?.length ?? 0;
        playlistCount = playlistsRes.playlists?.playlist?.length ?? 0;
      } catch {
        this.assertActive();
        // Return reachable server metadata even before the user signs in.
      }
    }

    return {
      openSubsonicUrl: info.openSubsonicUrl,
      port: info.port,
      musicFolder: info.musicFolder,
      status: 'ok',
      serverVersion,
      openSubsonicVersion,
      authenticated,
      scanning,
      scannedSongCount,
      scannedAlbumCount,
      scannedArtistCount,
      playlistCount,
    };
  }

  async ping(auth: SubsonicAuthCredentials): Promise<{ status: string; version: string; serverVersion: string; openSubsonic: boolean }> {
    const res = await this.callSubsonic('ping', auth);
    return {
      status: res.status || 'ok',
      version: res.version || OPENSUBSONIC_PROTOCOL_VERSION,
      serverVersion: res.serverVersion || '',
      openSubsonic: res.openSubsonic === true,
    };
  }

  async startScan(auth: SubsonicAuthCredentials, fullScan = false): Promise<ScanStatusOutput> {
    const res = await this.callSubsonic('startScan', auth, fullScan ? { fullScan: 'true' } : {});
    return {
      scanning: res.scanStatus?.scanning === true,
      count: asNumber(res.scanStatus?.count),
      folderCount: res.scanStatus?.folderCount,
      lastScan: res.scanStatus?.lastScan,
    };
  }

  async getScanStatus(auth: SubsonicAuthCredentials): Promise<ScanStatusOutput> {
    const res = await this.callSubsonic('getScanStatus', auth);
    return {
      scanning: res.scanStatus?.scanning === true,
      count: asNumber(res.scanStatus?.count),
      folderCount: res.scanStatus?.folderCount,
      lastScan: res.scanStatus?.lastScan,
    };
  }

  async getAlbumList2(
    auth: SubsonicAuthCredentials,
    type = 'newest',
    size = 50,
  ): Promise<readonly LibraryAlbumItem[]> {
    const res = await this.callSubsonic('getAlbumList2', auth, {
      type,
      size: Math.max(1, Math.min(500, Math.round(size))),
    });
    return (res.albumList2?.album ?? []).map(mapAlbum);
  }

  async search(
    auth: SubsonicAuthCredentials,
    input: LibrarySearchInput,
  ): Promise<LibrarySearchOutput> {
    const query = input.query.trim();
    const artistCount = Math.max(0, Math.min(100, Math.round(input.artistCount ?? 20)));
    const albumCount = Math.max(0, Math.min(100, Math.round(input.albumCount ?? 20)));
    const songCount = Math.max(0, Math.min(200, Math.round(input.songCount ?? 50)));

    const res = await this.callSubsonic('search3', auth, {
      query,
      artistCount,
      albumCount,
      songCount,
    });
    const result = res.searchResult3;
    return {
      query,
      artists: (result?.artist ?? []).map(mapArtist),
      albums: (result?.album ?? []).map(mapAlbum),
      songs: (result?.song ?? []).map(mapSong),
    };
  }

  async listPlaylists(auth: SubsonicAuthCredentials): Promise<LibraryListPlaylistsOutput> {
    const res = await this.callSubsonic('getPlaylists', auth);
    return {
      playlists: (res.playlists?.playlist ?? []).map(mapPlaylist),
    };
  }

  async getPlaylist(
    auth: SubsonicAuthCredentials,
    playlistId: string,
  ): Promise<LibraryPlaylistDetailOutput> {
    const normalizedId = playlistId.trim();
    if (!normalizedId) {
      throw new Error('NAVIDROME_INVALID_INPUT');
    }
    const res = await this.callSubsonic('getPlaylist', auth, { id: normalizedId });
    const raw = res.playlist;
    if (!raw) {
      throw new Error('NAVIDROME_API_ERROR');
    }
    const base = mapPlaylist(raw);
    const rawEntries = Array.isArray(raw.entry) ? (raw.entry as ReadonlyArray<Record<string, unknown>>) : [];
    return {
      ...base,
      entries: rawEntries.map(mapSong),
    };
  }

  async createPlaylist(
    auth: SubsonicAuthCredentials,
    input: LibraryCreatePlaylistInput,
  ): Promise<LibraryCreatePlaylistOutput> {
    const name = input.name.trim().slice(0, 128);
    if (!name) {
      throw new Error('NAVIDROME_INVALID_INPUT');
    }
    const songIds = input.songIds
      .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
      .map((id) => id.trim());

    const res = await this.callSubsonic('createPlaylist', auth, {
      name,
      ...(songIds.length > 0 ? { songId: songIds } : {}),
    });

    const created = res.playlist ? mapPlaylist(res.playlist) : null;
    if (created?.id) {
      return { ok: true, playlist: created };
    }

    const all = await this.listPlaylists(auth);
    const matched = all.playlists.find((item) => item.name === name);
    return {
      ok: true,
      playlist: matched ?? {
        id: '',
        name,
        songCount: songIds.length,
        duration: 0,
        public: false,
      },
    };
  }

  async streamTrack(
    auth: SubsonicAuthCredentials,
    songId: string,
  ): Promise<{ readonly status: number; readonly contentType: string; readonly bytes: Uint8Array }> {
    this.assertActive();
    if (!isValidAuth(auth)) {
      throw new Error('NAVIDROME_AUTH_REQUIRED');
    }
    const info = await this.backend.waitForReady();
    this.assertActive();
    const url = buildOpenSubsonicUrl(info.openSubsonicUrl, 'stream', auth, { id: songId });
    let response: Response;
    try {
      response = await fetch(url, {
        method: 'GET',
        signal: AbortSignal.any([this.lifetime.signal, AbortSignal.timeout(15_000)]),
      });
    } catch (error) {
      if (this.lifetime.signal.aborted || this.backend.isStopped()) {
        throw new Error('NAVIDROME_UNAVAILABLE');
      }
      throw error;
    }
    const bytes = new Uint8Array(await response.arrayBuffer());
    return {
      status: response.status,
      contentType: response.headers.get('content-type') || '',
      bytes,
    };
  }
}

function parseJsonObject(inputJson: string): Record<string, unknown> {
  if (!inputJson || !inputJson.trim()) {
    return {};
  }
  const parsed: unknown = JSON.parse(inputJson);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('NAVIDROME_INVALID_INPUT');
  }
  return parsed as Record<string, unknown>;
}

export async function dispatchLibraryIntegrationOperation(
  companion: NavidromeLibraryCompanion,
  operation: string,
  inputJson: string,
  auth: SubsonicAuthCredentials | null,
): Promise<unknown> {
  const input = parseJsonObject(inputJson);

  if (operation === 'library.server_info') {
    return companion.getServerInfo(auth);
  }

  if (!isValidAuth(auth)) {
    throw new Error('NAVIDROME_AUTH_REQUIRED');
  }

  if (operation === 'library.search') {
    const query = typeof input.query === 'string' ? input.query.trim() : '';
    const artistCount = typeof input.artistCount === 'number' ? input.artistCount : undefined;
    const albumCount = typeof input.albumCount === 'number' ? input.albumCount : undefined;
    const songCount = typeof input.songCount === 'number' ? input.songCount : undefined;
    return companion.search(auth, { query, artistCount, albumCount, songCount });
  }

  if (operation === 'library.list_playlists') {
    return companion.listPlaylists(auth);
  }

  if (operation === 'library.create_playlist') {
    const name = typeof input.name === 'string' ? input.name.trim() : '';
    if (!name) {
      throw new Error('NAVIDROME_INVALID_INPUT');
    }
    const songIds = Array.isArray(input.songIds)
      ? input.songIds.filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
      : [];
    return companion.createPlaylist(auth, { name, songIds });
  }

  throw new Error('NAVIDROME_UNSUPPORTED_OPERATION');
}
