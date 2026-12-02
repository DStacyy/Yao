import React, { useCallback, useEffect, useRef, useState } from "react";
import { useYao } from "../../context/YaoContext";
import { Track } from "../../types/music";
import { PureTrackRow } from "./TrackRow";

interface VirtualizedTrackListProps {
  tracks: Track[];
  showAlbum?: boolean;
  showGenre?: boolean;
}

const OVERSCAN_ROWS = 14;
const VIRTUALIZE_THRESHOLD = 36;

export const VirtualizedTrackList: React.FC<VirtualizedTrackListProps> = ({
  tracks,
  showAlbum = true,
  showGenre = false,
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

  const containerRef = useRef<HTMLDivElement | null>(null);
  const listOffsetTopRef = useRef<number>(0);
  const [range, setRange] = useState<{ start: number; end: number }>({
    start: 0,
    end: 45,
  });

  const effectiveDensity = settings.useCompactLayouts
    ? "compact"
    : settings.density;

  const rowHeight =
    effectiveDensity === "compact"
      ? 48
      : effectiveDensity === "spacious"
      ? 64
      : 56;

  // Keep fresh refs for callbacks so PureTrackRow props remain referentially stable!
  const actionRef = useRef({
    currentTrackPath: currentTrack?.path || null,
    tracks,
    playTrack,
    togglePlay,
    createNote,
    setQuickNoteOpen,
    addTracksToPlaylist,
  });
  actionRef.current = {
    currentTrackPath: currentTrack?.path || null,
    tracks,
    playTrack,
    togglePlay,
    createNote,
    setQuickNoteOpen,
    addTracksToPlaylist,
  };

  const handlePrimaryPlay = useCallback((t: Track) => {
    const act = actionRef.current;
    if (act.currentTrackPath === t.path) {
      void act.togglePlay();
    } else {
      void act.playTrack(t, act.tracks, 0);
    }
  }, []);

  const handleNoteForTrack = useCallback((t: Track) => {
    const act = actionRef.current;
    const run = async () => {
      if (act.currentTrackPath !== t.path) {
        await act.playTrack(t, act.tracks, 0);
      }
      act.createNote({
        title: `Note on ${t.title}`,
        linkCurrentTrack: true,
      });
      act.setQuickNoteOpen(true);
    };
    void run();
  }, []);

  const handleAddToPlaylist = useCallback(
    (playlistId: string, trackPath: string) => {
      actionRef.current.addTracksToPlaylist(playlistId, [trackPath]);
    },
    []
  );

  useEffect(() => {
    if (tracks.length <= VIRTUALIZE_THRESHOLD) return;
    const listEl = containerRef.current;
    if (!listEl) return;
    const scrollParent = listEl.closest(".yao-main-scroll") as HTMLElement | null;
    if (!scrollParent) return;

    let rafId = 0;

    const computeVisibleRange = () => {
      const parentRect = scrollParent.getBoundingClientRect();
      const listRect = listEl.getBoundingClientRect();
      // Exact pixels scrolled past the top of this track list
      const scrolledPastListTop = Math.max(0, parentRect.top - listRect.top);
      const viewportH = parentRect.height || 720;

      const nextStart = Math.max(
        0,
        Math.floor(scrolledPastListTop / rowHeight) - OVERSCAN_ROWS
      );
      const nextEnd = Math.min(
        tracks.length,
        Math.ceil((scrolledPastListTop + viewportH) / rowHeight) + OVERSCAN_ROWS
      );

      setRange((prev) => {
        if (prev.start === nextStart && prev.end === nextEnd) return prev;
        return { start: nextStart, end: nextEnd };
      });
    };

    const onScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        computeVisibleRange();
      });
    };

    computeVisibleRange();

    scrollParent.addEventListener("scroll", onScroll, { passive: true });
    const ro = new ResizeObserver(() => {
      computeVisibleRange();
    });
    ro.observe(scrollParent);

    return () => {
      scrollParent.removeEventListener("scroll", onScroll);
      ro.disconnect();
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [tracks.length, rowHeight]);

  // Short lists don't need windowing
  if (tracks.length <= VIRTUALIZE_THRESHOLD) {
    return (
      <div className="yao-track-list-card">
        {tracks.map((t, idx) => {
          const isCurrent = currentTrack?.path === t.path;
          return (
            <PureTrackRow
              key={t.path}
              track={t}
              index={idx}
              isCurrent={isCurrent}
              isPlayingCurrent={isCurrent && audioSnap.isPlaying}
              isFav={favoriteSet.has(t.path)}
              limitArtworkProcessing={settings.limitArtworkProcessing}
              showAlbum={showAlbum}
              showGenre={showGenre}
              rowHeight={rowHeight}
              playlists={playlists}
              onPrimaryPlay={handlePrimaryPlay}
              onToggleFavorite={toggleFavorite}
              onAddToQueue={addToQueue}
              onNoteForTrack={handleNoteForTrack}
              onAddToPlaylist={handleAddToPlaylist}
            />
          );
        })}
      </div>
    );
  }

  const clampedStart = Math.min(range.start, Math.max(0, tracks.length - 1));
  const clampedEnd = Math.min(tracks.length, Math.max(clampedStart + 1, range.end));
  const slice = tracks.slice(clampedStart, clampedEnd);
  const totalHeight = tracks.length * rowHeight + 12;
  const offsetY = clampedStart * rowHeight;

  return (
    <div
      ref={containerRef}
      className="yao-track-list-card yao-virtual-list"
      style={{ height: `${totalHeight}px` }}
    >
      <div
        className="yao-virtual-slice"
        style={{ transform: `translate3d(0, ${offsetY}px, 0)` }}
      >
        {slice.map((t, localIdx) => {
          const idx = clampedStart + localIdx;
          const isCurrent = currentTrack?.path === t.path;
          return (
            <PureTrackRow
              key={t.path}
              track={t}
              index={idx}
              isCurrent={isCurrent}
              isPlayingCurrent={isCurrent && audioSnap.isPlaying}
              isFav={favoriteSet.has(t.path)}
              limitArtworkProcessing={settings.limitArtworkProcessing}
              showAlbum={showAlbum}
              showGenre={showGenre}
              rowHeight={rowHeight}
              playlists={playlists}
              onPrimaryPlay={handlePrimaryPlay}
              onToggleFavorite={toggleFavorite}
              onAddToQueue={addToQueue}
              onNoteForTrack={handleNoteForTrack}
              onAddToPlaylist={handleAddToPlaylist}
            />
          );
        })}
      </div>
    </div>
  );
};
