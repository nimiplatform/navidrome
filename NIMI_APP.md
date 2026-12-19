# Navidrome

A local-first music server and OpenSubsonic streamer powered by the real embedded Go, SQLite, and TagLib Navidrome engine—scan your local audio folders, browse albums, artists, songs, and playlists, connect desktop or mobile OpenSubsonic clients such as Feishin, and optionally curate playlists with Nimi AI.

## What you can do today

- **Run Your Own Embedded Music Server Locally**: Launch directly into the upstream Navidrome web interface backed by an embedded Go + SQLite + TagLib server bound strictly to `127.0.0.1` inside your Nimi profile.
- **Scan & Stream Real Local Audio Libraries**: Point Navidrome at any local music folder (or drop `.mp3`, `.flac`, `.ogg`, `.m4a`, `.opus`, or `.wav` files into the default profile `music/` directory), trigger a TagLib metadata scan, and play albums, artists, songs, favorites, ratings, and playlists directly in the built-in player.
- **Connect Feishin & OpenSubsonic Clients**: Open **OpenSubsonic & Music Folder** from the user menu to inspect or copy your local OpenSubsonic endpoint (`http://127.0.0.1:4533` by default, or the assigned loopback port), open or switch your music folder, and connect OpenSubsonic clients like **Feishin** using your local Navidrome credentials.
- **Use Nimi AI on demand**:
  - **AI Music Curator**: Open **AI Music Curator** from the top bar or user menu to describe a mood, genre, or listening activity. Nimi AI reads your real scanned Navidrome catalog via the `music_curator` slot (`text.generate`), proposes a tracklist grounded strictly in your actual tracks (or writes album liner notes and a listening taste profile), and lets you save the playlist directly into Navidrome's SQLite database in one click.
- **Provide Cross-App Library Integration (`io.github.nimiplatform.navidrome.library.v1`)**: When enabled in Nimi Home Integrations, other local Nimi apps can inspect your local OpenSubsonic server info (`library.server_info`), search your scanned artists, albums, and tracks (`library.search`), list playlists (`library.list_playlists`), and create playlists (`library.create_playlist`) directly against the embedded Navidrome OpenSubsonic API.

## Setup and sign-in

- On first launch, create your local Navidrome administrator username and password inside the embedded server. Those same local credentials authenticate both the Navidrome interface and external loopback OpenSubsonic clients such as Feishin.
- No external cloud account, telemetry service, or Nimi PC connection is required to scan your local music folder, browse, play music, or stream over OpenSubsonic.
- Connecting to Nimi PC is requested only on demand when you invoke the **AI Music Curator** (`music_curator` text slot). Model selection is managed inside the AI Music Curator dialog or Nimi Center, and cross-app integration permissions are controlled in Nimi Home Integrations.

## Data and storage

- Your SQLite catalog database (`navidrome-data/navidrome.db`), artwork/transcoding cache (`navidrome-data/cache/`), and default local music directory (`music/`) live inside your account-scoped Nimi host Electron `userData` profile.
- Navidrome scans your configured local music folder read-only and never modifies or uploads your audio files. External integrations, analytics/insights collection, and Gravatar lookups are disabled by default.
- When you invoke the **AI Music Curator**, only your prompt and compact catalog metadata (track titles, artists, albums, genres, years, durations, play counts, and star/favorite flags—never raw audio bytes) are sent to your selected Nimi Runtime model.

## Limits and help

- The embedded Navidrome server binds to loopback (`127.0.0.1`) for local desktop use and loopback OpenSubsonic clients such as Feishin; public internet hosting, reverse-proxy SSO, and remote external metadata agents are disabled in this local-first desktop package.
- AI-curated playlists and liner notes are generated on demand from your scanned catalog metadata; review proposed tracks before saving a playlist to Navidrome.
- Adapted from the GPL-3.0-licensed [Navidrome](https://github.com/navidrome/navidrome) project by Deluan Quintão and contributors. Report Nimi adaptation issues at [nimiplatform/navidrome](https://github.com/nimiplatform/navidrome/issues).
