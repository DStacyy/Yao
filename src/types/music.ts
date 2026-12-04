export type PageId =
  | "home"
  | "library"
  | "playlists"
  | "albums"
  | "artists"
  | "genres"
  | "folders"
  | "notes"
  | "settings";

export type LibrarySubTab = "songs" | "albums" | "artists" | "genres";

export type SortField =
  | "title"
  | "artist"
  | "album"
  | "duration"
  | "recentlyAdded";

export type SortDirection = "asc" | "desc";

export type RepeatMode = "off" | "all" | "one";

export type ThemePresetId =
  | "liquid"
  | "glass"
  | "borderless"
  | "bold"
  | "solid"
  | "performance"
  | "light";

export type UIDensity = "compact" | "standard" | "spacious";

export type AnimationLevel = "full" | "reduced" | "minimal" | "none";

export type VisualizerStyle = "bars" | "wave" | "dots" | "off";

export type NoteColorId = "amber" | "mint" | "rose" | "violet" | "slate";

export interface Track {
  id: string;
  path: string;
  fileName: string;
  folderPath: string;
  title: string;
  artist: string;
  album: string;
  albumArtist: string;
  genre: string;
  trackNumber?: number | null;
  year?: number | null;
  durationSec: number;
  format: string;
  sizeBytes: number;
  modifiedMs: number;
  addedAtMs: number;
  artworkPath?: string | null;
  hasLocalLyrics: boolean;
  /** Optional blob URL used only in browser non-Tauri preview mode */
  browserBlobUrl?: string;
}

export interface FolderStat {
  path: string;
  name: string;
  exists: boolean;
  trackCount: number;
}

export interface LibraryScanRequest {
  folders: string[];
  manualFiles: string[];
  cachedTracks: Track[];
}

export interface LibraryScanResponse {
  tracks: Track[];
  folderStats: FolderStat[];
  scannedCount: number;
  reusedCacheCount: number;
  missingFilesSkipped: number;
}

export interface SubfolderEntry {
  name: string;
  path: string;
  audioCount: number;
  subfolderCount: number;
}

export interface FolderBrowseResult {
  currentPath: string;
  currentName: string;
  rootPath: string;
  parentPath?: string | null;
  subfolders: SubfolderEntry[];
  audioFiles: string[];
}

export interface LyricsPayload {
  trackPath: string;
  source: "lrc" | "txt" | "embedded" | "none";
  isSynced: boolean;
  rawText: string;
}

export interface SyncedLyricLine {
  timeSec: number;
  text: string;
}

export interface Playlist {
  id: string;
  name: string;
  description: string;
  accentColor: string;
  trackPaths: string[];
  createdAt: number;
  updatedAt: number;
}

export interface MiniNote {
  id: string;
  title: string;
  content: string;
  color: NoteColorId;
  pinned: boolean;
  linkedTrackPath: string | null;
  linkedTrackTitle: string | null;
  linkedTrackArtist: string | null;
  linkedTimestampSec: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface RecentPlayEntry {
  trackPath: string;
  playedAt: number;
}

export interface LastPlaybackSession {
  trackPath: string | null;
  positionSec: number;
  queuePaths: string[];
  queueIndex: number;
  updatedAt: number;
}

export interface HistoryStoreData {
  recentlyPlayed: RecentPlayEntry[];
  playCounts: Record<string, number>;
  lastSession: LastPlaybackSession | null;
}

export interface LibraryStoreData {
  folders: string[];
  manualFiles: string[];
  tracks: Track[];
}

export interface FavoritesStoreData {
  paths: string[];
  favoritedAt: Record<string, number>;
}

export interface PlaylistsStoreData {
  playlists: Playlist[];
}

export interface NotesStoreData {
  notes: MiniNote[];
}

export interface YaoAppearanceSettings {
  preset: ThemePresetId;
  // Colors
  accentColor: string;
  backgroundColor: string;
  surfaceColor: string;
  textContrast: "normal" | "high";
  // Shapes
  cornerRadius: number;
  cardRadius: number;
  buttonRadius: number;
  controlRadius: number;
  density: UIDensity;
  // Material
  liquidGlass: boolean;
  borderlessMode: boolean;
  borderOpacity: number;
  glassmorphism: boolean;
  transparency: boolean;
  blurIntensity: number;
  surfaceOpacity: number;
  solidSurfaceMode: boolean;
  // Layout
  sidebarWidth: number;
  compactSidebar: boolean;
  showNowPlayingPanel: boolean;
  showVisualizer: boolean;
  visualizerStyle: VisualizerStyle;
  playerBarDensity: UIDensity;
  artworkSize: "compact" | "standard" | "spacious";
  libraryView: "list" | "grid";
  // Motion
  animationLevel: AnimationLevel;
  // Performance switches (all functional)
  disableTransparency: boolean;
  disableBackdropBlur: boolean;
  disableAnimatedArtwork: boolean;
  disableVisualizer: boolean;
  reduceAnimationIntensity: boolean;
  reduceBackgroundEffects: boolean;
  useCompactLayouts: boolean;
  limitArtworkProcessing: boolean;
  // Audio preferences
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeatMode: RepeatMode;
  // Playful Easter egg
  retroPixelMode: boolean;
}

export interface StoreFileInfo {
  name: string;
  exists: boolean;
  sizeBytes: number;
}

export interface StorageSummary {
  appDataDir: string;
  storesDir: string;
  artworkCacheDir: string;
  jsonFiles: StoreFileInfo[];
  artworkCount: number;
  artworkBytes: number;
}

export interface FormatSupportInfo {
  format: string;
  extension: string;
  mime: string;
  supportLevel: "probably" | "maybe" | "unsupported";
}

export interface AlbumGroup {
  key: string;
  name: string;
  artist: string;
  year?: number | null;
  artworkPath?: string | null;
  tracks: Track[];
  totalDurationSec: number;
}

export interface ArtistGroup {
  key: string;
  name: string;
  artworkPath?: string | null;
  albums: AlbumGroup[];
  tracks: Track[];
  totalDurationSec: number;
}

export interface GenreGroup {
  key: string;
  name: string;
  accentHue: number;
  artworkPath?: string | null;
  tracks: Track[];
  totalDurationSec: number;
}

export interface SuggestedMix {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  accent: string;
  tracks: Track[];
}

export interface ToastMessage {
  id: string;
  kind: "info" | "success" | "warning" | "error";
  text: string;
}
