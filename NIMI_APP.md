# Navidrome

A local-first music server and OpenSubsonic streamer powered by the real embedded Go, SQLite, and TagLib Navidrome engine—scan your local audio folders, browse albums, artists, songs, and playlists, connect desktop OpenSubsonic clients such as Feishin, expose permission-gated Nimi Integration library actions, and optionally curate playlists with Nimi AI.

## What you can do today

- **Run Your Own Embedded Music Server Locally**: Launch directly into the upstream Navidrome web interface backed by an embedded Go + SQLite + TagLib server bound strictly to `127.0.0.1`.
- **Scan & Stream Real Local Audio Libraries**: Point Navidrome at any local music folder (or drop `.mp3`, `.flac`, `.ogg`, `.m4a`, `.opus`, or `.wav` files into the default `music/` directory), trigger a TagLib metadata scan, and play albums, artists, songs, favorites, ratings, and playlists directly in the built-in player.
- **Use Nimi AI on demand**:
  - **AI Music Curator**: Open **AI Music Curator** from the top bar or user menu to describe a mood, genre, or listening activity. Nimi AI reads your real scanned Navidrome catalog via the `music_curator` slot (`text.generate`), proposes a tracklist grounded strictly in your actual tracks (or writes album liner notes and a listening taste profile), and lets you save the playlist directly into Navidrome's SQLite database in one click.

## Two ways other apps collaborate with Navidrome

Navidrome supports two distinct collaboration paths with clear authentication and permission boundaries:

1. **OpenSubsonic HTTP Protocol (`http://127.0.0.1:4533/rest/*`)**:
   - Open **OpenSubsonic & Music Folder** from the Navidrome user menu to inspect or copy your local OpenSubsonic endpoint (`http://127.0.0.1:4533` by default, or the assigned loopback port).
   - Native desktop OpenSubsonic players such as **Feishin** connect to this endpoint using your **local Navidrome username and password** for full catalog browsing, cover artwork, lyrics, and direct HTTP audio streaming—no Nimi PC session required.
2. **Nimi Integration (`io.github.nimiplatform.navidrome.library.v1`)**:
   - Mediated and permission-gated through **Nimi Home Integrations** whenever Navidrome is running and connected to your Nimi session.
   - Authorized Nimi apps (such as Feishin's AI Music Studio) can query your local server endpoint and stats (`library.server_info`), search scanned artists, albums, and tracks (`library.search`), list playlists (`library.list_playlists`), and save curated playlists (`library.create_playlist`) without sharing your Navidrome password across apps.

## Setup and sign-in

- On first launch, create your local Navidrome administrator username and password inside the embedded server. Those local credentials authenticate both the Navidrome web UI and OpenSubsonic HTTP clients such as Feishin.
- No external cloud account, telemetry service, or Nimi PC connection is required to scan your local music folder, browse, play music, or stream over OpenSubsonic.
- Connecting to Nimi PC is requested on demand when you invoke the **AI Music Curator** (`music_curator` text slot), and active Nimi session + Nimi Home Integration authorization governs cross-app `io.github.nimiplatform.navidrome.library.v1` calls.

## Data, storage, and account isolation

- Under `app-owned-os-storage`, your SQLite catalog database (`navidrome-data/navidrome.db`), artwork/transcoding cache (`navidrome-data/cache/`), host settings (`navidrome-nimi-settings.json`), and default local music directory (`music/`) live inside Electron `userData` for **this PC's local OS user and Nimi host installation profile**—they are **not** isolated per Nimi account.
- Signing out of, revoking, or switching a Nimi account unconditionally stops the running embedded Navidrome backend process and `io.github.nimiplatform.navidrome.library.v1` companion provider and resets the renderer window cleanly; your local Navidrome SQLite catalog, local Navidrome server accounts, and local music files remain on this PC under the app's OS storage profile.
- Navidrome scans your configured local music folder read-only and never modifies or uploads your audio files. External integrations, analytics/insights collection, and Gravatar lookups are disabled by default.
- When you invoke the **AI Music Curator**, only your prompt and compact catalog metadata (track titles, artists, albums, genres, years, durations, play counts, and star/favorite flags—never raw audio bytes) are sent to your selected Nimi Runtime model.

## Limits and help

- The embedded Navidrome server binds to loopback (`127.0.0.1`) for local desktop use and loopback OpenSubsonic clients such as Feishin; public internet hosting, reverse-proxy SSO, and remote external metadata agents are disabled in this local-first desktop package.
- AI-curated playlists and liner notes are generated on demand from your scanned catalog metadata; review proposed tracks before saving a playlist to Navidrome.
- Adapted from the GPL-3.0-licensed [Navidrome](https://github.com/navidrome/navidrome) project by Deluan Quintão and contributors. Report Nimi adaptation issues at [nimiplatform/navidrome](https://github.com/nimiplatform/navidrome/issues).
