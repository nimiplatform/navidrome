import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Disc3,
  ListMusic,
  Mic2,
  Moon,
  Music,
  Search,
  Sliders,
  Sparkles,
  Sun,
  Upload,
} from 'lucide-react';
import { AiCuratorDrawer } from '@/components/AiCuratorDrawer';
import { NavidromeLogo } from '@/components/AlbumArtwork';
import { AlbumsView } from '@/components/AlbumsView';
import { ArtistsView } from '@/components/ArtistsView';
import { PlayerBar } from '@/components/PlayerBar';
import { PlaylistsView } from '@/components/PlaylistsView';
import { SidePanel } from '@/components/SidePanel';
import { SongsView } from '@/components/SongsView';
import { StudioEqView } from '@/components/StudioEqView';
import {
  attachPassiveNimiLifecycle,
  type StreamDjCuratorOptions,
  type StreamDjCuratorResult,
} from '@/lib/nimi-adapter';
import type { CuratedPlaylistDraft } from '@/lib/nimi-dj-curator';
import { attachNavidromeIntegrationProvider } from '@/lib/nimi-integrations';
import { NavidromeAudioEngine } from '@/music/audio-engine';
import {
  clampEqGain,
  createTrackFromLocalFile,
  getEqPresetGains,
  matchEqPresetId,
  resolvePlaylistTracks,
} from '@/music/engine';
import { loadLibraryFromStorage, saveLibraryToStorage } from '@/music/seed';
import type {
  Album,
  EqGains,
  EqPresetId,
  NavidromeLibraryState,
  NowPlayingSnapshot,
  Playlist,
  Track,
} from '@/music/types';

type ActiveView = 'albums' | 'artists' | 'songs' | 'playlists' | 'eq';

export interface AppProps {
  readonly initialLibrary?: NavidromeLibraryState;
  readonly streamTurnFn?: (
    options: StreamDjCuratorOptions,
  ) => Promise<StreamDjCuratorResult>;
}

const AUDIO_FILE_EXT_RE = /\.(mp3|flac|wav|ogg|m4a)$/i;

function detectInitialTheme(): 'dark' | 'light' {
  if (typeof window === 'undefined') return 'dark';
  try {
    const saved = window.localStorage.getItem('navidrome.nimi.theme');
    if (saved === 'light' || saved === 'dark') return saved;
    if (window.matchMedia?.('(prefers-color-scheme: light)').matches) {
      return 'light';
    }
  } catch {
    // Default to dark studio
  }
  return 'dark';
}

function readAudioFileDuration(objectUrl: string): Promise<number> {
  return new Promise((resolve) => {
    if (typeof Audio === 'undefined') {
      resolve(180);
      return;
    }
    const probe = new Audio();
    const timer = window.setTimeout(() => {
      probe.src = '';
      resolve(180);
    }, 1500);
    probe.preload = 'metadata';
    probe.onloadedmetadata = () => {
      window.clearTimeout(timer);
      const dur = Number.isFinite(probe.duration) && probe.duration > 1 ? probe.duration : 180;
      probe.src = '';
      resolve(dur);
    };
    probe.onerror = () => {
      window.clearTimeout(timer);
      resolve(180);
    };
    probe.src = objectUrl;
  });
}

export const App: React.FC<AppProps> = ({ initialLibrary, streamTurnFn }) => {
  const [library, setLibrary] = useState<NavidromeLibraryState>(
    () => initialLibrary ?? loadLibraryFromStorage(),
  );
  const [activeView, setActiveView] = useState<ActiveView>('albums');
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(
    () => (initialLibrary ?? loadLibraryFromStorage()).playlists[0]?.id ?? null,
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [theme, setTheme] = useState<'dark' | 'light'>(detectInitialTheme);
  const [sidePanelTab, setSidePanelTab] = useState<'queue' | 'lyrics' | 'history' | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Playback reactive state
  const [playing, setPlaying] = useState(false);
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [durationSec, setDurationSec] = useState(() => {
    const initial = initialLibrary ?? loadLibraryFromStorage();
    const first = initial.tracks.find((t) => t.id === initial.currentTrackId) ?? initial.tracks[0];
    return first?.durationSec ?? 214;
  });

  // On-demand AI Music Curator drawer state
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [aiDrawerTab, setAiDrawerTab] = useState<'playlist' | 'liner-notes'>('playlist');
  const [aiDrawerAlbumId, setAiDrawerAlbumId] = useState<string | null>(null);
  const [abortNonce, setAbortNonce] = useState(0);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const libraryRef = useRef(library);
  const playingRef = useRef(playing);
  const currentTimeRef = useRef(currentTimeSec);
  const durationRef = useRef(durationSec);
  const nextTrackCallbackRef = useRef<() => void>(() => {});
  const engineRef = useRef<NavidromeAudioEngine | null>(null);

  libraryRef.current = library;
  playingRef.current = playing;
  currentTimeRef.current = currentTimeSec;
  durationRef.current = durationSec;

  if (!engineRef.current) {
    engineRef.current = new NavidromeAudioEngine({
      onTimeUpdate: (time, dur) => {
        setCurrentTimeSec(time);
        setDurationSec(dur);
      },
      onPlayStateChange: (isPlaying) => {
        setPlaying(isPlaying);
      },
      onEnded: () => {
        nextTrackCallbackRef.current();
      },
    });
  }
  const engine = engineRef.current;

  // Apply theme attribute to document root
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      window.localStorage.setItem('navidrome.nimi.theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  // Persist library state locally
  useEffect(() => {
    saveLibraryToStorage(library);
  }, [library]);

  // Initialize engine with loaded track, volume, and EQ gains
  useEffect(() => {
    const initialTrack =
      library.tracks.find((t) => t.id === library.currentTrackId) ?? library.tracks[0] ?? null;
    engine.setVolume(library.volume);
    engine.setEqGains(library.eqGains);
    if (initialTrack) {
      engine.loadTrack(initialTrack, false);
    }
    return () => {
      engine.dispose();
    };
    // Mount-only initialization
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Passive Nimi lifecycle & Cross-App Integration provider
  useEffect(() => {
    const detachLifecycle = attachPassiveNimiLifecycle({
      onAbortInFlightWork: () => {
        setAbortNonce((n) => n + 1);
      },
      // NEVER wipe local music library, playlists, queue, EQ, or scrobbles
      onAccountSessionCleared: () => {
        setAbortNonce((n) => n + 1);
      },
    });

    const detachIntegration = attachNavidromeIntegrationProvider({
      reader: {
        readLibrary: () => libraryRef.current,
        readNowPlaying: (): NowPlayingSnapshot => {
          const lib = libraryRef.current;
          const active = lib.currentTrackId
            ? lib.tracks.find((t) => t.id === lib.currentTrackId) ?? null
            : null;
          return {
            playing: playingRef.current,
            currentTimeSec: currentTimeRef.current,
            durationSec: durationRef.current,
            track: active,
            eqPreset: lib.eqPreset,
            volume: lib.volume,
            queueLength: lib.queueTrackIds.length,
          };
        },
      },
    });

    return () => {
      detachLifecycle();
      detachIntegration();
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = window.setTimeout(() => setToastMessage(null), 4000);
    return () => window.clearTimeout(t);
  }, [toastMessage]);

  const recordPlayScrobble = useCallback((track: Track) => {
    const nowIso = new Date().toISOString();
    setLibrary((prev) => ({
      ...prev,
      tracks: prev.tracks.map((t) =>
        t.id === track.id
          ? { ...t, playCount: t.playCount + 1, lastPlayedAt: nowIso }
          : t,
      ),
      scrobbles: [
        {
          id: `scr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          trackId: track.id,
          title: track.title,
          artist: track.artist,
          album: track.album,
          playedAt: nowIso,
        },
        ...prev.scrobbles,
      ].slice(0, 100),
    }));
  }, []);

  const handlePlayTrack = useCallback(
    (trackId: string, queueIds?: readonly string[]) => {
      const target = libraryRef.current.tracks.find((t) => t.id === trackId);
      if (!target) return;

      setLibrary((prev) => ({
        ...prev,
        currentTrackId: trackId,
        queueTrackIds:
          queueIds && queueIds.length > 0
            ? [...queueIds]
            : prev.queueTrackIds.includes(trackId)
              ? prev.queueTrackIds
              : [...prev.queueTrackIds, trackId],
      }));

      engine.loadTrack(target, true);
      recordPlayScrobble(target);
    },
    [engine, recordPlayScrobble],
  );

  const handleTogglePlay = useCallback(() => {
    if (engine.isPlaying()) {
      engine.pause();
      return;
    }
    const lib = libraryRef.current;
    const active =
      lib.tracks.find((t) => t.id === lib.currentTrackId) ?? lib.tracks[0] ?? null;
    if (!active) return;

    if (engine.getCurrentTime() === 0) {
      engine.loadTrack(active, true);
      recordPlayScrobble(active);
    } else {
      void engine.play();
    }
  }, [engine, recordPlayScrobble]);

  const handleNextTrack = useCallback(
    (autoTriggered: boolean = false) => {
      const lib = libraryRef.current;
      const queue = lib.queueTrackIds.length > 0 ? lib.queueTrackIds : lib.tracks.map((t) => t.id);
      if (queue.length === 0) return;

      const currentIdx = lib.currentTrackId ? queue.indexOf(lib.currentTrackId) : -1;

      if (autoTriggered && lib.repeat === 'one' && lib.currentTrackId) {
        handlePlayTrack(lib.currentTrackId);
        return;
      }

      if (lib.shuffle && queue.length > 1) {
        const candidates = queue.filter((id) => id !== lib.currentTrackId);
        const pick = candidates[Math.floor(Math.random() * candidates.length)] ?? queue[0];
        handlePlayTrack(pick);
        return;
      }

      const nextIdx = currentIdx + 1;
      if (nextIdx < queue.length) {
        handlePlayTrack(queue[nextIdx]);
      } else if (lib.repeat === 'all' || !autoTriggered) {
        handlePlayTrack(queue[0]);
      }
    },
    [handlePlayTrack],
  );

  useEffect(() => {
    nextTrackCallbackRef.current = () => handleNextTrack(true);
  }, [handleNextTrack]);

  const handlePreviousTrack = useCallback(() => {
    if (engine.getCurrentTime() > 4) {
      engine.seek(0);
      return;
    }
    const lib = libraryRef.current;
    const queue = lib.queueTrackIds.length > 0 ? lib.queueTrackIds : lib.tracks.map((t) => t.id);
    if (queue.length === 0) return;
    const currentIdx = lib.currentTrackId ? queue.indexOf(lib.currentTrackId) : 0;
    const prevIdx = currentIdx <= 0 ? queue.length - 1 : currentIdx - 1;
    handlePlayTrack(queue[prevIdx]);
  }, [engine, handlePlayTrack]);

  const handleSeek = useCallback(
    (timeSec: number) => {
      engine.seek(timeSec);
    },
    [engine],
  );

  const handleVolumeChange = useCallback(
    (vol: number) => {
      const clamped = Math.max(0, Math.min(1, vol));
      engine.setVolume(clamped);
      setLibrary((prev) => ({ ...prev, volume: clamped }));
    },
    [engine],
  );

  const handleSelectEqPreset = useCallback(
    (preset: EqPresetId) => {
      const gains = getEqPresetGains(preset);
      engine.setEqGains(gains);
      setLibrary((prev) => ({ ...prev, eqPreset: preset, eqGains: gains }));
    },
    [engine],
  );

  const handleChangeEqBand = useCallback(
    (bandIndex: number, gainDb: number) => {
      const clamped = clampEqGain(gainDb);
      engine.setEqBand(bandIndex, clamped);
      setLibrary((prev) => {
        const nextGains = [...prev.eqGains] as EqGains;
        nextGains[bandIndex] = clamped;
        return {
          ...prev,
          eqGains: nextGains,
          eqPreset: matchEqPresetId(nextGains),
        };
      });
    },
    [engine],
  );

  const handleToggleFavorite = useCallback((trackId: string) => {
    setLibrary((prev) => ({
      ...prev,
      tracks: prev.tracks.map((t) =>
        t.id === trackId ? { ...t, favorite: !t.favorite } : t,
      ),
    }));
  }, []);

  const handleSetRating = useCallback((trackId: string, rating: Track['rating']) => {
    setLibrary((prev) => ({
      ...prev,
      tracks: prev.tracks.map((t) => (t.id === trackId ? { ...t, rating } : t)),
    }));
  }, []);

  const handleQueueTracks = useCallback(
    (trackIds: readonly string[]) => {
      if (trackIds.length === 0) return;
      setLibrary((prev) => {
        const next = [...prev.queueTrackIds];
        for (const id of trackIds) {
          if (!next.includes(id)) next.push(id);
        }
        return { ...prev, queueTrackIds: next };
      });
      showToast(`Added ${trackIds.length} ${trackIds.length === 1 ? 'track' : 'tracks'} to Play Queue.`);
    },
    [showToast],
  );

  const handleRemoveFromQueue = useCallback((trackId: string) => {
    setLibrary((prev) => ({
      ...prev,
      queueTrackIds: prev.queueTrackIds.filter((id) => id !== trackId),
    }));
  }, []);

  const handlePlayPlaylist = useCallback(
    (playlist: Playlist) => {
      const resolved = resolvePlaylistTracks(playlist, libraryRef.current.tracks);
      if (resolved.length === 0) return;
      handlePlayTrack(
        resolved[0].id,
        resolved.map((t) => t.id),
      );
      if (playlist.recommendedEqPreset) {
        handleSelectEqPreset(playlist.recommendedEqPreset);
      }
    },
    [handlePlayTrack, handleSelectEqPreset],
  );

  const handleCreatePlaylist = useCallback(
    (name: string, description: string, trackIds: readonly string[]) => {
      const nowIso = new Date().toISOString();
      const newPlaylist: Playlist = {
        id: `pl-custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name,
        description,
        kind: 'custom',
        trackIds: [...trackIds],
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setLibrary((prev) => ({
        ...prev,
        playlists: [...prev.playlists, newPlaylist],
      }));
      setSelectedPlaylistId(newPlaylist.id);
    },
    [],
  );

  const handleDeletePlaylist = useCallback((playlistId: string) => {
    setLibrary((prev) => ({
      ...prev,
      playlists: prev.playlists.filter((p) => p.id !== playlistId),
    }));
  }, []);

  const handleAddTrackToPlaylist = useCallback(
    (playlistId: string, trackId: string) => {
      setLibrary((prev) => ({
        ...prev,
        playlists: prev.playlists.map((p) =>
          p.id === playlistId && !p.trackIds.includes(trackId)
            ? { ...p, trackIds: [...p.trackIds, trackId], updatedAt: new Date().toISOString() }
            : p,
        ),
      }));
      showToast('Track added to playlist.');
    },
    [showToast],
  );

  const handleRemoveTrackFromPlaylist = useCallback((playlistId: string, trackId: string) => {
    setLibrary((prev) => ({
      ...prev,
      playlists: prev.playlists.map((p) =>
        p.id === playlistId
          ? {
              ...p,
              trackIds: p.trackIds.filter((id) => id !== trackId),
              updatedAt: new Date().toISOString(),
            }
          : p,
      ),
    }));
  }, []);

  const handleSaveAiPlaylist = useCallback(
    (draft: CuratedPlaylistDraft) => {
      const nowIso = new Date().toISOString();
      const newPlaylist: Playlist = {
        id: `pl-ai-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: draft.name,
        description: draft.curatorNotes,
        kind: 'ai',
        trackIds: [...draft.trackIds],
        recommendedEqPreset: draft.recommendedEqPreset,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const eqGains = getEqPresetGains(draft.recommendedEqPreset);
      engine.setEqGains(eqGains);

      setLibrary((prev) => ({
        ...prev,
        playlists: [...prev.playlists, newPlaylist],
        queueTrackIds: [...draft.trackIds],
        currentTrackId: draft.trackIds[0] ?? prev.currentTrackId,
        eqPreset: draft.recommendedEqPreset,
        eqGains,
      }));
      setSelectedPlaylistId(newPlaylist.id);

      const firstTrack = libraryRef.current.tracks.find((t) => t.id === draft.trackIds[0]);
      if (firstTrack) {
        engine.loadTrack(firstTrack, false);
      }
      showToast(`Saved AI playlist "${draft.name}" & queued ${draft.trackIds.length} tracks.`);
    },
    [engine, showToast],
  );

  const handleImportAudioFiles = useCallback(
    async (files: FileList | readonly File[]) => {
      const audioFiles = Array.from(files).filter(
        (f) => AUDIO_FILE_EXT_RE.test(f.name) || f.type.startsWith('audio/'),
      );
      if (audioFiles.length === 0) {
        showToast('Drop .flac, .mp3, .wav, .ogg, or .m4a audio files for local lossless playback.');
        return;
      }

      const existingCount = libraryRef.current.tracks.filter(
        (t) => t.albumId === 'alb-local-imports',
      ).length;

      const createdTracks: Track[] = [];
      for (let i = 0; i < audioFiles.length; i += 1) {
        const file = audioFiles[i];
        const objectUrl = URL.createObjectURL(file);
        const dur = await readAudioFileDuration(objectUrl);
        createdTracks.push(
          createTrackFromLocalFile({
            id: `trk-local-${Date.now()}-${i}`,
            fileName: file.name,
            objectUrl,
            durationSec: dur,
            trackNumber: existingCount + i + 1,
          }),
        );
      }

      const importAlbum: Album = {
        id: 'alb-local-imports',
        title: 'Local Studio Imports',
        artist: 'Your Device Files',
        year: new Date().getFullYear(),
        genre: 'Local Audio',
        codecBadge: createdTracks[0]?.codecBadge ?? 'FLAC / Local',
        coverMotif: 'imported',
        accentFrom: '#0f2942',
        accentTo: '#0284c7',
        accentRing: '#38bdf8',
        linerNotes:
          'Local audio files dropped directly into Navidrome for browser-native Web Audio playback through the 5-Band Parametric Equalizer.',
      };

      setLibrary((prev) => {
        const hasImportAlbum = prev.albums.some((a) => a.id === 'alb-local-imports');
        return {
          ...prev,
          albums: hasImportAlbum ? prev.albums : [importAlbum, ...prev.albums],
          tracks: [...createdTracks, ...prev.tracks],
          queueTrackIds: [...createdTracks.map((t) => t.id), ...prev.queueTrackIds],
          currentTrackId: createdTracks[0].id,
        };
      });

      engine.loadTrack(createdTracks[0], true);
      showToast(
        `Loaded ${createdTracks.length} local audio ${createdTracks.length === 1 ? 'file' : 'files'} — playing now.`,
      );
    },
    [engine, showToast],
  );

  const activeTrack = useMemo(
    () =>
      library.tracks.find((t) => t.id === library.currentTrackId) ??
      library.tracks[0] ??
      null,
    [library.tracks, library.currentTrackId],
  );

  const activeAlbum = useMemo(
    () => (activeTrack ? library.albums.find((a) => a.id === activeTrack.albumId) : undefined),
    [library.albums, activeTrack],
  );

  const queueTracks = useMemo(() => {
    const byId = new Map(library.tracks.map((t) => [t.id, t]));
    return library.queueTrackIds
      .map((id) => byId.get(id))
      .filter((t): t is Track => Boolean(t));
  }, [library.tracks, library.queueTrackIds]);

  const customPlaylists = useMemo(
    () => library.playlists.filter((p) => p.kind !== 'smart'),
    [library.playlists],
  );

  return (
    <div
      className="flex min-h-screen flex-col"
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        if (e.dataTransfer.files?.length) {
          void handleImportAudioFiles(e.dataTransfer.files);
        }
      }}
    >
      {/* Hidden local audio file picker */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".mp3,.flac,.wav,.ogg,.m4a,audio/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) {
            void handleImportAudioFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />

      {/* Full-window drag-and-drop audio overlay */}
      {dragOver && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-sky-950/75 backdrop-blur-sm pointer-events-none">
          <div className="rounded-3xl border-2 border-dashed border-sky-400 bg-slate-950/90 px-10 py-8 text-center text-white space-y-2 shadow-2xl">
            <Upload className="h-10 w-10 mx-auto text-sky-400" />
            <div className="text-lg font-extrabold">Drop Local Audio Files to Play</div>
            <div className="text-xs text-sky-200">
              FLAC · MP3 · WAV · OGG · M4A — instant browser-native Web Audio playback
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-1 min-h-0">
        {/* Left Navigation Sidebar (Authentic Navidrome Dark Rail) */}
        <aside
          className="hidden md:flex w-60 shrink-0 flex-col border-r"
          style={{
            backgroundColor: 'var(--bg-sidebar)',
            borderColor: 'var(--border-sidebar)',
            color: 'var(--text-sidebar)',
          }}
        >
          <div
            className="flex items-center gap-3 border-b px-4 py-4"
            style={{ borderColor: 'var(--border-sidebar)' }}
          >
            <NavidromeLogo className="h-8 w-8 shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-extrabold tracking-tight leading-tight">Navidrome</div>
              <div className="text-[11px] truncate" style={{ color: 'var(--text-sidebar-muted)' }}>
                Hi-Fi Music Studio
              </div>
            </div>
          </div>

          <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Primary library navigation">
            <div className="space-y-1">
              <div className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-sidebar-muted)' }}>
                Library
              </div>

              <button
                type="button"
                data-testid="navi-nav-albums"
                onClick={() => setActiveView('albums')}
                className="w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-bold transition-colors cursor-pointer"
                style={{
                  backgroundColor:
                    activeView === 'albums' ? 'var(--bg-sidebar-active)' : undefined,
                  color: activeView === 'albums' ? '#ffffff' : 'var(--text-sidebar)',
                }}
              >
                <span className="inline-flex items-center gap-2.5">
                  <Disc3 className="h-4 w-4 text-sky-400" />
                  Albums
                </span>
                <span className="text-[10px] tabular-nums opacity-75">{library.albums.length}</span>
              </button>

              <button
                type="button"
                data-testid="navi-nav-artists"
                onClick={() => setActiveView('artists')}
                className="w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-bold transition-colors cursor-pointer"
                style={{
                  backgroundColor:
                    activeView === 'artists' ? 'var(--bg-sidebar-active)' : undefined,
                  color: activeView === 'artists' ? '#ffffff' : 'var(--text-sidebar)',
                }}
              >
                <span className="inline-flex items-center gap-2.5">
                  <Mic2 className="h-4 w-4 text-sky-400" />
                  Artists
                </span>
              </button>

              <button
                type="button"
                data-testid="navi-nav-songs"
                onClick={() => setActiveView('songs')}
                className="w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-bold transition-colors cursor-pointer"
                style={{
                  backgroundColor:
                    activeView === 'songs' ? 'var(--bg-sidebar-active)' : undefined,
                  color: activeView === 'songs' ? '#ffffff' : 'var(--text-sidebar)',
                }}
              >
                <span className="inline-flex items-center gap-2.5">
                  <Music className="h-4 w-4 text-sky-400" />
                  Songs
                </span>
                <span className="text-[10px] tabular-nums opacity-75">{library.tracks.length}</span>
              </button>

              <button
                type="button"
                data-testid="navi-nav-playlists"
                onClick={() => setActiveView('playlists')}
                className="w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-bold transition-colors cursor-pointer"
                style={{
                  backgroundColor:
                    activeView === 'playlists' ? 'var(--bg-sidebar-active)' : undefined,
                  color: activeView === 'playlists' ? '#ffffff' : 'var(--text-sidebar)',
                }}
              >
                <span className="inline-flex items-center gap-2.5">
                  <ListMusic className="h-4 w-4 text-sky-400" />
                  Playlists
                </span>
                <span
                  data-testid="navi-playlist-count"
                  className="rounded-full px-2 py-0.5 text-[10px] font-extrabold tabular-nums"
                  style={{ backgroundColor: 'rgba(0, 133, 255, 0.28)', color: '#93c5fd' }}
                >
                  {library.playlists.length}
                </span>
              </button>

              <button
                type="button"
                data-testid="navi-nav-eq"
                onClick={() => setActiveView('eq')}
                className="w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-bold transition-colors cursor-pointer"
                style={{
                  backgroundColor:
                    activeView === 'eq' ? 'var(--bg-sidebar-active)' : undefined,
                  color: activeView === 'eq' ? '#ffffff' : 'var(--text-sidebar)',
                }}
              >
                <span className="inline-flex items-center gap-2.5">
                  <Sliders className="h-4 w-4 text-sky-400" />
                  Studio EQ &amp; Live FFT
                </span>
              </button>
            </div>

            {/* Quick Playlists Rail */}
            <div className="space-y-1">
              <div className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-sidebar-muted)' }}>
                Quick Playlists
              </div>
              {library.playlists.map((pl) => (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => {
                    setSelectedPlaylistId(pl.id);
                    setActiveView('playlists');
                  }}
                  className="w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11px] font-medium transition-colors hover:bg-white/5 cursor-pointer"
                  style={{ color: 'var(--text-sidebar-muted)' }}
                >
                  <span className="truncate">{pl.name}</span>
                  <span className="text-[10px] tabular-nums shrink-0 opacity-75">
                    {resolvePlaylistTracks(pl, library.tracks).length}
                  </span>
                </button>
              ))}
            </div>
          </nav>

          {/* Local Drop Import Card */}
          <div className="border-t p-3" style={{ borderColor: 'var(--border-sidebar)' }}>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full flex items-center justify-center gap-2 rounded-xl border border-dashed px-3 py-2.5 text-xs font-semibold transition-colors hover:bg-white/5 cursor-pointer"
              style={{
                borderColor: 'rgba(147, 197, 253, 0.35)',
                color: '#bae6fd',
              }}
            >
              <Upload className="h-3.5 w-3.5" />
              Import FLAC / MP3 / WAV
            </button>
          </div>
        </aside>

        {/* Main Content Column */}
        <div className="flex flex-1 flex-col min-w-0">
          {/* Clean Studio Top Header (Zero permanent Nimi status bars or model pills) */}
          <header
            className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b backdrop-blur-md px-5 py-3"
            style={{
              backgroundColor: 'var(--bg-header)',
              borderColor: 'var(--border-card)',
            }}
          >
            <div className="flex items-center gap-3 flex-1 min-w-[200px] max-w-md">
              <div className="md:hidden flex items-center gap-2 shrink-0">
                <NavidromeLogo className="h-7 w-7" />
              </div>
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5"
                  style={{ color: 'var(--text-muted)' }}
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search songs, albums, artists, codecs..."
                  className="nd-input w-full rounded-xl py-1.5 pl-8 pr-3 text-xs"
                  aria-label="Search music library"
                />
              </div>
            </div>

            {/* Mobile compact nav */}
            <div className="flex md:hidden items-center gap-1 overflow-x-auto">
              {(
                [
                  { id: 'albums', label: 'Albums' },
                  { id: 'songs', label: 'Songs' },
                  { id: 'playlists', label: 'Playlists' },
                  { id: 'eq', label: 'EQ' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveView(item.id)}
                  className="rounded-lg px-2.5 py-1 text-xs font-bold cursor-pointer"
                  style={
                    activeView === item.id
                      ? { backgroundColor: 'var(--nd-accent-soft)', color: 'var(--nd-accent)' }
                      : { color: 'var(--text-muted)' }
                  }
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
                className="nd-btn-secondary rounded-xl p-2 cursor-pointer"
                aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
                title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} studio mode`}
              >
                {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>

              <button
                type="button"
                data-testid="navi-open-ai-btn"
                onClick={() => {
                  setAiDrawerTab('playlist');
                  setAiDrawerAlbumId(null);
                  setAiDrawerOpen(true);
                }}
                className="nd-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" />
                AI Curator
              </button>
            </div>
          </header>

          {toastMessage && (
            <div
              className="mx-5 mt-3 rounded-xl border px-3.5 py-2 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--nd-accent-soft)',
                borderColor: 'var(--nd-accent)',
                color: 'var(--nd-accent)',
              }}
            >
              {toastMessage}
            </div>
          )}

          {/* Workspace Body + Optional Queue/Lyrics Side Panel */}
          <div className="flex flex-1 min-h-0">
            <main className="flex-1 overflow-y-auto p-5 md:p-6">
              {activeView === 'albums' && (
                <AlbumsView
                  albums={library.albums}
                  tracks={library.tracks}
                  currentTrackId={library.currentTrackId}
                  playing={playing}
                  searchQuery={searchQuery}
                  onPlayTrack={handlePlayTrack}
                  onQueueTracks={handleQueueTracks}
                  onToggleFavorite={handleToggleFavorite}
                  onOpenLinerNotes={(album) => {
                    setAiDrawerTab('liner-notes');
                    setAiDrawerAlbumId(album.id);
                    setAiDrawerOpen(true);
                  }}
                  onTriggerFileImport={() => fileInputRef.current?.click()}
                />
              )}

              {activeView === 'artists' && (
                <ArtistsView
                  tracks={library.tracks}
                  albums={library.albums}
                  searchQuery={searchQuery}
                  onPlayTrack={handlePlayTrack}
                  onQueueTracks={handleQueueTracks}
                />
              )}

              {activeView === 'songs' && (
                <SongsView
                  tracks={library.tracks}
                  customPlaylists={customPlaylists}
                  currentTrackId={library.currentTrackId}
                  playing={playing}
                  searchQuery={searchQuery}
                  onPlayTrack={handlePlayTrack}
                  onQueueTracks={handleQueueTracks}
                  onToggleFavorite={handleToggleFavorite}
                  onSetRating={handleSetRating}
                  onAddTrackToPlaylist={handleAddTrackToPlaylist}
                />
              )}

              {activeView === 'playlists' && (
                <PlaylistsView
                  playlists={library.playlists}
                  tracks={library.tracks}
                  selectedPlaylistId={selectedPlaylistId}
                  currentTrackId={library.currentTrackId}
                  onSelectPlaylist={setSelectedPlaylistId}
                  onPlayPlaylist={handlePlayPlaylist}
                  onCreatePlaylist={handleCreatePlaylist}
                  onDeletePlaylist={handleDeletePlaylist}
                  onRemoveTrackFromPlaylist={handleRemoveTrackFromPlaylist}
                  onApplyEqPreset={handleSelectEqPreset}
                  onOpenAiCurator={() => {
                    setAiDrawerTab('playlist');
                    setAiDrawerOpen(true);
                  }}
                />
              )}

              {activeView === 'eq' && (
                <StudioEqView
                  engine={engine}
                  activeTrack={activeTrack}
                  playing={playing}
                  currentTimeSec={currentTimeSec}
                  eqPreset={library.eqPreset}
                  eqGains={library.eqGains}
                  scrobbles={library.scrobbles}
                  onSelectPreset={handleSelectEqPreset}
                  onChangeBandGain={handleChangeEqBand}
                  onSeek={handleSeek}
                  onPlayTrack={(id) => handlePlayTrack(id)}
                />
              )}
            </main>

            <SidePanel
              activeTab={sidePanelTab}
              queueTracks={queueTracks}
              currentTrack={activeTrack}
              playing={playing}
              currentTimeSec={currentTimeSec}
              scrobbles={library.scrobbles}
              onChangeTab={setSidePanelTab}
              onClose={() => setSidePanelTab(null)}
              onPlayTrack={(id) => handlePlayTrack(id)}
              onRemoveFromQueue={handleRemoveFromQueue}
              onSeek={handleSeek}
            />
          </div>
        </div>
      </div>

      {/* Persistent High-Fidelity Bottom Player Bar */}
      <PlayerBar
        engine={engine}
        activeTrack={activeTrack}
        activeAlbum={activeAlbum}
        playing={playing}
        currentTimeSec={currentTimeSec}
        durationSec={durationSec}
        volume={library.volume}
        shuffle={library.shuffle}
        repeat={library.repeat}
        sidePanelTab={sidePanelTab}
        onTogglePlay={handleTogglePlay}
        onPrevious={handlePreviousTrack}
        onNext={() => handleNextTrack(false)}
        onSeek={handleSeek}
        onVolumeChange={handleVolumeChange}
        onToggleFavorite={handleToggleFavorite}
        onToggleShuffle={() => setLibrary((prev) => ({ ...prev, shuffle: !prev.shuffle }))}
        onCycleRepeat={() =>
          setLibrary((prev) => ({
            ...prev,
            repeat: prev.repeat === 'off' ? 'all' : prev.repeat === 'all' ? 'one' : 'off',
          }))
        }
        onToggleSidePanel={(tab) =>
          setSidePanelTab((prev) => (prev === tab ? null : tab))
        }
        onOpenEqView={() => setActiveView('eq')}
      />

      {/* On-Demand AI Music Curator & Smart Playlist Sommelier Drawer */}
      <AiCuratorDrawer
        open={aiDrawerOpen}
        initialTab={aiDrawerTab}
        initialAlbumId={aiDrawerAlbumId}
        library={library}
        abortNonce={abortNonce}
        onClose={() => setAiDrawerOpen(false)}
        onSaveCuratedPlaylist={handleSaveAiPlaylist}
        onApplyEqPreset={handleSelectEqPreset}
        streamTurnFn={streamTurnFn}
      />
    </div>
  );
};
