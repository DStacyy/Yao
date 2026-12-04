import React, { useCallback, useEffect, useRef, useState } from "react";
import { useTrackSelection } from "../../context/TrackSelectionContext";
import { useYao } from "../../context/YaoContext";
import { Track } from "../../types/music";
import { PureTrackRow } from "./TrackRow";

interface VirtualizedTrackListProps {
  tracks: Track[];
  scopeId?: string;
  playlistId?: string | null;
  showAlbum?: boolean;
  showGenre?: boolean;
}

const OVERSCAN_ROWS = 14;
const VIRTUALIZE_THRESHOLD = 36;

export const VirtualizedTrackList: React.FC<VirtualizedTrackListProps> = ({
  tracks,
  scopeId = "library-tracks",
  playlistId = null,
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
    settings,
  } = useYao();

  const {
    selectedPaths,
    selectedSet,
    activeMenuAnchorKey,
    registerTrackList,
    handleRowClick,
    openTrackContextMenu,
  } = useTrackSelection();

  // Register this track list so Ctrl+A works immediately on opening the page
  useEffect(() => {
    registerTrackList(scopeId, tracks, playlistId);
  }, [registerTrackList, scopeId, tracks, playlistId]);

  const containerRef = useRef<HTMLDivElement | null>(null);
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

  // Keep fresh refs for callbacks so PureTrackRow props remain referentially stable
  const actionRef = useRef({
    currentTrackPath: currentTrack?.path || null,
    tracks,
    scopeId,
    playlistId,
    playTrack,
    togglePlay,
    handleRowClick,
    openTrackContextMenu,
  });
  actionRef.current = {
    currentTrackPath: currentTrack?.path || null,
    tracks,
    scopeId,
    playlistId,
    playTrack,
    togglePlay,
    handleRowClick,
    openTrackContextMenu,
  };

  const handlePrimaryPlay = useCallback((t: Track) => {
    const act = actionRef.current;
    if (act.currentTrackPath === t.path) {
      void act.togglePlay();
    } else {
      void act.playTrack(t, act.tracks, 0);
    }
  }, []);

  const handleRowDoubleClick = useCallback((t: Track) => {
    const act = actionRef.current;
    if (act.currentTrackPath === t.path) {
      void act.togglePlay();
    } else {
      void act.playTrack(t, act.tracks, 0);
    }
  }, []);

  const onRowClickStable = useCallback(
    (e: React.MouseEvent, t: Track, idx: number) => {
      const act = actionRef.current;
      act.handleRowClick(e, t, idx, act.tracks, act.scopeId);
    },
    []
  );

  const onOpenMenuStable = useCallback(
    (x: number, y: number, t: Track, idx: number, anchorKey?: string) => {
      const act = actionRef.current;
      act.openTrackContextMenu({
        x,
        y,
        anchorKey: anchorKey ? `${act.scopeId}_${anchorKey}` : undefined,
        track: t,
        index: idx,
        contextTracks: act.tracks,
        scopeId: act.scopeId,
        playlistId: act.playlistId,
      });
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

  if (tracks.length <= VIRTUALIZE_THRESHOLD) {
    return (
      <div className="yao-track-list-card">
        {tracks.map((t, idx) => {
          const isCurrent = currentTrack?.path === t.path;
          const rowAnchorKey = `${scopeId}_dots_${t.path}_${idx}`;
          return (
            <PureTrackRow
              key={t.path}
              track={t}
              index={idx}
              isCurrent={isCurrent}
              isPlayingCurrent={isCurrent && audioSnap.isPlaying}
              isSelected={selectedSet.has(t.path)}
              isMenuOpen={activeMenuAnchorKey === rowAnchorKey}
              isFav={favoriteSet.has(t.path)}
              limitArtworkProcessing={settings.limitArtworkProcessing}
              showAlbum={showAlbum}
              showGenre={showGenre}
              rowHeight={rowHeight}
              selectedPathsForDrag={selectedPaths}
              onRowClick={onRowClickStable}
              onRowDoubleClick={handleRowDoubleClick}
              onPrimaryPlay={handlePrimaryPlay}
              onToggleFavorite={toggleFavorite}
              onOpenContextMenu={onOpenMenuStable}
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
          const rowAnchorKey = `${scopeId}_dots_${t.path}_${idx}`;
          return (
            <PureTrackRow
              key={t.path}
              track={t}
              index={idx}
              isCurrent={isCurrent}
              isPlayingCurrent={isCurrent && audioSnap.isPlaying}
              isSelected={selectedSet.has(t.path)}
              isMenuOpen={activeMenuAnchorKey === rowAnchorKey}
              isFav={favoriteSet.has(t.path)}
              limitArtworkProcessing={settings.limitArtworkProcessing}
              showAlbum={showAlbum}
              showGenre={showGenre}
              rowHeight={rowHeight}
              selectedPathsForDrag={selectedPaths}
              onRowClick={onRowClickStable}
              onRowDoubleClick={handleRowDoubleClick}
              onPrimaryPlay={handlePrimaryPlay}
              onToggleFavorite={toggleFavorite}
              onOpenContextMenu={onOpenMenuStable}
            />
          );
        })}
      </div>
    </div>
  );
};
