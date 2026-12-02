import React, { useState } from "react";
import {
  Heart,
  ListPlus,
  MoreHorizontal,
  Play,
  Pause,
  PlusCircle,
  FolderOpen,
  StickyNote,
  Trash2,
} from "lucide-react";
import { useYao } from "../../context/YaoContext";
import { revealInFolder, isTauriRuntime } from "../../services/tauriBridge";
import { Playlist, Track } from "../../types/music";
import { formatDuration } from "../../utils/formatters";
import { ArtworkImage } from "./ArtworkImage";

export interface PureTrackRowProps {
  track: Track;
  index: number;
  isCurrent: boolean;
  isPlayingCurrent: boolean;
  isFav: boolean;
  limitArtworkProcessing: boolean;
  showAlbum?: boolean;
  showGenre?: boolean;
  rowHeight?: number;
  playlists: Playlist[];
  onPrimaryPlay: (track: Track) => void;
  onToggleFavorite: (trackPath: string) => void;
  onAddToQueue: (track: Track, playNext: boolean) => void;
  onNoteForTrack: (track: Track) => void;
  onAddToPlaylist: (playlistId: string, trackPath: string) => void;
  onRemoveFromList?: () => void;
}

/**
 * Pure memoized row used inside VirtualizedTrackList so scrolling thousands of tracks
 * causes zero unnecessary React re-renders.
 */
export const PureTrackRow: React.FC<PureTrackRowProps> = React.memo(
  ({
    track,
    index,
    isCurrent,
    isPlayingCurrent,
    isFav,
    limitArtworkProcessing,
    showAlbum = true,
    showGenre = false,
    rowHeight,
    playlists,
    onPrimaryPlay,
    onToggleFavorite,
    onAddToQueue,
    onNoteForTrack,
    onAddToPlaylist,
    onRemoveFromList,
  }) => {
    const [menuOpen, setMenuOpen] = useState(false);

    const handleDragStart = (e: React.DragEvent<HTMLDivElement>) => {
      e.dataTransfer.setData("application/x-yao-track", track.path);
      e.dataTransfer.setData("text/plain", track.title);
      e.dataTransfer.effectAllowed = "copyMove";
    };

    return (
      <div
        className={`yao-track-row ${isCurrent ? "is-active" : ""}`}
        style={rowHeight ? { height: `${rowHeight}px` } : undefined}
        onDoubleClick={() => onPrimaryPlay(track)}
        draggable
        onDragStart={handleDragStart}
      >
        <button
          type="button"
          className="yao-track-num-btn"
          onClick={() => onPrimaryPlay(track)}
          aria-label={
            isPlayingCurrent ? `Pause ${track.title}` : `Play ${track.title}`
          }
        >
          <span className="yao-track-index">
            {isPlayingCurrent ? (
              <span className="yao-eq-indicator" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
            ) : (
              index + 1
            )}
          </span>
          <span className="yao-track-play-hover">
            {isPlayingCurrent ? <Pause size={14} /> : <Play size={14} />}
          </span>
        </button>

        <div className="yao-track-main" onClick={() => onPrimaryPlay(track)}>
          <ArtworkImage
            artworkPath={track.artworkPath}
            title={track.title}
            subtitle={track.artist}
            className="yao-track-thumb"
            limitProcessing={limitArtworkProcessing}
          />
          <div className="yao-track-titles">
            <div className="yao-track-title">
              <span className="yao-truncate">{track.title}</span>
              {track.hasLocalLyrics && (
                <span className="yao-lyrics-pill" title="Local lyrics available">
                  LRC
                </span>
              )}
            </div>
            <div className="yao-track-artist">{track.artist}</div>
          </div>
        </div>

        {showAlbum && (
          <div className="yao-track-album" title={track.album}>
            {track.album}
          </div>
        )}

        {showGenre && (
          <div className="yao-track-genre" title={track.genre}>
            <span className="yao-genre-chip">{track.genre}</span>
          </div>
        )}

        <div className="yao-track-meta-right">
          <span className="yao-format-badge">{track.format}</span>
          <button
            type="button"
            className={`yao-fav-btn ${isFav ? "is-fav" : ""}`}
            onClick={() => onToggleFavorite(track.path)}
            aria-label={isFav ? "Remove from favorites" : "Add to favorites"}
            title={isFav ? "Remove from Favorites" : "Save to Favorites"}
          >
            <Heart size={15} fill={isFav ? "currentColor" : "none"} />
          </button>

          <span className="yao-track-duration">
            {formatDuration(track.durationSec)}
          </span>

          <div className="yao-row-menu-wrap">
            <button
              type="button"
              className="yao-icon-btn-sm"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="Track actions"
            >
              <MoreHorizontal size={16} />
            </button>

            {menuOpen && (
              <>
                <div
                  className="yao-menu-backdrop"
                  onClick={() => setMenuOpen(false)}
                />
                <div className="yao-dropdown-menu" role="menu">
                  <button
                    type="button"
                    onClick={() => {
                      onAddToQueue(track, true);
                      setMenuOpen(false);
                    }}
                  >
                    <Play size={13} /> Play Next
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onAddToQueue(track, false);
                      setMenuOpen(false);
                    }}
                  >
                    <ListPlus size={13} /> Add to Queue
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onNoteForTrack(track);
                      setMenuOpen(false);
                    }}
                  >
                    <StickyNote size={13} /> Jot Mini Note
                  </button>

                  {playlists.length > 0 && (
                    <div className="yao-menu-divider-label">Add to Playlist</div>
                  )}
                  {playlists.slice(0, 6).map((pl) => (
                    <button
                      key={pl.id}
                      type="button"
                      onClick={() => {
                        onAddToPlaylist(pl.id, track.path);
                        setMenuOpen(false);
                      }}
                    >
                      <PlusCircle size={13} /> {pl.name}
                    </button>
                  ))}

                  {isTauriRuntime() && (
                    <button
                      type="button"
                      onClick={() => {
                        void revealInFolder(track.path);
                        setMenuOpen(false);
                      }}
                    >
                      <FolderOpen size={13} /> Show in Explorer
                    </button>
                  )}

                  {onRemoveFromList && (
                    <button
                      type="button"
                      className="yao-menu-danger"
                      onClick={() => {
                        onRemoveFromList();
                        setMenuOpen(false);
                      }}
                    >
                      <Trash2 size={13} /> Remove from Playlist
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }
);

PureTrackRow.displayName = "PureTrackRow";

interface TrackRowProps {
  track: Track;
  index: number;
  contextTracks: Track[];
  showAlbum?: boolean;
  showGenre?: boolean;
  onRemoveFromList?: () => void;
}

/** Convenience connected wrapper for short lists (Home preview, Playlists with custom reorder buttons) */
export const TrackRow: React.FC<TrackRowProps> = ({
  track,
  index,
  contextTracks,
  showAlbum = true,
  showGenre = false,
  onRemoveFromList,
}) => {
  const {
    currentTrack,
    audioSnap,
    playTrack,
    togglePlay,
    favoriteSet,
    toggleFavorite,
    addToQueue,
    playlists,
    addTracksToPlaylist,
    createNote,
    setQuickNoteOpen,
    settings,
  } = useYao();

  const isCurrent = currentTrack?.path === track.path;
  const isPlayingCurrent = isCurrent && audioSnap.isPlaying;
  const isFav = favoriteSet.has(track.path);

  const handlePrimaryPlay = (t: Track) => {
    if (currentTrack?.path === t.path) {
      void togglePlay();
    } else {
      void playTrack(t, contextTracks, 0);
    }
  };

  const handleNoteForTrack = (t: Track) => {
    const start = async () => {
      if (currentTrack?.path !== t.path) {
        await playTrack(t, contextTracks, 0);
      }
      createNote({
        title: `Note on ${t.title}`,
        linkCurrentTrack: true,
      });
      setQuickNoteOpen(true);
    };
    void start();
  };

  return (
    <PureTrackRow
      track={track}
      index={index}
      isCurrent={isCurrent}
      isPlayingCurrent={isPlayingCurrent}
      isFav={isFav}
      limitArtworkProcessing={settings.limitArtworkProcessing}
      showAlbum={showAlbum}
      showGenre={showGenre}
      playlists={playlists}
      onPrimaryPlay={handlePrimaryPlay}
      onToggleFavorite={toggleFavorite}
      onAddToQueue={addToQueue}
      onNoteForTrack={handleNoteForTrack}
      onAddToPlaylist={(pid, path) => addTracksToPlaylist(pid, [path])}
      onRemoveFromList={onRemoveFromList}
    />
  );
};
