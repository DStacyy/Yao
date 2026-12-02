import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Heart,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat,
  Repeat1,
  Trash2,
  ArrowUp,
  ArrowDown,
  X,
  StickyNote,
  Music2,
  Maximize2,
} from "lucide-react";
import { useYao } from "../../context/YaoContext";
import { usePlaybackClock } from "../../hooks/usePlaybackClock";
import { yaoAudioEngine } from "../../services/audioEngine";
import { loadTrackLyrics } from "../../services/tauriBridge";
import { LyricsPayload } from "../../types/music";
import { formatDuration } from "../../utils/formatters";
import { validateAndParseLyrics } from "../../utils/lyricsValidator";
import { ArtworkImage } from "../common/ArtworkImage";

export const NowPlayingPanel: React.FC = () => {
  const {
    currentTrack,
    audioSnap,
    togglePlay,
    prevTrack,
    nextTrack,
    seekTo,
    favoriteSet,
    toggleFavorite,
    queuePaths,
    queueIndex,
    trackMap,
    playQueueIndex,
    removeFromQueue,
    reorderQueue,
    clearQueue,
    nowPlayingTab,
    setNowPlayingTab,
    setLyricsExpanded,
    settings,
    updateSettings,
    toggleShuffle,
    cycleRepeatMode,
    createNote,
    setQuickNoteOpen,
    markTrackLyricsStatus,
  } = useYao();

  const clockSnap = usePlaybackClock();
  const [lyrics, setLyrics] = useState<LyricsPayload | null>(null);
  const [beatScale, setBeatScale] = useState(0);
  const activeLyricRef = useRef<HTMLButtonElement | null>(null);

  // Load local .lrc / .txt / embedded lyrics when track changes
  useEffect(() => {
    if (!currentTrack) {
      setLyrics(null);
      return;
    }
    let cancelled = false;
    loadTrackLyrics(currentTrack.path)
      .then((res) => {
        if (!cancelled) setLyrics(res);
      })
      .catch(() => {
        if (!cancelled) setLyrics(null);
      });
    return () => {
      cancelled = true;
    };
  }, [currentTrack?.path]);

  // Subtle reactive album art glow loop ONLY when playing and allowed by performance settings
  useEffect(() => {
    const reactiveAllowed =
      audioSnap.isPlaying &&
      !settings.disableAnimatedArtwork &&
      !settings.reduceBackgroundEffects &&
      settings.animationLevel !== "none";

    if (!reactiveAllowed) {
      setBeatScale(0);
      return;
    }

    const interval = window.setInterval(() => {
      const energy = yaoAudioEngine.readBassEnergy();
      setBeatScale(energy);
    }, 85);

    return () => window.clearInterval(interval);
  }, [
    audioSnap.isPlaying,
    settings.disableAnimatedArtwork,
    settings.reduceBackgroundEffects,
    settings.animationLevel,
  ]);

  const validatedLyrics = useMemo(
    () => validateAndParseLyrics(lyrics),
    [lyrics]
  );

  // Sync track's hasLocalLyrics badge so weird/invalid lyrics never leave a false LRC badge
  useEffect(() => {
    if (!currentTrack || !lyrics) return;
    if (lyrics.trackPath === currentTrack.path) {
      markTrackLyricsStatus(currentTrack.path, validatedLyrics.isValid);
    }
  }, [currentTrack, lyrics, validatedLyrics.isValid, markTrackLyricsStatus]);

  const syncedLines = validatedLyrics.syncedLines;

  const activeLyricIdx = useMemo(() => {
    if (syncedLines.length === 0) return -1;
    const t = clockSnap.currentTime || 0;
    let idx = -1;
    for (let i = 0; i < syncedLines.length; i++) {
      if (t >= syncedLines[i].timeSec) idx = i;
      else break;
    }
    return idx;
  }, [syncedLines, clockSnap.currentTime]);

  useEffect(() => {
    if (nowPlayingTab === "lyrics" && activeLyricRef.current) {
      activeLyricRef.current.scrollIntoView({
        behavior: settings.animationLevel === "none" ? "auto" : "smooth",
        block: "center",
      });
    }
  }, [activeLyricIdx, nowPlayingTab, settings.animationLevel]);

  if (!settings.showNowPlayingPanel) return null;

  const isFav = currentTrack ? favoriteSet.has(currentTrack.path) : false;
  const duration =
    clockSnap.duration > 0
      ? clockSnap.duration
      : currentTrack?.durationSec || 0;
  const current = Math.min(clockSnap.currentTime || 0, duration || 0);

  const artSizeClass =
    settings.artworkSize === "compact"
      ? "is-compact-art"
      : settings.artworkSize === "spacious"
      ? "is-spacious-art"
      : "";

  return (
    <aside className="yao-now-playing-panel" aria-label="Now Playing">
      <div className="yao-np-header">
        <div className="yao-np-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={nowPlayingTab === "playing"}
            className={`yao-np-tab ${
              nowPlayingTab === "playing" ? "is-active" : ""
            }`}
            onClick={() => setNowPlayingTab("playing")}
          >
            Now Playing
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={nowPlayingTab === "queue"}
            className={`yao-np-tab ${
              nowPlayingTab === "queue" ? "is-active" : ""
            }`}
            onClick={() => setNowPlayingTab("queue")}
          >
            Queue ({queuePaths.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={nowPlayingTab === "lyrics"}
            className={`yao-np-tab ${
              nowPlayingTab === "lyrics" ? "is-active" : ""
            }`}
            onClick={() => setNowPlayingTab("lyrics")}
          >
            Lyrics
          </button>
        </div>
        <button
          type="button"
          className="yao-icon-btn-sm"
          onClick={() => updateSettings({ showNowPlayingPanel: false })}
          title="Close panel"
        >
          <X size={15} />
        </button>
      </div>

      {nowPlayingTab === "playing" && (
        <div className="yao-np-body">
          {currentTrack ? (
            <>
              <div
                className={`yao-np-art-stage ${artSizeClass}`}
                style={
                  beatScale > 0
                    ? {
                        boxShadow: `0 16px ${28 + Math.round(beatScale * 26)}px rgba(var(--yao-accent-rgb), ${
                          0.16 + beatScale * 0.28
                        })`,
                        transform: `scale(${(1 + beatScale * 0.022).toFixed(3)})`,
                      }
                    : undefined
                }
              >
                <ArtworkImage
                  artworkPath={currentTrack.artworkPath}
                  title={currentTrack.title}
                  subtitle={currentTrack.artist}
                  className="yao-np-artwork"
                  limitProcessing={settings.limitArtworkProcessing}
                />
              </div>

              <div className="yao-np-title-row">
                <div className="yao-np-titles">
                  <h3 className="yao-np-song">{currentTrack.title}</h3>
                  <p className="yao-np-artist">{currentTrack.artist}</p>
                  <p className="yao-np-album">
                    {currentTrack.album} · {currentTrack.format}
                  </p>
                </div>
                <button
                  type="button"
                  className={`yao-fav-btn ${isFav ? "is-fav" : ""}`}
                  onClick={() => toggleFavorite(currentTrack.path)}
                  title="Toggle Favorite"
                >
                  <Heart size={18} fill={isFav ? "currentColor" : "none"} />
                </button>
              </div>

              <div className="yao-np-progress">
                <input
                  type="range"
                  min={0}
                  max={duration > 0 ? duration : 100}
                  step={0.2}
                  value={current}
                  onChange={(e) => seekTo(parseFloat(e.target.value))}
                  className="yao-np-slider"
                  aria-label="Track progress"
                />
                <div className="yao-np-times">
                  <span>{formatDuration(current)}</span>
                  <span>{formatDuration(duration)}</span>
                </div>
              </div>

              <div className="yao-np-controls">
                <button
                  type="button"
                  className={`yao-ctrl-btn ${
                    settings.shuffle ? "is-active" : ""
                  }`}
                  onClick={toggleShuffle}
                  title="Shuffle"
                >
                  <Shuffle size={15} />
                </button>
                <button
                  type="button"
                  className="yao-ctrl-btn"
                  onClick={() => void prevTrack()}
                  title="Previous"
                >
                  <SkipBack size={18} />
                </button>
                <button
                  type="button"
                  className="yao-play-fab"
                  onClick={() => void togglePlay()}
                  title="Play / Pause"
                >
                  {audioSnap.isPlaying ? (
                    <Pause size={19} fill="currentColor" />
                  ) : (
                    <Play
                      size={19}
                      fill="currentColor"
                      className="yao-play-nudge"
                    />
                  )}
                </button>
                <button
                  type="button"
                  className="yao-ctrl-btn"
                  onClick={() => void nextTrack()}
                  title="Next"
                >
                  <SkipForward size={18} />
                </button>
                <button
                  type="button"
                  className={`yao-ctrl-btn ${
                    settings.repeatMode !== "off" ? "is-active" : ""
                  }`}
                  onClick={cycleRepeatMode}
                  title="Repeat mode"
                >
                  {settings.repeatMode === "one" ? (
                    <Repeat1 size={15} />
                  ) : (
                    <Repeat size={15} />
                  )}
                </button>
              </div>

              <div className="yao-np-lyrics-card">
                <div className="yao-np-card-head">
                  <span>Lyrics</span>
                  <button
                    type="button"
                    className="yao-link-btn"
                    onClick={() => setLyricsExpanded(true)}
                    title="Open Apple Music-style Expanded Lyrics (F)"
                  >
                    <Maximize2 size={12} /> Full Screen
                  </button>
                </div>
                {validatedLyrics.isValid ? (
                  <p className="yao-np-lyrics-preview">
                    {syncedLines.length > 0
                      ? syncedLines
                          .slice(
                            Math.max(0, activeLyricIdx - 1),
                            Math.max(4, activeLyricIdx + 4)
                          )
                          .map((l) => l.text)
                          .join("\n")
                      : validatedLyrics.cleanedText.slice(0, 220)}
                  </p>
                ) : (
                  <p className="yao-np-lyrics-empty">
                    Lagu ini tidak memiliki lirik.
                  </p>
                )}
              </div>
            </>
          ) : (
            <div className="yao-np-empty">
              <Music2 size={32} />
              <h4>Nothing Playing Yet</h4>
              <p>Choose any track from your local library to begin listening.</p>
            </div>
          )}
        </div>
      )}

      {nowPlayingTab === "queue" && (
        <div className="yao-np-body">
          <div className="yao-np-queue-head">
            <span>{queuePaths.length} tracks in queue</span>
            {queuePaths.length > 0 && (
              <button
                type="button"
                className="yao-link-btn yao-text-danger"
                onClick={clearQueue}
              >
                <Trash2 size={13} /> Clear
              </button>
            )}
          </div>

          {queuePaths.length === 0 ? (
            <div className="yao-np-empty">
              <p>Queue is empty. Add songs or start a playlist.</p>
            </div>
          ) : (
            <div className="yao-np-queue-list">
              {queuePaths.map((p, idx) => {
                const t = trackMap.get(p);
                if (!t) return null;
                const active = idx === queueIndex;
                return (
                  <div
                    key={`${p}_${idx}`}
                    className={`yao-queue-item ${active ? "is-active" : ""}`}
                  >
                    <div
                      className="yao-queue-item-main"
                      onClick={() => void playQueueIndex(idx)}
                    >
                      <ArtworkImage
                        artworkPath={t.artworkPath}
                        title={t.title}
                        subtitle={t.artist}
                        className="yao-queue-thumb"
                        limitProcessing={settings.limitArtworkProcessing}
                      />
                      <div className="yao-queue-texts">
                        <div className="yao-truncate yao-queue-title">
                          {t.title}
                        </div>
                        <div className="yao-truncate yao-queue-artist">
                          {t.artist}
                        </div>
                      </div>
                    </div>

                    <div className="yao-queue-actions">
                      <button
                        type="button"
                        className="yao-icon-btn-xs"
                        disabled={idx === 0}
                        onClick={() => reorderQueue(idx, idx - 1)}
                        title="Move up"
                      >
                        <ArrowUp size={12} />
                      </button>
                      <button
                        type="button"
                        className="yao-icon-btn-xs"
                        disabled={idx === queuePaths.length - 1}
                        onClick={() => reorderQueue(idx, idx + 1)}
                        title="Move down"
                      >
                        <ArrowDown size={12} />
                      </button>
                      <button
                        type="button"
                        className="yao-icon-btn-xs"
                        onClick={() => removeFromQueue(idx)}
                        title="Remove from queue"
                      >
                        <X size={13} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {nowPlayingTab === "lyrics" && (
        <div className="yao-np-body">
          {!currentTrack ? (
            <div className="yao-np-empty">
              <p>Pilih lagu terlebih dahulu untuk melihat lirik.</p>
            </div>
          ) : validatedLyrics.isValid && lyrics ? (
            <div className="yao-lyrics-scroll">
              <div className="yao-np-queue-head">
                <span className="yao-lyrics-source-tag">
                  {validatedLyrics.isSynced
                    ? `Synced Lyrics (${lyrics.source.toUpperCase()})`
                    : `Plain Lyrics (${lyrics.source.toUpperCase()})`}
                </span>
                <button
                  type="button"
                  className="yao-link-btn"
                  onClick={() => setLyricsExpanded(true)}
                  title="Expand Lyrics View (F)"
                >
                  <Maximize2 size={12} /> Expand
                </button>
              </div>
              {syncedLines.length > 0 ? (
                syncedLines.map((line, i) => (
                  <button
                    key={`${line.timeSec}_${i}`}
                    ref={i === activeLyricIdx ? activeLyricRef : null}
                    type="button"
                    className={`yao-lyric-line ${
                      i === activeLyricIdx ? "is-current" : ""
                    }`}
                    onClick={() => seekTo(line.timeSec)}
                  >
                    {line.text}
                  </button>
                ))
              ) : (
                <pre className="yao-lyrics-plain">
                  {validatedLyrics.cleanedText}
                </pre>
              )}
            </div>
          ) : (
            <div className="yao-np-empty">
              <Music2 size={28} />
              <h4>Lagu ini tidak memiliki lirik</h4>
              <p>
                Tidak ditemukan lirik yang valid pada lagu ini (teks kosong,
                metadata aneh, atau format tidak sesuai diabaikan otomatis).
              </p>
              <button
                type="button"
                className="yao-btn yao-btn-subtle"
                onClick={() => {
                  createNote({
                    title: `Catatan — ${currentTrack.title}`,
                    linkCurrentTrack: true,
                  });
                  setQuickNoteOpen(true);
                }}
              >
                <StickyNote size={14} /> Buat Mini Note Lagu Ini
              </button>
            </div>
          )}
        </div>
      )}
    </aside>
  );
};
