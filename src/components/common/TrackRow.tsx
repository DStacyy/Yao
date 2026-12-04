import React from "react";
import { Heart, MoreHorizontal, Play, Pause } from "lucide-react";
import { useTrackSelection } from "../../context/TrackSelectionContext";
import { useYao } from "../../context/YaoContext";
import { Track } from "../../types/music";
import { formatDuration } from "../../utils/formatters";
import { ArtworkImage } from "./ArtworkImage";

export interface PureTrackRowProps {
  track: Track;
  index: number;
  isCurrent: boolean;
  isPlayingCurrent: boolean;
  isSelected: boolean;
  isMenuOpen: boolean;
  isFav: boolean;
  limitArtworkProcessing: boolean;
  showAlbum?: boolean;
  showGenre?: boolean;
  rowHeight?: number;
  selectedPathsForDrag?: string[];
  onRowClick: (e: React.MouseEvent, track: Track, index: number) => void;
  onRowDoubleClick: (track: Track) => void;
  onPrimaryPlay: (track: Track) => void;
  onToggleFavorite: (trackPath: string) => void;
  onOpenContextMenu: (
    x: number,
    y: number,
    track: Track,
    index: number,
    anchorKey?: string
  ) => void;
}

/**
 * Pure memoized track row implementing Spotify & File Explorer gestures:
 * - 1x click anywhere on row (except buttons): Select / Shift+Range / Ctrl+Toggle
 * - 2x click anywhere on row: Play track
 * - 1x click on track-number / play icon button: Immediately Play / Pause
 * - Right-click anywhere on row OR 1x click on 3-dot button: Open global Portal Context Menu
 */
export const PureTrackRow: React.FC<PureTrackRowProps> = React.memo(
  ({
    track,
    index,
    isCurrent,
    isPlayingCurrent,
    isSelected,
    isMenuOpen,
    isFav,
    limitArtworkProcessing,
    showAlbum = true,
    showGenre = false,
    rowHeight,
    selectedPathsForDrag,
    onRowClick,
    onRowDoubleClick,
    onPrimaryPlay,
    onToggleFavorite,
    onOpenContextMenu,
  }) => {
    const anchorKey = `dots_${track.path}_${index}`;

    const handleDragStart = (e: React.DragEvent<HTMLDivElement>) => {
      const dragPaths =
        isSelected && selectedPathsForDrag && selectedPathsForDrag.length > 1
          ? selectedPathsForDrag
          : [track.path];
      e.dataTransfer.setData(
        "application/x-yao-tracks",
        JSON.stringify(dragPaths)
      );
      e.dataTransfer.setData("application/x-yao-track", track.path);
      e.dataTransfer.setData(
        "text/plain",
        dragPaths.length > 1 ? `${dragPaths.length} songs` : track.title
      );
      e.dataTransfer.effectAllowed = "copyMove";
    };

    const handleContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      onOpenContextMenu(e.clientX, e.clientY, track, index);
    };

    const handleDotsClick = (e: React.MouseEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      const rect = e.currentTarget.getBoundingClientRect();
      onOpenContextMenu(rect.right - 220, rect.bottom + 6, track, index, anchorKey);
    };

    return (
      <div
        className={`yao-track-row ${isCurrent ? "is-active" : ""} ${
          isSelected ? "is-selected" : ""
        }`}
        style={rowHeight ? { height: `${rowHeight}px` } : undefined}
        onClick={(e) => onRowClick(e, track, index)}
        onDoubleClick={() => onRowDoubleClick(track)}
        onContextMenu={handleContextMenu}
        draggable
        onDragStart={handleDragStart}
      >
        {/* Small Track Number / Direct 1x-Click Play-Pause Button */}
        <button
          type="button"
          className="yao-track-num-btn"
          onClick={(e) => {
            e.stopPropagation();
            onPrimaryPlay(track);
          }}
          onDoubleClick={(e) => e.stopPropagation()}
          aria-label={
            isPlayingCurrent ? `Pause ${track.title}` : `Play ${track.title}`
          }
          title={isPlayingCurrent ? "Pause" : "Play"}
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
            {isPlayingCurrent ? (
              <Pause size={14} fill="currentColor" />
            ) : (
              <Play size={14} fill="currentColor" />
            )}
          </span>
        </button>

        {/* Track Artwork + Title + Artist (1x click selects row, 2x click plays) */}
        <div className="yao-track-main">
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
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite(track.path);
            }}
            onDoubleClick={(e) => e.stopPropagation()}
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
              data-yao-menu-trigger="true"
              className={`yao-icon-btn-sm ${
                isMenuOpen ? "is-active-icon" : ""
              }`}
              onClick={handleDotsClick}
              onDoubleClick={(e) => e.stopPropagation()}
              aria-label="Track actions"
              title="More options"
            >
              <MoreHorizontal size={16} />
            </button>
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
  scopeId?: string;
  playlistId?: string | null;
  showAlbum?: boolean;
  showGenre?: boolean;
  onRemoveFromList?: () => void;
}

/** Connected TrackRow wrapper used in HomePage & PlaylistsPage */
export const TrackRow: React.FC<TrackRowProps> = ({
  track,
  index,
  contextTracks,
  scopeId = "default-list",
  playlistId = null,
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
    settings,
  } = useYao();

  const {
    selectedPaths,
    selectedSet,
    activeMenuAnchorKey,
    handleRowClick,
    openTrackContextMenu,
  } = useTrackSelection();

  const isCurrent = currentTrack?.path === track.path;
  const isPlayingCurrent = isCurrent && audioSnap.isPlaying;
  const isFav = favoriteSet.has(track.path);
  const isSelected = selectedSet.has(track.path);
  const anchorKey = `dots_${track.path}_${index}`;

  const handlePrimaryPlay = (t: Track) => {
    if (currentTrack?.path === t.path) {
      void togglePlay();
    } else {
      void playTrack(t, contextTracks, 0);
    }
  };

  const handleDoubleClick = (t: Track) => {
    if (currentTrack?.path === t.path) {
      void togglePlay();
    } else {
      void playTrack(t, contextTracks, 0);
    }
  };

  return (
    <PureTrackRow
      track={track}
      index={index}
      isCurrent={isCurrent}
      isPlayingCurrent={isPlayingCurrent}
      isSelected={isSelected}
      isMenuOpen={activeMenuAnchorKey === anchorKey}
      isFav={isFav}
      limitArtworkProcessing={settings.limitArtworkProcessing}
      showAlbum={showAlbum}
      showGenre={showGenre}
      selectedPathsForDrag={selectedPaths}
      onRowClick={(e, tr, idx) =>
        handleRowClick(e, tr, idx, contextTracks, scopeId)
      }
      onRowDoubleClick={handleDoubleClick}
      onPrimaryPlay={handlePrimaryPlay}
      onToggleFavorite={toggleFavorite}
      onOpenContextMenu={(x, y, tr, idx, aKey) =>
        openTrackContextMenu({
          x,
          y,
          anchorKey: aKey ? `${scopeId}_${aKey}` : undefined,
          track: tr,
          index: idx,
          contextTracks,
          scopeId,
          playlistId,
          onRemoveSingle: onRemoveFromList,
        })
      }
    />
  );
};
