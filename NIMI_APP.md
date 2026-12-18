# Navidrome

A local-first, high-fidelity music streaming studio—browse albums, artists, songs, smart playlists, synced lyrics, and a real Web Audio 5-band parametric equalizer with live frequency spectrum directly on your device with zero login wall.

## What you can do today

- **Browse & Play Immediately**: Open directly into a curated 4-album, 12-track starter studio library with procedural vinyl sleeve artwork, hi-res codec badges (`FLAC 24-bit/96kHz`, `ALAC 24-bit/48kHz`, `FLAC 16-bit/44.1kHz`, `MP3 320`), and built-in Web Audio polyphonic synthesis playback—press Play on any track or album immediately offline.
- **Drop Local Audio Files for Lossless Playback**: Drag and drop or import local `.flac`, `.mp3`, `.wav`, `.ogg`, or `.m4a` files right into your browser for genuine local Web Audio playback routed through the studio equalizer and live spectrum analyzer.
- **Organize Your Music Library**: Explore **Albums**, **Artists**, **Songs** (instant search, sorting, favorite heart toggle, 5-star ratings, play counts), **Play Queue**, and **Playlists & Smart Playlists** (*Recently Played*, *Top Rated*, *Late Night Focus*, plus custom playlist creation, track curation, and **M3U8 export/import**).
- **Studio 5-Band Parametric Equalizer & Live Spectrum Visualizer**: Sculpt sound across `60Hz`, `230Hz`, `910Hz`, `3.6kHz`, and `14kHz` with instant presets (**Flat**, **Bass Boost**, **Vocal**, **Studio**, **Late Night**), watch the live HTML5 canvas FFT frequency spectrum, read **synchronized LRC lyrics**, and inspect your persisted **Play History (Scrobbles)**.
- **Use Nimi AI on demand**:
  - **AI Music Curator & Smart Playlist Sommelier**: Open the on-demand AI Curator drawer to describe any mood or activity (such as a rainy midnight coding session under 100 BPM) and generate a library-grounded playlist with curator notes and a recommended EQ preset—ready to save and queue in one click—or generate musicologist **Album Liner Notes & Listening Taste Profiles** grounded in your play counts, favorites, and genres.
- **Provide Cross-App Music Access (`io.github.nimiplatform.navidrome.music.v1`)**: When enabled in Nimi Home Integrations, other local Nimi apps can list your playlists (`music.list_playlists`) and inspect the currently loaded or playing track (`music.get_now_playing`).

## Setup and sign-in

- No sign-in, external music server, or Nimi PC connection is required to browse your library, play starter or local audio files, adjust the 5-band equalizer, view synchronized LRC lyrics, or manage playlists and M3U8 files.
- Connecting to Nimi PC is requested only on demand when you invoke the **AI Music Curator & Smart Playlist Sommelier** (`dj_curator` text slot). Model selection is managed inside the AI Curator drawer or Nimi Center, and cross-app integration access is controlled in Nimi Home Integrations.

## Data and storage

- Your library metadata, favorites, star ratings, play counts, scrobble play history, custom playlists, play queue, and equalizer preferences are stored locally in browser `localStorage`.
- Dropped local audio files stay entirely inside your browser session via local `Blob` URLs and are never uploaded to external servers. Because browser object URLs are session-scoped, re-drop local audio files after a full page reload to resume file-backed audio playback.
- When you invoke the AI Music Curator, only the mood prompt and compact track metadata (titles, artists, genres, BPM, moods, ratings, and play counts—never audio waveforms) are sent to your selected Nimi Runtime model.

## Limits and help

- This local-first adaptation focuses on browser-native Web Audio playback, library curation, smart playlists, M3U8 portability, synchronized LRC lyrics, and studio EQ; Go server hosting, Subsonic/OpenSubsonic REST daemons, FFmpeg transcoding pipelines, and multi-user authentication are not bundled.
- AI-curated playlist notes and musicologist liner notes are generated on demand from your catalog metadata; review proposed playlists before saving.
- Adapted from the GPL-3.0-licensed [Navidrome](https://github.com/navidrome/navidrome) project by Deluan Quintão and contributors. Report Nimi adaptation issues at [nimiplatform/navidrome](https://github.com/nimiplatform/navidrome/issues).
