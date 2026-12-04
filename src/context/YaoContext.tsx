import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  DEFAULT_APPEARANCE_SETTINGS,
  THEME_PRESETS,
} from "../constants/themes";
import { useThemeEngine } from "../hooks/useThemeEngine";
import { AudioEngineSnapshot, yaoAudioEngine } from "../services/audioEngine";
import {
  extractErrorMessage,
  isTauriRuntime,
  loadJsonStore,
  pickBrowserAudioFiles,
  pickMusicFiles,
  pickMusicFolder,
  probeSingleAudio,
  resetJsonStore,
  saveJsonStore,
  scanMusicLibrary,
  YaoStoreName,
} from "../services/tauriBridge";
import {
  FavoritesStoreData,
  FolderStat,
  HistoryStoreData,
  LastPlaybackSession,
  LibraryStoreData,
  LibrarySubTab,
  MiniNote,
  NoteColorId,
  NotesStoreData,
  PageId,
  Playlist,
  PlaylistsStoreData,
  RecentPlayEntry,
  RepeatMode,
  ThemePresetId,
  ToastMessage,
  Track,
  YaoAppearanceSettings,
} from "../types/music";

interface YaoContextValue {
  // Navigation & UI state
  activePage: PageId;
  setActivePage: (page: PageId) => void;
  librarySubTab: LibrarySubTab;
  setLibrarySubTab: (tab: LibrarySubTab) => void;
  globalSearch: string;
  setGlobalSearch: (q: string) => void;
  selectedAlbumKey: string | null;
  setSelectedAlbumKey: (k: string | null) => void;
  selectedArtistKey: string | null;
  setSelectedArtistKey: (k: string | null) => void;
  selectedGenreKey: string | null;
  setSelectedGenreKey: (k: string | null) => void;
  selectedPlaylistId: string | null;
  setSelectedPlaylistId: (id: string | null) => void;
  quickNoteOpen: boolean;
  setQuickNoteOpen: React.Dispatch<React.SetStateAction<boolean>>;
  nowPlayingTab: "playing" | "queue" | "lyrics";
  setNowPlayingTab: (tab: "playing" | "queue" | "lyrics") => void;
  lyricsExpanded: boolean;
  setLyricsExpanded: React.Dispatch<React.SetStateAction<boolean>>;

  // Library state
  isHydrated: boolean;
  isScanning: boolean;
  folders: string[];
  manualFiles: string[];
  tracks: Track[];
  trackMap: Map<string, Track>;
  folderStats: FolderStat[];
  addMusicFolder: () => Promise<void>;
  addMusicFiles: () => Promise<void>;
  rescanLibrary: () => Promise<void>;
  removeMusicFolder: (folderPath: string) => Promise<void>;
  markTrackLyricsStatus: (trackPath: string, hasValidLyrics: boolean) => void;

  // Audio playback & queue
  audioSnap: AudioEngineSnapshot;
  currentTrack: Track | null;
  queuePaths: string[];
  queueIndex: number;
  playTrack: (track: Track, contextTracks?: Track[], startSec?: number) => Promise<void>;
  playCollection: (collection: Track[], shuffleNow?: boolean) => Promise<void>;
  togglePlay: () => Promise<void>;
  seekTo: (sec: number) => void;
  seekRelative: (deltaSec: number) => void;
  nextTrack: () => Promise<void>;
  prevTrack: () => Promise<void>;
  addToQueue: (track: Track, playNext?: boolean) => void;
  addTracksToQueue: (tracksToAdd: Track[], playNext?: boolean) => void;
  removeFromQueue: (index: number) => void;
  reorderQueue: (fromIdx: number, toIdx: number) => void;
  clearQueue: () => void;
  playQueueIndex: (index: number) => Promise<void>;

  // Favorites & History
  favoritePaths: string[];
  favoriteSet: Set<string>;
  toggleFavorite: (trackPath: string) => void;
  setTracksFavorite: (paths: string[], makeFav: boolean) => void;
  recentlyPlayed: RecentPlayEntry[];
  playCounts: Record<string, number>;
  lastSession: LastPlaybackSession | null;
  resumeLastSession: () => Promise<void>;

  // Playlists
  playlists: Playlist[];
  createPlaylist: (name: string, description?: string, initialTrackPaths?: string[]) => Playlist;
  renamePlaylist: (id: string, name: string, description?: string) => void;
  deletePlaylist: (id: string) => void;
  addTracksToPlaylist: (playlistId: string, paths: string[]) => void;
  removeTrackFromPlaylist: (playlistId: string, index: number) => void;
  removeTracksByPathFromPlaylist: (playlistId: string, pathsToRemove: string[]) => void;
  reorderPlaylistTrack: (playlistId: string, fromIdx: number, toIdx: number) => void;

  // Mini Notes
  notes: MiniNote[];
  notesSaveState: "saved" | "saving";
  createNote: (options?: {
    title?: string;
    content?: string;
    color?: NoteColorId;
    linkCurrentTrack?: boolean;
  }) => MiniNote;
  updateNote: (id: string, patch: Partial<Omit<MiniNote, "id" | "createdAt">>) => void;
  deleteNote: (id: string) => void;
  togglePinNote: (id: string) => void;
  openNoteLinkedTrack: (note: MiniNote) => Promise<void>;

  // Customization & Performance
  settings: YaoAppearanceSettings;
  updateSettings: (patch: Partial<YaoAppearanceSettings>) => void;
  applyThemePreset: (preset: ThemePresetId) => void;
  setVolume: (vol: number) => void;
  toggleMute: () => void;
  toggleShuffle: () => void;
  cycleRepeatMode: () => void;
  triggerLogoEasterEggClick: () => void;
  resetStoreData: (store: YaoStoreName | "all") => Promise<void>;

  // Notifications
  toasts: ToastMessage[];
  pushToast: (text: string, kind?: ToastMessage["kind"]) => void;
  dismissToast: (id: string) => void;
}

const YaoContext = createContext<YaoContextValue | null>(null);

const PLAYLIST_ACCENTS = [
  "#5B8CFF",
  "#8B6DFF",
  "#34D399",
  "#F59E42",
  "#F45B7A",
  "#38BDF8",
];

export const YaoProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [activePage, setActivePage] = useState<PageId>("home");
  const [librarySubTab, setLibrarySubTab] = useState<LibrarySubTab>("songs");
  const [globalSearch, setGlobalSearch] = useState("");
  const [selectedAlbumKey, setSelectedAlbumKey] = useState<string | null>(null);
  const [selectedArtistKey, setSelectedArtistKey] = useState<string | null>(null);
  const [selectedGenreKey, setSelectedGenreKey] = useState<string | null>(null);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);
  const [quickNoteOpen, setQuickNoteOpen] = useState(false);
  const [nowPlayingTab, setNowPlayingTab] = useState<"playing" | "queue" | "lyrics">("playing");
  const [lyricsExpanded, setLyricsExpanded] = useState(false);

  const [isHydrated, setIsHydrated] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [folders, setFolders] = useState<string[]>([]);
  const [manualFiles, setManualFiles] = useState<string[]>([]);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [folderStats, setFolderStats] = useState<FolderStat[]>([]);

  const [audioSnap, setAudioSnap] = useState<AudioEngineSnapshot>(() =>
    yaoAudioEngine.getSnapshot()
  );
  const [queuePaths, setQueuePaths] = useState<string[]>([]);
  const [queueIndex, setQueueIndex] = useState<number>(-1);

  const [favoritePaths, setFavoritePaths] = useState<string[]>([]);
  const [favoritedAt, setFavoritedAt] = useState<Record<string, number>>({});

  const [recentlyPlayed, setRecentlyPlayed] = useState<RecentPlayEntry[]>([]);
  const [playCounts, setPlayCounts] = useState<Record<string, number>>({});
  const [lastSession, setLastSession] = useState<LastPlaybackSession | null>(null);

  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [notes, setNotes] = useState<MiniNote[]>([]);
  const [notesSaveState, setNotesSaveState] = useState<"saved" | "saving">("saved");
  const [settings, setSettings] = useState<YaoAppearanceSettings>(
    DEFAULT_APPEARANCE_SETTINGS
  );

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const logoClickHistoryRef = useRef<number[]>([]);

  useThemeEngine(settings);

  const pushToast = useCallback(
    (text: string, kind: ToastMessage["kind"] = "info") => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, kind, text }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const trackMap = useMemo(() => {
    const map = new Map<string, Track>();
    for (const t of tracks) {
      map.set(t.path, t);
    }
    return map;
  }, [tracks]);

  const favoriteSet = useMemo(() => new Set(favoritePaths), [favoritePaths]);

  const currentTrack = useMemo(() => {
    if (queueIndex >= 0 && queueIndex < queuePaths.length) {
      return trackMap.get(queuePaths[queueIndex]) || null;
    }
    return null;
  }, [queueIndex, queuePaths, trackMap]);

  // Keep refs for audio ended callback so it always sees fresh state
  const stateRef = useRef({
    queuePaths,
    queueIndex,
    settings,
    trackMap,
  });
  stateRef.current = { queuePaths, queueIndex, settings, trackMap };

  // Subscribe to persistent audio engine (ONLY state transitions, NOT 5Hz timeupdate ticks!)
  useEffect(() => {
    const unsubSnap = yaoAudioEngine.subscribe((snap) => {
      setAudioSnap((prev) => {
        if (
          prev.isPlaying === snap.isPlaying &&
          prev.isBuffering === snap.isBuffering &&
          prev.error === snap.error
        ) {
          return prev;
        }
        return snap;
      });
    });
    const unsubDur = yaoAudioEngine.onDurationResolved((trackPath, durSec) => {
      setTracks((prev) => {
        const idx = prev.findIndex((t) => t.path === trackPath);
        if (idx === -1) return prev;
        if (Math.abs(prev[idx].durationSec - durSec) < 0.8) return prev;
        const copy = [...prev];
        copy[idx] = { ...copy[idx], durationSec: durSec };
        return copy;
      });
    });
    return () => {
      unsubSnap();
      unsubDur();
    };
  }, []);

  // Sync volume & mute to audio engine
  useEffect(() => {
    yaoAudioEngine.setVolume(settings.volume, settings.muted);
  }, [settings.volume, settings.muted]);

  // Record history helper
  const recordTrackPlay = useCallback((trackPath: string) => {
    const now = Date.now();
    setRecentlyPlayed((prev) => {
      const filtered = prev.filter((e) => e.trackPath !== trackPath);
      return [{ trackPath, playedAt: now }, ...filtered].slice(0, 60);
    });
    setPlayCounts((prev) => ({
      ...prev,
      [trackPath]: (prev[trackPath] || 0) + 1,
    }));
  }, []);

  // Hydrate all JSON stores on startup
  useEffect(() => {
    let cancelled = false;
    async function hydrate() {
      try {
        const [
          settingsRes,
          libraryRes,
          playlistsRes,
          favoritesRes,
          historyRes,
          notesRes,
        ] = await Promise.all([
          loadJsonStore<Partial<YaoAppearanceSettings>>("settings"),
          loadJsonStore<LibraryStoreData>("library"),
          loadJsonStore<PlaylistsStoreData>("playlists"),
          loadJsonStore<FavoritesStoreData>("favorites"),
          loadJsonStore<HistoryStoreData>("history"),
          loadJsonStore<NotesStoreData>("notes"),
        ]);

        if (cancelled) return;

        if (settingsRes.data) {
          setSettings((prev) => ({ ...prev, ...settingsRes.data }));
        }

        let loadedFolders: string[] = [];
        let loadedManual: string[] = [];
        let loadedTracks: Track[] = [];
        if (libraryRes.data) {
          loadedFolders = libraryRes.data.folders || [];
          loadedManual = libraryRes.data.manualFiles || [];
          loadedTracks = libraryRes.data.tracks || [];
          setFolders(loadedFolders);
          setManualFiles(loadedManual);
          setTracks(loadedTracks);
        }

        if (playlistsRes.data?.playlists) {
          setPlaylists(playlistsRes.data.playlists);
        }
        if (favoritesRes.data) {
          setFavoritePaths(favoritesRes.data.paths || []);
          setFavoritedAt(favoritesRes.data.favoritedAt || {});
        }
        if (historyRes.data) {
          setRecentlyPlayed(historyRes.data.recentlyPlayed || []);
          setPlayCounts(historyRes.data.playCounts || {});
          setLastSession(historyRes.data.lastSession || null);
          if (
            historyRes.data.lastSession &&
            historyRes.data.lastSession.queuePaths?.length > 0
          ) {
            setQueuePaths(historyRes.data.lastSession.queuePaths);
            setQueueIndex(historyRes.data.lastSession.queueIndex ?? 0);
          }
        }
        if (notesRes.data?.notes) {
          setNotes(notesRes.data.notes);
        }

        setIsHydrated(true);

        // Perform fast incremental scan using cached metadata so asset scopes are registered
        if (
          isTauriRuntime() &&
          (loadedFolders.length > 0 || loadedManual.length > 0)
        ) {
          setIsScanning(true);
          try {
            const scanRes = await scanMusicLibrary({
              folders: loadedFolders,
              manualFiles: loadedManual,
              cachedTracks: loadedTracks,
            });
            if (!cancelled) {
              setTracks(scanRes.tracks);
              setFolderStats(scanRes.folderStats);
            }
          } catch {
            // Keep cached tracks if folder temporarily unmounted
          } finally {
            if (!cancelled) setIsScanning(false);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setIsHydrated(true);
          pushToast(extractErrorMessage(err), "warning");
        }
      }
    }
    void hydrate();
    return () => {
      cancelled = true;
    };
  }, [pushToast]);

  // Debounced JSON persistence effects (only after hydration)
  useEffect(() => {
    if (!isHydrated) return;
    const t = window.setTimeout(() => {
      void saveJsonStore("settings", settings);
    }, 350);
    return () => window.clearTimeout(t);
  }, [settings, isHydrated]);

  useEffect(() => {
    if (!isHydrated) return;
    const t = window.setTimeout(() => {
      // Do not persist transient browser:// blob entries to disk
      const diskTracks = tracks.filter((tr) => !tr.path.startsWith("browser://"));
      void saveJsonStore<LibraryStoreData>("library", {
        folders,
        manualFiles,
        tracks: diskTracks,
      });
    }, 500);
    return () => window.clearTimeout(t);
  }, [folders, manualFiles, tracks, isHydrated]);

  useEffect(() => {
    if (!isHydrated) return;
    const t = window.setTimeout(() => {
      void saveJsonStore<PlaylistsStoreData>("playlists", { playlists });
    }, 350);
    return () => window.clearTimeout(t);
  }, [playlists, isHydrated]);

  useEffect(() => {
    if (!isHydrated) return;
    const t = window.setTimeout(() => {
      void saveJsonStore<FavoritesStoreData>("favorites", {
        paths: favoritePaths,
        favoritedAt,
      });
    }, 350);
    return () => window.clearTimeout(t);
  }, [favoritePaths, favoritedAt, isHydrated]);

  // Debounced autosave for Mini Notes (prevents excessive filesystem writes)
  useEffect(() => {
    if (!isHydrated) return;
    setNotesSaveState("saving");
    const t = window.setTimeout(() => {
      void saveJsonStore<NotesStoreData>("notes", { notes }).finally(() => {
        setNotesSaveState("saved");
      });
    }, 480);
    return () => window.clearTimeout(t);
  }, [notes, isHydrated]);

  // Persist playback history & Continue Listening session without causing React tick re-renders
  useEffect(() => {
    if (!isHydrated) return;
    const writeHistorySnapshot = () => {
      const liveTime = Math.floor(yaoAudioEngine.getSnapshot().currentTime || 0);
      const session: LastPlaybackSession | null =
        currentTrack && !currentTrack.path.startsWith("browser://")
          ? {
              trackPath: currentTrack.path,
              positionSec: liveTime,
              queuePaths: queuePaths.filter((p) => !p.startsWith("browser://")),
              queueIndex,
              updatedAt: Date.now(),
            }
          : lastSession;

      void saveJsonStore<HistoryStoreData>("history", {
        recentlyPlayed,
        playCounts,
        lastSession: session,
      });
    };

    const timeout = window.setTimeout(writeHistorySnapshot, 900);
    let interval: number | undefined;
    if (audioSnap.isPlaying) {
      interval = window.setInterval(writeHistorySnapshot, 8000);
    }
    return () => {
      window.clearTimeout(timeout);
      if (interval !== undefined) window.clearInterval(interval);
    };
  }, [
    recentlyPlayed,
    playCounts,
    currentTrack,
    queuePaths,
    queueIndex,
    audioSnap.isPlaying,
    lastSession,
    isHydrated,
  ]);

  const markTrackLyricsStatus = useCallback(
    (trackPath: string, hasValidLyrics: boolean) => {
      setTracks((prev) => {
        const idx = prev.findIndex((t) => t.path === trackPath);
        if (idx === -1 || prev[idx].hasLocalLyrics === hasValidLyrics) {
          return prev;
        }
        const next = [...prev];
        next[idx] = { ...next[idx], hasLocalLyrics: hasValidLyrics };
        return next;
      });
    },
    []
  );

  // Library actions
  const runScan = useCallback(
    async (
      nextFolders: string[],
      nextManual: string[],
      currentCached: Track[],
      announce = false
    ) => {
      setIsScanning(true);
      try {
        const res = await scanMusicLibrary({
          folders: nextFolders,
          manualFiles: nextManual,
          cachedTracks: currentCached,
        });
        setTracks(res.tracks);
        setFolderStats(res.folderStats);
        if (announce) {
          pushToast(
            `Library ready: ${res.tracks.length} tracks (${res.scannedCount} scanned, ${res.reusedCacheCount} cached).`,
            "success"
          );
        }
      } catch (err) {
        pushToast(extractErrorMessage(err), "error");
      } finally {
        setIsScanning(false);
      }
    },
    [pushToast]
  );

  const addMusicFolder = useCallback(async () => {
    if (!isTauriRuntime()) {
      const picked = await pickBrowserAudioFiles();
      if (picked.length > 0) {
        setTracks((prev) => [...picked, ...prev]);
        pushToast(`Added ${picked.length} local audio files.`, "success");
      }
      return;
    }
    const folder = await pickMusicFolder();
    if (!folder) return;
    if (folders.some((f) => f.toLowerCase() === folder.toLowerCase())) {
      pushToast("That folder is already in your Yao library.", "info");
      return;
    }
    const nextFolders = [...folders, folder];
    setFolders(nextFolders);
    await runScan(nextFolders, manualFiles, tracks, true);
  }, [folders, manualFiles, tracks, runScan, pushToast]);

  const addMusicFiles = useCallback(async () => {
    if (!isTauriRuntime()) {
      const picked = await pickBrowserAudioFiles();
      if (picked.length > 0) {
        setTracks((prev) => [...picked, ...prev]);
        pushToast(`Added ${picked.length} local audio files.`, "success");
      }
      return;
    }
    const files = await pickMusicFiles();
    if (files.length === 0) return;
    const existingLower = new Set(manualFiles.map((f) => f.toLowerCase()));
    const mergedManual = [...manualFiles];
    for (const f of files) {
      if (!existingLower.has(f.toLowerCase())) {
        mergedManual.push(f);
      }
    }
    setManualFiles(mergedManual);
    await runScan(folders, mergedManual, tracks, true);
  }, [folders, manualFiles, tracks, runScan, pushToast]);

  const rescanLibrary = useCallback(async () => {
    await runScan(folders, manualFiles, tracks, true);
  }, [folders, manualFiles, tracks, runScan]);

  const removeMusicFolder = useCallback(
    async (folderPath: string) => {
      const nextFolders = folders.filter(
        (f) => f.toLowerCase() !== folderPath.toLowerCase()
      );
      setFolders(nextFolders);
      await runScan(nextFolders, manualFiles, tracks, false);
      pushToast(
        "Folder removed from Yao library (original files untouched).",
        "info"
      );
    },
    [folders, manualFiles, tracks, runScan, pushToast]
  );

  // Playback & Queue actions
  const playTrack = useCallback(
    async (track: Track, contextTracks?: Track[], startSec = 0) => {
      let nextQueue: string[];
      let nextIdx: number;

      if (contextTracks && contextTracks.length > 0) {
        nextQueue = contextTracks.map((t) => t.path);
        nextIdx = Math.max(
          0,
          nextQueue.findIndex((p) => p === track.path)
        );
      } else if (queuePaths.includes(track.path)) {
        nextQueue = queuePaths;
        nextIdx = queuePaths.indexOf(track.path);
      } else {
        nextQueue = [track.path, ...queuePaths];
        nextIdx = 0;
      }

      setQueuePaths(nextQueue);
      setQueueIndex(nextIdx);
      recordTrackPlay(track.path);
      await yaoAudioEngine.loadTrack(track, true, startSec);
    },
    [queuePaths, recordTrackPlay]
  );

  const playCollection = useCallback(
    async (collection: Track[], shuffleNow = false) => {
      if (collection.length === 0) {
        pushToast("No playable tracks in this selection.", "warning");
        return;
      }
      const list = [...collection];
      if (shuffleNow) {
        for (let i = list.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [list[i], list[j]] = [list[j], list[i]];
        }
        setSettings((prev) => ({ ...prev, shuffle: true }));
      }
      const paths = list.map((t) => t.path);
      setQueuePaths(paths);
      setQueueIndex(0);
      recordTrackPlay(list[0].path);
      await yaoAudioEngine.loadTrack(list[0], true, 0);
    },
    [pushToast, recordTrackPlay]
  );

  const togglePlay = useCallback(async () => {
    const snap = yaoAudioEngine.getSnapshot();
    if (!snap.isPlaying && snap.duration === 0 && currentTrack) {
      const startAt =
        lastSession?.trackPath === currentTrack.path
          ? lastSession.positionSec
          : 0;
      recordTrackPlay(currentTrack.path);
      await yaoAudioEngine.loadTrack(currentTrack, true, startAt);
      return;
    }
    if (!currentTrack && tracks.length > 0) {
      await playCollection(tracks, settings.shuffle);
      return;
    }
    await yaoAudioEngine.togglePlay();
  }, [currentTrack, lastSession, tracks, settings.shuffle, playCollection, recordTrackPlay]);

  const seekTo = useCallback((sec: number) => {
    yaoAudioEngine.seek(sec);
  }, []);

  const seekRelative = useCallback((deltaSec: number) => {
    const snap = yaoAudioEngine.getSnapshot();
    yaoAudioEngine.seek((snap.currentTime || 0) + deltaSec);
  }, []);

  const nextTrack = useCallback(async () => {
    const {
      queuePaths: q,
      queueIndex: idx,
      settings: cfg,
      trackMap: tmap,
    } = stateRef.current;
    if (q.length === 0) return;

    let targetIdx = idx + 1;
    if (cfg.shuffle && q.length > 1) {
      do {
        targetIdx = Math.floor(Math.random() * q.length);
      } while (targetIdx === idx);
    } else if (targetIdx >= q.length) {
      if (cfg.repeatMode === "all") {
        targetIdx = 0;
      } else {
        yaoAudioEngine.pause();
        return;
      }
    }

    const next = tmap.get(q[targetIdx]);
    if (next) {
      setQueueIndex(targetIdx);
      recordTrackPlay(next.path);
      await yaoAudioEngine.loadTrack(next, true, 0);
    }
  }, [recordTrackPlay]);

  const prevTrack = useCallback(async () => {
    const snap = yaoAudioEngine.getSnapshot();
    if (snap.currentTime > 3.5) {
      yaoAudioEngine.seek(0);
      return;
    }
    const {
      queuePaths: q,
      queueIndex: idx,
      settings: cfg,
      trackMap: tmap,
    } = stateRef.current;
    if (q.length === 0) return;

    let targetIdx = idx - 1;
    if (targetIdx < 0) {
      targetIdx = cfg.repeatMode === "all" ? q.length - 1 : 0;
    }
    const prev = tmap.get(q[targetIdx]);
    if (prev) {
      setQueueIndex(targetIdx);
      recordTrackPlay(prev.path);
      await yaoAudioEngine.loadTrack(prev, true, 0);
    }
  }, [recordTrackPlay]);

  // Handle natural track end
  useEffect(() => {
    return yaoAudioEngine.onEnded(() => {
      const {
        queuePaths: q,
        queueIndex: idx,
        settings: cfg,
        trackMap: tmap,
      } = stateRef.current;
      if (cfg.repeatMode === "one" && idx >= 0 && idx < q.length) {
        const same = tmap.get(q[idx]);
        if (same) {
          recordTrackPlay(same.path);
          void yaoAudioEngine.loadTrack(same, true, 0);
          return;
        }
      }
      void nextTrack();
    });
  }, [nextTrack, recordTrackPlay]);

  const addToQueue = useCallback(
    (track: Track, playNext = false) => {
      setQueuePaths((prev) => {
        if (prev.length === 0) {
          setQueueIndex(0);
          void yaoAudioEngine.loadTrack(track, false, 0);
          return [track.path];
        }
        const next = [...prev];
        if (playNext && queueIndex >= 0) {
          next.splice(queueIndex + 1, 0, track.path);
        } else {
          next.push(track.path);
        }
        return next;
      });
      pushToast(
        playNext
          ? `"${track.title}" will play next.`
          : `Added "${track.title}" to queue.`,
        "info"
      );
    },
    [queueIndex, pushToast]
  );

  const addTracksToQueue = useCallback(
    (tracksToAdd: Track[], playNext = false) => {
      if (tracksToAdd.length === 0) return;
      const newPaths = tracksToAdd.map((t) => t.path);
      setQueuePaths((prev) => {
        if (prev.length === 0) {
          setQueueIndex(0);
          void yaoAudioEngine.loadTrack(tracksToAdd[0], false, 0);
          return newPaths;
        }
        const next = [...prev];
        if (playNext && queueIndex >= 0) {
          next.splice(queueIndex + 1, 0, ...newPaths);
        } else {
          next.push(...newPaths);
        }
        return next;
      });
      pushToast(
        tracksToAdd.length === 1
          ? playNext
            ? `"${tracksToAdd[0].title}" will play next.`
            : `Added "${tracksToAdd[0].title}" to queue.`
          : playNext
          ? `${tracksToAdd.length} songs will play next.`
          : `Added ${tracksToAdd.length} songs to queue.`,
        "info"
      );
    },
    [queueIndex, pushToast]
  );

  const removeFromQueue = useCallback(
    (index: number) => {
      setQueuePaths((prev) => {
        if (index < 0 || index >= prev.length) return prev;
        const next = prev.filter((_, i) => i !== index);
        if (next.length === 0) {
          yaoAudioEngine.pause();
          setQueueIndex(-1);
        } else if (index < queueIndex) {
          setQueueIndex((qi) => Math.max(0, qi - 1));
        } else if (index === queueIndex) {
          const nextIdx = Math.min(index, next.length - 1);
          setQueueIndex(nextIdx);
          const nextTrackObj = trackMap.get(next[nextIdx]);
          if (nextTrackObj) {
            void yaoAudioEngine.loadTrack(
              nextTrackObj,
              audioSnap.isPlaying,
              0
            );
          }
        }
        return next;
      });
    },
    [queueIndex, trackMap, audioSnap.isPlaying]
  );

  const reorderQueue = useCallback((fromIdx: number, toIdx: number) => {
    setQueuePaths((prev) => {
      if (
        fromIdx === toIdx ||
        fromIdx < 0 ||
        toIdx < 0 ||
        fromIdx >= prev.length ||
        toIdx >= prev.length
      ) {
        return prev;
      }
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      setQueueIndex((cur) => {
        if (cur === fromIdx) return toIdx;
        if (fromIdx < cur && toIdx >= cur) return cur - 1;
        if (fromIdx > cur && toIdx <= cur) return cur + 1;
        return cur;
      });
      return next;
    });
  }, []);

  const clearQueue = useCallback(() => {
    yaoAudioEngine.pause();
    setQueuePaths([]);
    setQueueIndex(-1);
    pushToast("Playback queue cleared.", "info");
  }, [pushToast]);

  const playQueueIndex = useCallback(
    async (index: number) => {
      if (index < 0 || index >= queuePaths.length) return;
      const t = trackMap.get(queuePaths[index]);
      if (!t) {
        pushToast("Track is unavailable in library.", "warning");
        return;
      }
      setQueueIndex(index);
      recordTrackPlay(t.path);
      await yaoAudioEngine.loadTrack(t, true, 0);
    },
    [queuePaths, trackMap, recordTrackPlay, pushToast]
  );

  const resumeLastSession = useCallback(async () => {
    if (!lastSession?.trackPath) return;
    const t = trackMap.get(lastSession.trackPath);
    if (!t) {
      pushToast("Previously played file is no longer in library.", "warning");
      return;
    }
    const validQueue = (lastSession.queuePaths || []).filter((p) =>
      trackMap.has(p)
    );
    const q = validQueue.length > 0 ? validQueue : [t.path];
    const idx = Math.max(0, q.indexOf(t.path));
    setQueuePaths(q);
    setQueueIndex(idx);
    recordTrackPlay(t.path);
    await yaoAudioEngine.loadTrack(t, true, lastSession.positionSec || 0);
  }, [lastSession, trackMap, recordTrackPlay, pushToast]);

  // Favorites
  const toggleFavorite = useCallback((trackPath: string) => {
    setFavoritePaths((prev) => {
      const exists = prev.includes(trackPath);
      if (exists) {
        return prev.filter((p) => p !== trackPath);
      }
      setFavoritedAt((fa) => ({ ...fa, [trackPath]: Date.now() }));
      return [trackPath, ...prev];
    });
  }, []);

  const setTracksFavorite = useCallback(
    (paths: string[], makeFav: boolean) => {
      if (paths.length === 0) return;
      const targetSet = new Set(paths);
      if (makeFav) {
        const now = Date.now();
        setFavoritePaths((prev) => {
          const existing = new Set(prev);
          const additions = paths.filter((p) => !existing.has(p));
          if (additions.length === 0) return prev;
          return [...additions, ...prev];
        });
        setFavoritedAt((fa) => {
          const next = { ...fa };
          for (const p of paths) {
            if (!next[p]) next[p] = now;
          }
          return next;
        });
        pushToast(`Saved ${paths.length} song(s) to Favorites.`, "success");
      } else {
        setFavoritePaths((prev) => prev.filter((p) => !targetSet.has(p)));
        pushToast(`Removed ${paths.length} song(s) from Favorites.`, "info");
      }
    },
    [pushToast]
  );

  // Playlists
  const createPlaylist = useCallback(
    (name: string, description = "", initialTrackPaths: string[] = []): Playlist => {
      const now = Date.now();
      const created: Playlist = {
        id: `pl_${now}_${Math.random().toString(36).slice(2, 6)}`,
        name: name.trim() || "Untitled Playlist",
        description: description.trim(),
        accentColor:
          PLAYLIST_ACCENTS[playlists.length % PLAYLIST_ACCENTS.length],
        trackPaths: initialTrackPaths,
        createdAt: now,
        updatedAt: now,
      };
      setPlaylists((prev) => [created, ...prev]);
      pushToast(`Created playlist "${created.name}".`, "success");
      return created;
    },
    [playlists.length, pushToast]
  );

  const renamePlaylist = useCallback(
    (id: string, name: string, description?: string) => {
      setPlaylists((prev) =>
        prev.map((pl) =>
          pl.id === id
            ? {
                ...pl,
                name: name.trim() || pl.name,
                description:
                  description !== undefined ? description.trim() : pl.description,
                updatedAt: Date.now(),
              }
            : pl
        )
      );
    },
    []
  );

  const deletePlaylist = useCallback(
    (id: string) => {
      setPlaylists((prev) => prev.filter((pl) => pl.id !== id));
      if (selectedPlaylistId === id) {
        setSelectedPlaylistId(null);
      }
      pushToast("Playlist deleted.", "info");
    },
    [selectedPlaylistId, pushToast]
  );

  const addTracksToPlaylist = useCallback(
    (playlistId: string, paths: string[]) => {
      if (paths.length === 0) return;
      setPlaylists((prev) =>
        prev.map((pl) => {
          if (pl.id !== playlistId) return pl;
          const existing = new Set(pl.trackPaths);
          const additions = paths.filter((p) => !existing.has(p));
          if (additions.length === 0) return pl;
          return {
            ...pl,
            trackPaths: [...pl.trackPaths, ...additions],
            updatedAt: Date.now(),
          };
        })
      );
      pushToast("Added to playlist.", "success");
    },
    [pushToast]
  );

  const removeTrackFromPlaylist = useCallback(
    (playlistId: string, index: number) => {
      setPlaylists((prev) =>
        prev.map((pl) => {
          if (pl.id !== playlistId) return pl;
          const next = pl.trackPaths.filter((_, i) => i !== index);
          return { ...pl, trackPaths: next, updatedAt: Date.now() };
        })
      );
    },
    []
  );

  const removeTracksByPathFromPlaylist = useCallback(
    (playlistId: string, pathsToRemove: string[]) => {
      if (pathsToRemove.length === 0) return;
      const rmSet = new Set(pathsToRemove);
      setPlaylists((prev) =>
        prev.map((pl) => {
          if (pl.id !== playlistId) return pl;
          const next = pl.trackPaths.filter((p) => !rmSet.has(p));
          return { ...pl, trackPaths: next, updatedAt: Date.now() };
        })
      );
      pushToast(
        `Removed ${pathsToRemove.length} song(s) from playlist.`,
        "info"
      );
    },
    [pushToast]
  );

  const reorderPlaylistTrack = useCallback(
    (playlistId: string, fromIdx: number, toIdx: number) => {
      setPlaylists((prev) =>
        prev.map((pl) => {
          if (pl.id !== playlistId) return pl;
          if (
            fromIdx === toIdx ||
            fromIdx < 0 ||
            toIdx < 0 ||
            fromIdx >= pl.trackPaths.length ||
            toIdx >= pl.trackPaths.length
          ) {
            return pl;
          }
          const copy = [...pl.trackPaths];
          const [moved] = copy.splice(fromIdx, 1);
          copy.splice(toIdx, 0, moved);
          return { ...pl, trackPaths: copy, updatedAt: Date.now() };
        })
      );
    },
    []
  );

  // Mini Notes
  const createNote = useCallback(
    (options?: {
      title?: string;
      content?: string;
      color?: NoteColorId;
      linkCurrentTrack?: boolean;
    }): MiniNote => {
      const now = Date.now();
      const linkTrack = options?.linkCurrentTrack ? currentTrack : null;
      const newNote: MiniNote = {
        id: `note_${now}_${Math.random().toString(36).slice(2, 6)}`,
        title: options?.title ?? "",
        content: options?.content ?? "",
        color: options?.color ?? "amber",
        pinned: false,
        linkedTrackPath: linkTrack ? linkTrack.path : null,
        linkedTrackTitle: linkTrack ? linkTrack.title : null,
        linkedTrackArtist: linkTrack ? linkTrack.artist : null,
        linkedTimestampSec: linkTrack
          ? Math.floor(yaoAudioEngine.getSnapshot().currentTime || 0)
          : null,
        createdAt: now,
        updatedAt: now,
      };
      setNotes((prev) => [newNote, ...prev]);
      return newNote;
    },
    [currentTrack]
  );

  const updateNote = useCallback(
    (id: string, patch: Partial<Omit<MiniNote, "id" | "createdAt">>) => {
      setNotes((prev) =>
        prev.map((n) =>
          n.id === id ? { ...n, ...patch, updatedAt: Date.now() } : n
        )
      );
    },
    []
  );

  const deleteNote = useCallback((id: string) => {
    setNotes((prev) => prev.filter((n) => n.id !== id));
  }, []);

  const togglePinNote = useCallback((id: string) => {
    setNotes((prev) =>
      prev.map((n) =>
        n.id === id ? { ...n, pinned: !n.pinned, updatedAt: Date.now() } : n
      )
    );
  }, []);

  const openNoteLinkedTrack = useCallback(
    async (note: MiniNote) => {
      if (!note.linkedTrackPath) return;
      const found = trackMap.get(note.linkedTrackPath);
      if (!found) {
        pushToast(
          "The linked song could not be found in your current library.",
          "warning"
        );
        return;
      }
      await playTrack(found, undefined, note.linkedTimestampSec ?? 0);
      pushToast(`Playing "${found.title}"`, "info");
    },
    [trackMap, playTrack, pushToast]
  );

  // Settings & Customization
  const updateSettings = useCallback(
    (patch: Partial<YaoAppearanceSettings>) => {
      setSettings((prev) => ({ ...prev, ...patch }));
    },
    []
  );

  const applyThemePreset = useCallback((preset: ThemePresetId) => {
    const presetConfig = THEME_PRESETS[preset];
    if (!presetConfig) return;
    setSettings((prev) => ({
      ...prev,
      ...presetConfig.patch,
      retroPixelMode: false,
    }));
  }, []);

  const setVolume = useCallback((vol: number) => {
    const clamped = Math.max(0, Math.min(1, vol));
    setSettings((prev) => ({
      ...prev,
      volume: clamped,
      muted: clamped === 0 ? true : false,
    }));
  }, []);

  const toggleMute = useCallback(() => {
    setSettings((prev) => ({ ...prev, muted: !prev.muted }));
  }, []);

  const toggleShuffle = useCallback(() => {
    setSettings((prev) => ({ ...prev, shuffle: !prev.shuffle }));
  }, []);

  const cycleRepeatMode = useCallback(() => {
    setSettings((prev) => {
      const order: RepeatMode[] = ["off", "all", "one"];
      const next = order[(order.indexOf(prev.repeatMode) + 1) % order.length];
      return { ...prev, repeatMode: next };
    });
  }, []);

  // Easter Egg: Click Yao "Y" logo 7 times within 3.2 seconds -> Retro Pixel Mode
  const triggerLogoEasterEggClick = useCallback(() => {
    const now = Date.now();
    const recent = logoClickHistoryRef.current.filter((t) => now - t < 3200);
    recent.push(now);
    logoClickHistoryRef.current = recent;

    if (recent.length >= 7) {
      logoClickHistoryRef.current = [];
      setSettings((prev) => {
        const nextMode = !prev.retroPixelMode;
        pushToast(
          nextMode
            ? "Easter Egg Unlocked: Yao Retro Pixel Deck ON!"
            : "Retro Pixel Deck disabled — restored modern UI.",
          "success"
        );
        return { ...prev, retroPixelMode: nextMode };
      });
    }
  }, [pushToast]);

  const resetStoreData = useCallback(
    async (store: YaoStoreName | "all") => {
      await resetJsonStore(store);
      if (store === "settings" || store === "all") {
        setSettings(DEFAULT_APPEARANCE_SETTINGS);
      }
      if (store === "library" || store === "all") {
        yaoAudioEngine.pause();
        setFolders([]);
        setManualFiles([]);
        setTracks([]);
        setFolderStats([]);
        setQueuePaths([]);
        setQueueIndex(-1);
      }
      if (store === "playlists" || store === "all") {
        setPlaylists([]);
        setSelectedPlaylistId(null);
      }
      if (store === "favorites" || store === "all") {
        setFavoritePaths([]);
        setFavoritedAt({});
      }
      if (store === "history" || store === "all") {
        setRecentlyPlayed([]);
        setPlayCounts({});
        setLastSession(null);
      }
      if (store === "notes" || store === "all") {
        setNotes([]);
      }
      pushToast(
        store === "all"
          ? "All local Yao preferences & stores reset."
          : `Reset ${store}.json successfully.`,
        "info"
      );
    },
    [pushToast]
  );

  // Tauri native OS file drag-and-drop listener
  useEffect(() => {
    if (!isTauriRuntime()) return;
    let unlisten: (() => void) | undefined;

    getCurrentWindow()
      .onDragDropEvent(async (event) => {
        if (event.payload.type !== "drop") return;
        const droppedPaths = event.payload.paths || [];
        const audioExts = [".mp3", ".wav", ".flac", ".m4a", ".aac", ".ogg", ".opus"];
        const validFiles = droppedPaths
          .map((p) => p.replace(/\\/g, "/"))
          .filter((p) =>
            audioExts.some((ext) => p.toLowerCase().endsWith(ext))
          );

        if (validFiles.length === 0) return;

        try {
          const probedTracks: Track[] = [];
          for (const fp of validFiles) {
            try {
              const t = await probeSingleAudio(fp);
              probedTracks.push(t);
            } catch {
              // skip unreadable
            }
          }
          if (probedTracks.length > 0) {
            setManualFiles((prev) => {
              const s = new Set(prev.map((x) => x.toLowerCase()));
              const merged = [...prev];
              for (const f of validFiles) {
                if (!s.has(f.toLowerCase())) merged.push(f);
              }
              return merged;
            });
            setTracks((prev) => {
              const map = new Map(prev.map((t) => [t.path, t]));
              for (const pt of probedTracks) {
                map.set(pt.path, pt);
              }
              return Array.from(map.values());
            });
            await playTrack(probedTracks[0], probedTracks, 0);
            pushToast(
              `Dropped & playing ${probedTracks.length} audio file(s).`,
              "success"
            );
          }
        } catch (err) {
          pushToast(extractErrorMessage(err), "error");
        }
      })
      .then((fn) => {
        unlisten = fn;
      })
      .catch(() => {});

    return () => {
      unlisten?.();
    };
  }, [playTrack, pushToast]);

  const value = useMemo<YaoContextValue>(
    () => ({
      activePage,
      setActivePage,
      librarySubTab,
      setLibrarySubTab,
      globalSearch,
      setGlobalSearch,
      selectedAlbumKey,
      setSelectedAlbumKey,
      selectedArtistKey,
      setSelectedArtistKey,
      selectedGenreKey,
      setSelectedGenreKey,
      selectedPlaylistId,
      setSelectedPlaylistId,
      quickNoteOpen,
      setQuickNoteOpen,
      nowPlayingTab,
      setNowPlayingTab,
      lyricsExpanded,
      setLyricsExpanded,
      isHydrated,
      isScanning,
      folders,
      manualFiles,
      tracks,
      trackMap,
      folderStats,
      addMusicFolder,
      addMusicFiles,
      rescanLibrary,
      removeMusicFolder,
      markTrackLyricsStatus,
      audioSnap,
      currentTrack,
      queuePaths,
      queueIndex,
      playTrack,
      playCollection,
      togglePlay,
      seekTo,
      seekRelative,
      nextTrack,
      prevTrack,
      addToQueue,
      addTracksToQueue,
      removeFromQueue,
      reorderQueue,
      clearQueue,
      playQueueIndex,
      favoritePaths,
      favoriteSet,
      toggleFavorite,
      setTracksFavorite,
      recentlyPlayed,
      playCounts,
      lastSession,
      resumeLastSession,
      playlists,
      createPlaylist,
      renamePlaylist,
      deletePlaylist,
      addTracksToPlaylist,
      removeTrackFromPlaylist,
      removeTracksByPathFromPlaylist,
      reorderPlaylistTrack,
      notes,
      notesSaveState,
      createNote,
      updateNote,
      deleteNote,
      togglePinNote,
      openNoteLinkedTrack,
      settings,
      updateSettings,
      applyThemePreset,
      setVolume,
      toggleMute,
      toggleShuffle,
      cycleRepeatMode,
      triggerLogoEasterEggClick,
      resetStoreData,
      toasts,
      pushToast,
      dismissToast,
    }),
    [
      activePage,
      librarySubTab,
      globalSearch,
      selectedAlbumKey,
      selectedArtistKey,
      selectedGenreKey,
      selectedPlaylistId,
      quickNoteOpen,
      nowPlayingTab,
      lyricsExpanded,
      isHydrated,
      isScanning,
      folders,
      manualFiles,
      tracks,
      trackMap,
      folderStats,
      addMusicFolder,
      addMusicFiles,
      rescanLibrary,
      removeMusicFolder,
      markTrackLyricsStatus,
      audioSnap,
      currentTrack,
      queuePaths,
      queueIndex,
      playTrack,
      playCollection,
      togglePlay,
      seekTo,
      seekRelative,
      nextTrack,
      prevTrack,
      addToQueue,
      addTracksToQueue,
      removeFromQueue,
      reorderQueue,
      clearQueue,
      playQueueIndex,
      favoritePaths,
      favoriteSet,
      toggleFavorite,
      setTracksFavorite,
      recentlyPlayed,
      playCounts,
      lastSession,
      resumeLastSession,
      playlists,
      createPlaylist,
      renamePlaylist,
      deletePlaylist,
      addTracksToPlaylist,
      removeTrackFromPlaylist,
      removeTracksByPathFromPlaylist,
      reorderPlaylistTrack,
      notes,
      notesSaveState,
      createNote,
      updateNote,
      deleteNote,
      togglePinNote,
      openNoteLinkedTrack,
      settings,
      updateSettings,
      applyThemePreset,
      setVolume,
      toggleMute,
      toggleShuffle,
      cycleRepeatMode,
      triggerLogoEasterEggClick,
      resetStoreData,
      toasts,
      pushToast,
      dismissToast,
    ]
  );

  return <YaoContext.Provider value={value}>{children}</YaoContext.Provider>;
};

export function useYao(): YaoContextValue {
  const ctx = useContext(YaoContext);
  if (!ctx) {
    throw new Error("useYao must be used inside YaoProvider");
  }
  return ctx;
}
