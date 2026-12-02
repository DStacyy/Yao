# Yao — Local-First Desktop MP3 & Music Player

**Yao** is a lightweight, database-less desktop music player built with **Tauri 2** (Rust) and **React + TypeScript**. It features a minimalist bold **Y** emblem on obsidian black, persistent gap-free page navigation, local metadata and album-art extraction, **Mini Notes** linked to songs and timestamps, Web Audio spectrum visualization, and an extensive appearance & hardware performance customization engine.

## Highlights

- **100% Local & Database-less**: Uses atomic JSON stores (`settings.json`, `library.json`, `playlists.json`, `favorites.json`, `history.json`, `notes.json`) with `.bak` recovery inside your OS AppData folder — zero SQLite, zero accounts, zero telemetry, zero modifications to your original music files.
- **Persistent Playback Engine**: Audio playback and Web Audio frequency analysis live outside individual pages so switching between *Home*, *Library*, *Playlists*, *Albums*, *Artists*, *Genres*, *Folder Browser*, *Mini Notes*, and *Settings* never interrupts playback.
- **Local Metadata & Artwork Cache**: Pure-Rust parser extracts ID3v2/v1, FLAC Vorbis/Picture blocks, M4A/MP4 `ilst` atoms, WAV RIFF/INFO, OGG/Opus tags, embedded cover art, folder cover images, and sidecar `.lrc`/`.txt` lyrics.
- **Mini Notes**: Sticky-note inspired personal scratchpad with debounced autosave, pinning, color tints, search/filtering, and one-click song + timestamp linking.
- **Deep Customization & Performance Mode**: 5 curated presets (*Glass Default*, *Bold / Sharp*, *Solid Color*, *Performance Mode*, *Light Mode*), granular shape/color/blur/density controls, functional GPU/CPU performance switches, and a hidden **7-click Y Logo Retro Pixel Easter Egg**.

## Development & Build

```bash
npm install
npm test
npm run build
npx tauri dev
npx tauri build
```
