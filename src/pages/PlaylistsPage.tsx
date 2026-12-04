import React, { useEffect, useMemo, useState } from "react";
import {
  Plus,
  Play,
  Shuffle,
  Trash2,
  Edit3,
  Check,
  ArrowUp,
  ArrowDown,
  Heart,
  Music2,
  Search,
  ClipboardPaste,
} from "lucide-react";
import { ArtworkImage } from "../components/common/ArtworkImage";
import { TrackRow } from "../components/common/TrackRow";
import { useTrackSelection } from "../context/TrackSelectionContext";
import { useYao } from "../context/YaoContext";
import { Track } from "../types/music";
import { formatTotalHoursMins } from "../utils/formatters";

export const PlaylistsPage: React.FC = () => {
  const {
    playlists,
    selectedPlaylistId,
    setSelectedPlaylistId,
    createPlaylist,
    renamePlaylist,
    deletePlaylist,
    addTracksToPlaylist,
    removeTrackFromPlaylist,
    reorderPlaylistTrack,
    favoritePaths,
    tracks,
    trackMap,
    playCollection,
    settings,
  } = useYao();

  const { copiedPaths, pasteCopiedTracks, registerTrackList } =
    useTrackSelection();

  const [newPlName, setNewPlName] = useState("");
  const [newPlDesc, setNewPlDesc] = useState("");
  const [showCreateForm, setShowCreateForm] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editDesc, setEditDesc] = useState("");

  const [pickerQuery, setPickerQuery] = useState("");
  const [showSongPicker, setShowSongPicker] = useState(false);
  const [dropActive, setDropActive] = useState(false);

  const activeId =
    selectedPlaylistId ||
    (playlists.length > 0 ? playlists[0].id : "__favorites__");

  const isFavoritesView = activeId === "__favorites__";
  const activePlaylist = useMemo(
    () => playlists.find((p) => p.id === activeId) || null,
    [playlists, activeId]
  );

  const resolvedTracks = useMemo<Track[]>(() => {
    const paths = isFavoritesView
      ? favoritePaths
      : activePlaylist?.trackPaths || [];
    return paths
      .map((p) => trackMap.get(p))
      .filter((t): t is Track => Boolean(t));
  }, [isFavoritesView, favoritePaths, activePlaylist, trackMap]);

  const totalDur = useMemo(
    () => resolvedTracks.reduce((acc, t) => acc + (t.durationSec || 0), 0),
    [resolvedTracks]
  );

  useEffect(() => {
    registerTrackList(
      "playlist-detail",
      resolvedTracks,
      isFavoritesView ? "__favorites__" : activePlaylist?.id || null
    );
  }, [registerTrackList, resolvedTracks, isFavoritesView, activePlaylist?.id]);

  const addableSongs = useMemo(() => {
    if (!activePlaylist) return [];
    const existing = new Set(activePlaylist.trackPaths);
    const q = pickerQuery.trim().toLowerCase();
    return tracks
      .filter((t) => !existing.has(t.path))
      .filter(
        (t) =>
          !q ||
          t.title.toLowerCase().includes(q) ||
          t.artist.toLowerCase().includes(q) ||
          t.album.toLowerCase().includes(q)
      )
      .slice(0, 40);
  }, [activePlaylist, tracks, pickerQuery]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlName.trim()) return;
    const created = createPlaylist(newPlName, newPlDesc);
    setNewPlName("");
    setNewPlDesc("");
    setShowCreateForm(false);
    setSelectedPlaylistId(created.id);
  };

  return (
    <div className="yao-page">
      <div className="yao-playlists-layout">
        {/* Left column: playlist selector */}
        <div className="yao-pl-Master">
          <div className="yao-section-header">
            <h2>Playlists</h2>
            <button
              type="button"
              className="yao-btn yao-btn-primary"
              onClick={() => setShowCreateForm((v) => !v)}
            >
              <Plus size={14} /> New
            </button>
          </div>

          {showCreateForm && (
            <form onSubmit={handleCreate} className="yao-card-form">
              <input
                type="text"
                placeholder="Playlist title..."
                value={newPlName}
                onChange={(e) => setNewPlName(e.target.value)}
                className="yao-input"
                autoFocus
              />
              <input
                type="text"
                placeholder="Optional mood or description..."
                value={newPlDesc}
                onChange={(e) => setNewPlDesc(e.target.value)}
                className="yao-input"
              />
              <div className="yao-form-actions">
                <button
                  type="button"
                  className="yao-btn yao-btn-ghost"
                  onClick={() => setShowCreateForm(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="yao-btn yao-btn-primary">
                  Create
                </button>
              </div>
            </form>
          )}

          <div className="yao-pl-cards-list">
            <button
              type="button"
              className={`yao-pl-select-card ${
                isFavoritesView ? "is-active" : ""
              }`}
              onClick={() => setSelectedPlaylistId("__favorites__")}
            >
              <span className="yao-pl-heart-box">
                <Heart size={18} fill="currentColor" />
              </span>
              <div className="yao-pl-select-info">
                <div className="yao-truncate yao-bold">Favorites</div>
                <div className="yao-muted-sm">
                  {favoritePaths.length} tracks
                </div>
              </div>
            </button>

            {playlists.map((pl) => {
              const firstArt = trackMap.get(pl.trackPaths[0] || "")?.artworkPath;
              return (
                <button
                  key={pl.id}
                  type="button"
                  className={`yao-pl-select-card ${
                    activeId === pl.id ? "is-active" : ""
                  }`}
                  onClick={() => setSelectedPlaylistId(pl.id)}
                >
                  <ArtworkImage
                    artworkPath={firstArt}
                    title={pl.name}
                    className="yao-pl-select-thumb"
                    limitProcessing={settings.limitArtworkProcessing}
                  />
                  <div className="yao-pl-select-info">
                    <div className="yao-truncate yao-bold">{pl.name}</div>
                    <div className="yao-muted-sm">
                      {pl.trackPaths.length} tracks
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right column: playlist detail */}
        <div className="yao-pl-Detail">
          <div className="yao-detail-hero">
            <ArtworkImage
              artworkPath={resolvedTracks[0]?.artworkPath}
              title={
                isFavoritesView
                  ? "Favorites"
                  : activePlaylist?.name || "Playlist"
              }
              className="yao-detail-hero-art"
              limitProcessing={settings.limitArtworkProcessing}
            />

            <div className="yao-detail-hero-meta">
              <span className="yao-kicker">
                {isFavoritesView ? "SMART COLLECTION" : "LOCAL PLAYLIST"}
              </span>

              {activePlaylist && editingId === activePlaylist.id ? (
                <div className="yao-inline-rename">
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="yao-input"
                  />
                  <input
                    type="text"
                    value={editDesc}
                    onChange={(e) => setEditDesc(e.target.value)}
                    placeholder="Description..."
                    className="yao-input"
                  />
                  <button
                    type="button"
                    className="yao-btn yao-btn-primary"
                    onClick={() => {
                      renamePlaylist(activePlaylist.id, editName, editDesc);
                      setEditingId(null);
                    }}
                  >
                    <Check size={14} /> Save
                  </button>
                </div>
              ) : (
                <>
                  <h1 className="yao-detail-title">
                    {isFavoritesView
                      ? "Favorites"
                      : activePlaylist?.name || "No Playlist Selected"}
                  </h1>
                  <p className="yao-detail-desc">
                    {isFavoritesView
                      ? "Songs you marked with a heart across Yao."
                      : activePlaylist?.description ||
                        "Drag tracks onto this playlist or use Add Songs."}
                  </p>
                </>
              )}

              <div className="yao-detail-stats">
                {resolvedTracks.length} tracks · {formatTotalHoursMins(totalDur)}
              </div>

              <div className="yao-header-btn-group">
                <button
                  type="button"
                  className="yao-btn yao-btn-primary"
                  disabled={resolvedTracks.length === 0}
                  onClick={() => void playCollection(resolvedTracks, false)}
                >
                  <Play size={15} fill="currentColor" /> Play
                </button>
                <button
                  type="button"
                  className="yao-btn yao-btn-subtle"
                  disabled={resolvedTracks.length === 0}
                  onClick={() => void playCollection(resolvedTracks, true)}
                >
                  <Shuffle size={15} /> Shuffle
                </button>

                {copiedPaths.length > 0 && (
                  <button
                    type="button"
                    className="yao-btn yao-btn-subtle"
                    onClick={() =>
                      pasteCopiedTracks(
                        isFavoritesView ? "__favorites__" : activePlaylist?.id
                      )
                    }
                    title="Paste copied songs into this list (Ctrl+V)"
                  >
                    <ClipboardPaste size={15} /> Paste ({copiedPaths.length})
                  </button>
                )}

                {activePlaylist && (
                  <>
                    <button
                      type="button"
                      className="yao-btn yao-btn-subtle"
                      onClick={() => setShowSongPicker((v) => !v)}
                    >
                      <Plus size={15} /> Add Songs
                    </button>
                    <button
                      type="button"
                      className="yao-icon-btn"
                      onClick={() => {
                        setEditingId(activePlaylist.id);
                        setEditName(activePlaylist.name);
                        setEditDesc(activePlaylist.description);
                      }}
                      title="Rename playlist"
                    >
                      <Edit3 size={15} />
                    </button>
                    <button
                      type="button"
                      className="yao-icon-btn yao-text-danger"
                      onClick={() => deletePlaylist(activePlaylist.id)}
                      title="Delete playlist"
                    >
                      <Trash2 size={15} />
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Add Songs Drawer */}
          {activePlaylist && showSongPicker && (
            <div className="yao-song-picker-box">
              <div className="yao-picker-search">
                <Search size={14} />
                <input
                  type="text"
                  placeholder="Search library songs to add..."
                  value={pickerQuery}
                  onChange={(e) => setPickerQuery(e.target.value)}
                  className="yao-search-input"
                />
              </div>
              <div className="yao-picker-list">
                {addableSongs.length === 0 ? (
                  <p className="yao-muted-note">
                    No additional matching songs in library.
                  </p>
                ) : (
                  addableSongs.map((song) => (
                    <div key={song.path} className="yao-picker-row">
                      <div className="yao-truncate">
                        <strong>{song.title}</strong> — {song.artist}
                      </div>
                      <button
                        type="button"
                        className="yao-btn yao-btn-ghost"
                        onClick={() =>
                          addTracksToPlaylist(activePlaylist.id, [song.path])
                        }
                      >
                        <Plus size={13} /> Add
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Drag-and-Drop Fun Zone for User Playlists */}
          {activePlaylist && (
            <div
              className={`yao-drop-zone ${dropActive ? "is-over" : ""}`}
              onDragOver={(e) => {
                if (e.dataTransfer.types.includes("application/x-yao-track")) {
                  e.preventDefault();
                  setDropActive(true);
                }
              }}
              onDragLeave={() => setDropActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDropActive(false);
                const multiRaw = e.dataTransfer.getData(
                  "application/x-yao-tracks"
                );
                if (multiRaw) {
                  try {
                    const parsed = JSON.parse(multiRaw) as string[];
                    if (Array.isArray(parsed) && parsed.length > 0) {
                      addTracksToPlaylist(activePlaylist.id, parsed);
                      return;
                    }
                  } catch {
                    // fallback to single track
                  }
                }
                const path = e.dataTransfer.getData("application/x-yao-track");
                if (path) {
                  addTracksToPlaylist(activePlaylist.id, [path]);
                }
              }}
            >
              <Music2 size={16} />
              <span>
                Drag any song row here to drop it into{" "}
                <strong>{activePlaylist.name}</strong>
              </span>
            </div>
          )}

          {/* Tracklist */}
          {resolvedTracks.length === 0 ? (
            <div className="yao-empty-card">
              <h3>No songs in this list yet</h3>
              <p>
                {isFavoritesView
                  ? "Click the heart icon on any track to add it to Favorites."
                  : "Click Add Songs above or drag songs from Library."}
              </p>
            </div>
          ) : (
            <div className="yao-track-list-card">
              {resolvedTracks.map((t, idx) => (
                <div key={`${t.path}_${idx}`} className="yao-pl-track-wrap">
                  <div className="yao-pl-track-flex">
                    <TrackRow
                      track={t}
                      index={idx}
                      contextTracks={resolvedTracks}
                      scopeId="playlist-detail"
                      playlistId={
                        isFavoritesView
                          ? "__favorites__"
                          : activePlaylist?.id || null
                      }
                      onRemoveFromList={
                        activePlaylist
                          ? () =>
                              removeTrackFromPlaylist(activePlaylist.id, idx)
                          : undefined
                      }
                    />
                  </div>
                  {activePlaylist && (
                    <div className="yao-pl-reorder-btns">
                      <button
                        type="button"
                        className="yao-icon-btn-xs"
                        disabled={idx === 0}
                        onClick={() =>
                          reorderPlaylistTrack(activePlaylist.id, idx, idx - 1)
                        }
                        title="Move song up"
                      >
                        <ArrowUp size={12} />
                      </button>
                      <button
                        type="button"
                        className="yao-icon-btn-xs"
                        disabled={idx === resolvedTracks.length - 1}
                        onClick={() =>
                          reorderPlaylistTrack(activePlaylist.id, idx, idx + 1)
                        }
                        title="Move song down"
                      >
                        <ArrowDown size={12} />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
