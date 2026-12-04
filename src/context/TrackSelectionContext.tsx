import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import ReactDOM from "react-dom";
import {
  CheckSquare,
  ChevronRight,
  ClipboardPaste,
  Copy,
  Disc3,
  FolderOpen,
  Heart,
  ListPlus,
  Mic2,
  Play,
  PlusCircle,
  StickyNote,
  Trash2,
} from "lucide-react";
import { isEditableElement } from "../hooks/useKeyboardShortcuts";
import { isTauriRuntime, revealInFolder } from "../services/tauriBridge";
import { Track } from "../types/music";
import { useYao } from "./YaoContext";

export interface OpenTrackMenuParams {
  x: number;
  y: number;
  anchorKey?: string;
  track: Track;
  index: number;
  contextTracks: Track[];
  scopeId: string;
  playlistId?: string | null;
  onRemoveSingle?: () => void;
}

interface ActiveTrackMenuState extends OpenTrackMenuParams {
  targetTracks: Track[];
}

interface TrackSelectionContextValue {
  selectedPaths: string[];
  selectedSet: Set<string>;
  copiedPaths: string[];
  activeMenuAnchorKey: string | null;
  registerTrackList: (scopeId: string, tracks: Track[], playlistId?: string | null) => void;
  handleRowClick: (
    e: React.MouseEvent,
    track: Track,
    index: number,
    contextTracks: Track[],
    scopeId: string
  ) => void;
  openTrackContextMenu: (params: OpenTrackMenuParams) => void;
  closeTrackContextMenu: () => void;
  clearSelection: () => void;
  selectAllInActiveList: () => void;
  copySelectedTracks: () => void;
  pasteCopiedTracks: (explicitPlaylistId?: string) => void;
}

const TrackSelectionContext = createContext<TrackSelectionContextValue | null>(
  null
);

export const TrackSelectionProvider: React.FC<{
  children: React.ReactNode;
}> = ({ children }) => {
  const {
    activePage,
    setActivePage,
    selectedPlaylistId,
    setSelectedPlaylistId,
    setSelectedArtistKey,
    setSelectedAlbumKey,
    playlists,
    createPlaylist,
    addTracksToPlaylist,
    removeTracksByPathFromPlaylist,
    playTrack,
    playCollection,
    addTracksToQueue,
    favoriteSet,
    setTracksFavorite,
    createNote,
    setQuickNoteOpen,
    pushToast,
  } = useYao();

  const [selectedPaths, setSelectedPaths] = useState<string[]>([]);
  const [copiedPaths, setCopiedPaths] = useState<string[]>([]);
  const [menuState, setMenuState] = useState<ActiveTrackMenuState | null>(null);
  const [playlistSubmenuOpen, setPlaylistSubmenuOpen] = useState(false);

  const anchorIndexRef = useRef<number | null>(null);
  const anchorScopeRef = useRef<string | null>(null);

  const activeListRef = useRef<{
    scopeId: string;
    tracks: Track[];
    playlistId?: string | null;
  }>({
    scopeId: "",
    tracks: [],
    playlistId: null,
  });

  const selectedSet = useMemo(() => new Set(selectedPaths), [selectedPaths]);

  // Clear row selection & close popup when changing top-level pages (clipboard persists!)
  useEffect(() => {
    setSelectedPaths([]);
    setMenuState(null);
    setPlaylistSubmenuOpen(false);
    anchorIndexRef.current = null;
    anchorScopeRef.current = null;
  }, [activePage, selectedPlaylistId]);

  const registerTrackList = useCallback(
    (scopeId: string, tracks: Track[], playlistId: string | null = null) => {
      // Keep activeListRef fresh when the currently focused scope updates or if none focused yet
      if (
        !activeListRef.current.scopeId ||
        activeListRef.current.scopeId === scopeId ||
        anchorScopeRef.current === scopeId
      ) {
        activeListRef.current = { scopeId, tracks, playlistId };
      } else if (activeListRef.current.tracks.length === 0 && tracks.length > 0) {
        activeListRef.current = { scopeId, tracks, playlistId };
      }
    },
    []
  );

  const closeTrackContextMenu = useCallback(() => {
    setMenuState(null);
    setPlaylistSubmenuOpen(false);
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedPaths([]);
    anchorIndexRef.current = null;
  }, []);

  const handleRowClick = useCallback(
    (
      e: React.MouseEvent,
      track: Track,
      index: number,
      contextTracks: Track[],
      scopeId: string
    ) => {
      closeTrackContextMenu();
      activeListRef.current = {
        scopeId,
        tracks: contextTracks,
        playlistId: activeListRef.current.playlistId,
      };

      const isShift = e.shiftKey;
      const isCtrlOrMeta = e.ctrlKey || e.metaKey;

      if (
        isShift &&
        anchorScopeRef.current === scopeId &&
        anchorIndexRef.current !== null &&
        contextTracks.length > 0
      ) {
        const start = Math.max(0, Math.min(anchorIndexRef.current, index));
        const end = Math.min(
          contextTracks.length - 1,
          Math.max(anchorIndexRef.current, index)
        );
        const rangePaths = contextTracks.slice(start, end + 1).map((t) => t.path);
        if (isCtrlOrMeta) {
          setSelectedPaths((prev) => {
            const s = new Set(prev);
            for (const p of rangePaths) s.add(p);
            return Array.from(s);
          });
        } else {
          setSelectedPaths(rangePaths);
        }
        return;
      }

      if (isCtrlOrMeta) {
        setSelectedPaths((prev) => {
          const exists = prev.includes(track.path);
          if (exists) {
            return prev.filter((p) => p !== track.path);
          }
          return [...prev, track.path];
        });
        anchorIndexRef.current = index;
        anchorScopeRef.current = scopeId;
        return;
      }

      // Standard single click: ONLY select this track (never auto-play)
      setSelectedPaths([track.path]);
      anchorIndexRef.current = index;
      anchorScopeRef.current = scopeId;
    },
    [closeTrackContextMenu]
  );

  const openTrackContextMenu = useCallback(
    (params: OpenTrackMenuParams) => {
      // If clicking the exact same 3-dot button while open, toggle it closed
      if (
        params.anchorKey &&
        menuState?.anchorKey &&
        params.anchorKey === menuState.anchorKey
      ) {
        closeTrackContextMenu();
        return;
      }

      activeListRef.current = {
        scopeId: params.scopeId,
        tracks: params.contextTracks,
        playlistId: params.playlistId ?? null,
      };

      let targetTracks: Track[];
      if (selectedSet.has(params.track.path) && selectedPaths.length > 1) {
        // Preserve multi-selection in visual list order
        const inList = params.contextTracks.filter((t) =>
          selectedSet.has(t.path)
        );
        targetTracks = inList.length > 0 ? inList : [params.track];
      } else {
        setSelectedPaths([params.track.path]);
        anchorIndexRef.current = params.index;
        anchorScopeRef.current = params.scopeId;
        targetTracks = [params.track];
      }

      setPlaylistSubmenuOpen(false);
      setMenuState({
        ...params,
        targetTracks,
      });
    },
    [menuState?.anchorKey, selectedSet, selectedPaths.length, closeTrackContextMenu]
  );

  const selectAllInActiveList = useCallback(() => {
    const list = activeListRef.current.tracks;
    if (!list || list.length === 0) return;
    const allPaths = list.map((t) => t.path);
    setSelectedPaths(allPaths);
    anchorIndexRef.current = 0;
    anchorScopeRef.current = activeListRef.current.scopeId;
    pushToast(`Selected all ${allPaths.length} song(s).`, "info");
  }, [pushToast]);

  const copySelectedTracks = useCallback(() => {
    if (selectedPaths.length === 0) return;
    setCopiedPaths(selectedPaths);
    pushToast(
      `Copied ${selectedPaths.length} song(s) — open a Playlist and press Ctrl+V to paste.`,
      "success"
    );
  }, [selectedPaths, pushToast]);

  const pasteCopiedTracks = useCallback(
    (explicitPlaylistId?: string) => {
      if (copiedPaths.length === 0) {
        pushToast("Clipboard kosong — pilih lagu lalu tekan Ctrl+C dulu.", "info");
        return;
      }

      const targetId =
        explicitPlaylistId ||
        (activePage === "playlists"
          ? selectedPlaylistId ||
            (playlists.length > 0 ? playlists[0].id : "__favorites__")
          : null);

      if (!targetId) {
        pushToast(
          "Buka halaman Playlists (pilih playlist tujuan) lalu tekan Ctrl+V.",
          "info"
        );
        return;
      }

      if (targetId === "__favorites__") {
        setTracksFavorite(copiedPaths, true);
        return;
      }

      const foundPl = playlists.find((p) => p.id === targetId);
      if (foundPl) {
        addTracksToPlaylist(foundPl.id, copiedPaths);
      } else {
        const created = createPlaylist("New Playlist", "", copiedPaths);
        setSelectedPlaylistId(created.id);
        setActivePage("playlists");
      }
    },
    [
      copiedPaths,
      activePage,
      selectedPlaylistId,
      playlists,
      setTracksFavorite,
      addTracksToPlaylist,
      createPlaylist,
      setSelectedPlaylistId,
      setActivePage,
      pushToast,
    ]
  );

  // Global Ctrl+A, Ctrl+C, Ctrl+V, and Escape handlers for track selection & clipboard
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableElement(e.target)) return;

      // Do not hijack native text copy if user highlighted actual DOM text
      const domSelection = window.getSelection?.()?.toString() || "";

      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey) {
        const key = e.key.toLowerCase();
        if (key === "a") {
          if (activeListRef.current.tracks.length > 0) {
            e.preventDefault();
            selectAllInActiveList();
          }
          return;
        }
        if (key === "c" && !domSelection) {
          if (selectedPaths.length > 0) {
            e.preventDefault();
            copySelectedTracks();
          }
          return;
        }
        if (key === "v") {
          if (copiedPaths.length > 0) {
            e.preventDefault();
            pasteCopiedTracks();
          }
          return;
        }
      }

      if (e.key === "Escape") {
        if (menuState) {
          e.preventDefault();
          closeTrackContextMenu();
        } else if (selectedPaths.length > 0) {
          clearSelection();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    selectAllInActiveList,
    copySelectedTracks,
    pasteCopiedTracks,
    selectedPaths.length,
    copiedPaths.length,
    menuState,
    closeTrackContextMenu,
    clearSelection,
  ]);

  // Close Portal context menu on outside click, scroll, or window resize
  const menuBoxRef = useRef<HTMLDivElement | null>(null);
  const [clampedPos, setClampedPos] = useState<{ left: number; top: number; submenuLeft: boolean }>({
    left: 0,
    top: 0,
    submenuLeft: false,
  });

  useLayoutEffect(() => {
    if (!menuState || !menuBoxRef.current) return;
    const rect = menuBoxRef.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let left = menuState.x;
    let top = menuState.y;

    // If opened from 3-dot button, align right edge nicely if overflowing right
    if (left + rect.width > vw - 10) {
      left = Math.max(10, vw - rect.width - 10);
    }
    if (top + rect.height > vh - 10) {
      top = Math.max(10, vh - rect.height - 10);
    }

    const submenuLeft = left + rect.width + 215 > vw - 8;
    setClampedPos({ left, top, submenuLeft });
  }, [menuState]);

  useEffect(() => {
    if (!menuState) return;

    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (menuBoxRef.current && target && menuBoxRef.current.contains(target)) {
        return;
      }
      // Let 3-dot toggle button handle its own click without double-reopening
      if (
        target instanceof HTMLElement &&
        target.closest("[data-yao-menu-trigger]")
      ) {
        return;
      }
      closeTrackContextMenu();
    };

    const onScrollOrResize = (e: Event) => {
      // Allow scrolling inside the playlist submenu itself!
      if (
        menuBoxRef.current &&
        e.target instanceof Node &&
        menuBoxRef.current.contains(e.target)
      ) {
        return;
      }
      closeTrackContextMenu();
    };

    window.addEventListener("mousedown", onPointerDown, true);
    window.addEventListener("scroll", onScrollOrResize, true);
    window.addEventListener("resize", onScrollOrResize);
    window.addEventListener("blur", closeTrackContextMenu);

    return () => {
      window.removeEventListener("mousedown", onPointerDown, true);
      window.removeEventListener("scroll", onScrollOrResize, true);
      window.removeEventListener("resize", onScrollOrResize);
      window.removeEventListener("blur", closeTrackContextMenu);
    };
  }, [menuState, closeTrackContextMenu]);

  const value = useMemo<TrackSelectionContextValue>(
    () => ({
      selectedPaths,
      selectedSet,
      copiedPaths,
      activeMenuAnchorKey: menuState?.anchorKey || null,
      registerTrackList,
      handleRowClick,
      openTrackContextMenu,
      closeTrackContextMenu,
      clearSelection,
      selectAllInActiveList,
      copySelectedTracks,
      pasteCopiedTracks,
    }),
    [
      selectedPaths,
      selectedSet,
      copiedPaths,
      menuState?.anchorKey,
      registerTrackList,
      handleRowClick,
      openTrackContextMenu,
      closeTrackContextMenu,
      clearSelection,
      selectAllInActiveList,
      copySelectedTracks,
      pasteCopiedTracks,
    ]
  );

  // Compute menu derived flags
  const targetTracks = menuState?.targetTracks || [];
  const isMulti = targetTracks.length > 1;
  const primaryTrack = menuState?.track || null;
  const allTargetsFavorited =
    targetTracks.length > 0 &&
    targetTracks.every((t) => favoriteSet.has(t.path));

  return (
    <TrackSelectionContext.Provider value={value}>
      {children}

      {menuState &&
        primaryTrack &&
        typeof document !== "undefined" &&
        ReactDOM.createPortal(
          <div
            ref={menuBoxRef}
            className="yao-portal-context-menu"
            style={{
              left: `${clampedPos.left}px`,
              top: `${clampedPos.top}px`,
            }}
            role="menu"
            onContextMenu={(e) => e.preventDefault()}
          >
            <div className="yao-ctx-header">
              {isMulti ? (
                <span className="yao-ctx-badge">
                  {targetTracks.length} songs selected
                </span>
              ) : (
                <div className="yao-ctx-song-head">
                  <div className="yao-truncate yao-bold">
                    {primaryTrack.title}
                  </div>
                  <div className="yao-truncate yao-muted-sm">
                    {primaryTrack.artist}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              className="yao-ctx-item"
              onClick={() => {
                if (isMulti) {
                  void playCollection(targetTracks, false);
                } else {
                  void playTrack(primaryTrack, menuState.contextTracks, 0);
                }
                closeTrackContextMenu();
              }}
            >
              <Play size={14} />
              <span>{isMulti ? `Play ${targetTracks.length} Songs` : "Play Now"}</span>
            </button>

            <button
              type="button"
              className="yao-ctx-item"
              onClick={() => {
                addTracksToQueue(targetTracks, true);
                closeTrackContextMenu();
              }}
            >
              <Play size={14} />
              <span>Play Next</span>
            </button>

            <button
              type="button"
              className="yao-ctx-item"
              onClick={() => {
                addTracksToQueue(targetTracks, false);
                closeTrackContextMenu();
              }}
            >
              <ListPlus size={14} />
              <span>Add to Queue</span>
            </button>

            <div className="yao-ctx-sep" />

            {/* Add to Playlist Submenu Trigger */}
            <div
              className="yao-ctx-submenu-wrap"
              onMouseEnter={() => setPlaylistSubmenuOpen(true)}
              onMouseLeave={() => setPlaylistSubmenuOpen(false)}
            >
              <button
                type="button"
                className="yao-ctx-item yao-ctx-has-sub"
                onClick={() => setPlaylistSubmenuOpen((v) => !v)}
              >
                <span className="yao-ctx-item-left">
                  <PlusCircle size={14} />
                  <span>Add to Playlist</span>
                </span>
                <ChevronRight size={14} />
              </button>

              {playlistSubmenuOpen && (
                <div
                  className={`yao-ctx-submenu ${
                    clampedPos.submenuLeft ? "is-left" : "is-right"
                  }`}
                  role="menu"
                >
                  <button
                    type="button"
                    className="yao-ctx-item yao-ctx-accent"
                    onClick={() => {
                      const defaultName = isMulti
                        ? `Mix (${targetTracks.length} songs)`
                        : `${primaryTrack.title} Mix`;
                      createPlaylist(
                        defaultName,
                        "",
                        targetTracks.map((t) => t.path)
                      );
                      closeTrackContextMenu();
                    }}
                  >
                    <PlusCircle size={13} />
                    <span>+ New Playlist</span>
                  </button>

                  {playlists.length > 0 && <div className="yao-ctx-sep" />}

                  <div className="yao-ctx-submenu-scroll">
                    {playlists.length === 0 ? (
                      <div className="yao-ctx-empty-note">
                        Belum ada playlist lain
                      </div>
                    ) : (
                      playlists.map((pl) => (
                        <button
                          key={pl.id}
                          type="button"
                          className="yao-ctx-item"
                          onClick={() => {
                            addTracksToPlaylist(
                              pl.id,
                              targetTracks.map((t) => t.path)
                            );
                            closeTrackContextMenu();
                          }}
                        >
                          <span
                            className="yao-pl-dot"
                            style={{ backgroundColor: pl.accentColor }}
                          />
                          <span className="yao-truncate">{pl.name}</span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              className="yao-ctx-item"
              onClick={() => {
                setTracksFavorite(
                  targetTracks.map((t) => t.path),
                  !allTargetsFavorited
                );
                closeTrackContextMenu();
              }}
            >
              <Heart
                size={14}
                fill={allTargetsFavorited ? "currentColor" : "none"}
              />
              <span>
                {allTargetsFavorited
                  ? "Remove from Favorites"
                  : "Save to Favorites"}
              </span>
            </button>

            <div className="yao-ctx-sep" />

            <button
              type="button"
              className="yao-ctx-item"
              onClick={() => {
                const paths = targetTracks.map((t) => t.path);
                setCopiedPaths(paths);
                pushToast(
                  `Copied ${paths.length} song(s) to clipboard.`,
                  "success"
                );
                closeTrackContextMenu();
              }}
            >
              <Copy size={14} />
              <span>Copy {isMulti ? `${targetTracks.length} Songs` : "Song"}</span>
              <kbd className="yao-ctx-kbd">Ctrl+C</kbd>
            </button>

            {menuState.playlistId && copiedPaths.length > 0 && (
              <button
                type="button"
                className="yao-ctx-item"
                onClick={() => {
                  pasteCopiedTracks(menuState.playlistId || undefined);
                  closeTrackContextMenu();
                }}
              >
                <ClipboardPaste size={14} />
                <span>Paste {copiedPaths.length} Song(s)</span>
                <kbd className="yao-ctx-kbd">Ctrl+V</kbd>
              </button>
            )}

            <button
              type="button"
              className="yao-ctx-item"
              onClick={() => {
                selectAllInActiveList();
                closeTrackContextMenu();
              }}
            >
              <CheckSquare size={14} />
              <span>Select All</span>
              <kbd className="yao-ctx-kbd">Ctrl+A</kbd>
            </button>

            {!isMulti && (
              <>
                <div className="yao-ctx-sep" />
                <button
                  type="button"
                  className="yao-ctx-item"
                  onClick={() => {
                    setSelectedArtistKey(primaryTrack.artist.toLowerCase());
                    setActivePage("artists");
                    closeTrackContextMenu();
                  }}
                >
                  <Mic2 size={14} />
                  <span>Go to Artist</span>
                </button>

                <button
                  type="button"
                  className="yao-ctx-item"
                  onClick={() => {
                    const albumName = primaryTrack.album || "Unknown Album";
                    const albumArtist =
                      primaryTrack.albumArtist ||
                      primaryTrack.artist ||
                      "Unknown Artist";
                    setSelectedAlbumKey(
                      `${albumName.toLowerCase()}::${albumArtist.toLowerCase()}`
                    );
                    setActivePage("albums");
                    closeTrackContextMenu();
                  }}
                >
                  <Disc3 size={14} />
                  <span>Go to Album</span>
                </button>

                <button
                  type="button"
                  className="yao-ctx-item"
                  onClick={() => {
                    const run = async () => {
                      await playTrack(primaryTrack, menuState.contextTracks, 0);
                      createNote({
                        title: `Note on ${primaryTrack.title}`,
                        linkCurrentTrack: true,
                      });
                      setQuickNoteOpen(true);
                    };
                    void run();
                    closeTrackContextMenu();
                  }}
                >
                  <StickyNote size={14} />
                  <span>Jot Mini Note</span>
                </button>

                {isTauriRuntime() && (
                  <button
                    type="button"
                    className="yao-ctx-item"
                    onClick={() => {
                      void revealInFolder(primaryTrack.path);
                      closeTrackContextMenu();
                    }}
                  >
                    <FolderOpen size={14} />
                    <span>Show in Explorer</span>
                  </button>
                )}
              </>
            )}

            {(menuState.playlistId || menuState.onRemoveSingle) && (
              <>
                <div className="yao-ctx-sep" />
                <button
                  type="button"
                  className="yao-ctx-item yao-menu-danger"
                  onClick={() => {
                    if (
                      menuState.playlistId &&
                      menuState.playlistId !== "__favorites__"
                    ) {
                      if (isMulti) {
                        removeTracksByPathFromPlaylist(
                          menuState.playlistId,
                          targetTracks.map((t) => t.path)
                        );
                      } else if (menuState.onRemoveSingle) {
                        menuState.onRemoveSingle();
                      } else {
                        removeTracksByPathFromPlaylist(menuState.playlistId, [
                          primaryTrack.path,
                        ]);
                      }
                    } else if (menuState.onRemoveSingle) {
                      menuState.onRemoveSingle();
                    }
                    closeTrackContextMenu();
                  }}
                >
                  <Trash2 size={14} />
                  <span>
                    {isMulti
                      ? `Remove ${targetTracks.length} Songs from Playlist`
                      : "Remove from Playlist"}
                  </span>
                </button>
              </>
            )}
          </div>,
          document.body
        )}
    </TrackSelectionContext.Provider>
  );
};

export function useTrackSelection(): TrackSelectionContextValue {
  const ctx = useContext(TrackSelectionContext);
  if (!ctx) {
    throw new Error(
      "useTrackSelection must be used within TrackSelectionProvider"
    );
  }
  return ctx;
}
