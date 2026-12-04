import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Heart,
  Maximize,
  Minimize,
  Minimize2,
  Music2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
} from "lucide-react";
import { useYao } from "../../context/YaoContext";
import { usePlaybackClock } from "../../hooks/usePlaybackClock";
import {
  loadTrackLyrics,
  setWindowFullscreen,
  toAssetUrl,
  toggleWindowFullscreen,
} from "../../services/tauriBridge";
import { LyricsPayload } from "../../types/music";
import { deterministicStringHue, formatDuration } from "../../utils/formatters";
import { validateAndParseLyrics } from "../../utils/lyricsValidator";
import { ArtworkImage } from "../common/ArtworkImage";

/**
 * Apple Music-inspired Full-Screen / Immersive Lyrics Stage.
 * Left: Crisp large album artwork, elapsed / remaining (-mm:ss) seek bar, centered track info, & subtle transport.
 * Right: Large expressive lyrics stream with soft vertical edge fade and smooth active-line focus.
 */
export const ExpandedLyricsOverlay: React.FC = () => {
  const {
    lyricsExpanded,
    setLyricsExpanded,
    currentTrack,
    audioSnap,
    togglePlay,
    prevTrack,
    nextTrack,
    seekTo,
    favoriteSet,
    toggleFavorite,
    settings,
    toggleShuffle,
    cycleRepeatMode,
    markTrackLyricsStatus,
  } = useYao();

  const clockSnap = usePlaybackClock();
  const [rendered, setRendered] = useState(lyricsExpanded);
  const [closing, setClosing] = useState(false);
  const [lyrics, setLyrics] = useState<LyricsPayload | null>(null);
  const [osFullscreen, setOsFullscreen] = useState(false);
  const [artLoadFailed, setArtLoadFailed] = useState(false);

  useEffect(() => {
    if (lyricsExpanded) {
      setRendered(true);
      setClosing(false);
    } else if (rendered) {
      setClosing(true);
      const t = window.setTimeout(() => {
        setRendered(false);
        setClosing(false);
      }, settings.animationLevel === "none" ? 0 : 220);
      return () => window.clearTimeout(t);
    }
  }, [lyricsExpanded, rendered, settings.animationLevel]);

  const lyricsScrollRef = useRef<HTMLDivElement | null>(null);
  const activeLineRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    setArtLoadFailed(false);
  }, [currentTrack?.artworkPath]);

  useEffect(() => {
    if (!lyricsExpanded || !currentTrack) {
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
  }, [lyricsExpanded, currentTrack?.path]);

  const validated = useMemo(() => validateAndParseLyrics(lyrics), [lyrics]);

  useEffect(() => {
    if (!currentTrack || !lyrics) return;
    if (lyrics.trackPath === currentTrack.path) {
      markTrackLyricsStatus(currentTrack.path, validated.isValid);
    }
  }, [currentTrack, lyrics, validated.isValid, markTrackLyricsStatus]);

  const syncedLines = validated.syncedLines;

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

  // Smoothly position active line right at the vertical center aligned with the album cover
  useEffect(() => {
    if (!lyricsExpanded || activeLyricIdx < 0) return;
    const container = lyricsScrollRef.current;
    const lineEl = activeLineRef.current;
    if (!container || !lineEl) return;

    const targetScrollTop = Math.max(
      0,
      lineEl.offsetTop - container.clientHeight * 0.5 + lineEl.clientHeight / 2
    );

    if (settings.animationLevel === "none") {
      container.scrollTop = targetScrollTop;
      return;
    }

    const startTop = container.scrollTop;
    const distance = targetScrollTop - startTop;
    if (Math.abs(distance) < 2) return;

    const durationMs = 420;
    const startTime = performance.now();
    let rafId = 0;

    const step = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      // Quintic ease-out for silky Apple Music lyric glide
      const eased = 1 - Math.pow(1 - t, 4);
      container.scrollTop = startTop + distance * eased;
      if (t < 1) {
        rafId = window.requestAnimationFrame(step);
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [activeLyricIdx, lyricsExpanded, settings.animationLevel]);

  const handleClose = async () => {
    if (osFullscreen) {
      await setWindowFullscreen(false);
      setOsFullscreen(false);
    }
    setLyricsExpanded(false);
  };

  const handleToggleOsFullscreen = async () => {
    try {
      const next = await toggleWindowFullscreen();
      setOsFullscreen(next);
    } catch {
      // Ignore if window permission unavailable
    }
  };

  if (!rendered) return null;

  const duration =
    clockSnap.duration > 0
      ? clockSnap.duration
      : currentTrack?.durationSec || 0;
  const current = Math.min(clockSnap.currentTime || 0, duration || 0);
  const remaining = Math.max(0, duration - current);
  const progressPct = duration > 0 ? (current / duration) * 100 : 0;
  const isFav = currentTrack ? favoriteSet.has(currentTrack.path) : false;

  const allowRichBackdrop =
    !settings.disableBackdropBlur && !settings.reduceBackgroundEffects;

  const artSrc =
    currentTrack?.artworkPath && !artLoadFailed
      ? toAssetUrl(currentTrack.artworkPath)
      : "";

  const fallbackHue = deterministicStringHue(
    currentTrack ? `${currentTrack.title}-${currentTrack.artist}` : "Yao"
  );

  return (
    <div
      className={`yao-am-overlay ${
        allowRichBackdrop ? "has-rich-backdrop" : "is-perf-backdrop"
      } ${closing ? "is-closing" : "is-open"}`}
      role="dialog"
      aria-modal="true"
      aria-label="Expanded Lyrics Stage"
    >
      {/* Atmospheric Apple Music Album-Art Backdrop */}
      <div
        className="yao-am-backdrop"
        style={
          !artSrc
            ? {
                background: allowRichBackdrop
                  ? `radial-gradient(circle at 26% 35%, hsla(${fallbackHue}, 58%, 28%, 0.85), transparent 62%),
                     radial-gradient(circle at 78% 68%, hsla(${
                       (fallbackHue + 46) % 360
                     }, 52%, 22%, 0.78), transparent 65%),
                     #070b14`
                  : "#090d16",
              }
            : undefined
        }
        aria-hidden="true"
      >
        {artSrc && allowRichBackdrop && (
          <>
            <img
              src={artSrc}
              alt=""
              className="yao-am-bg-img yao-am-bg-primary"
              onError={() => setArtLoadFailed(true)}
            />
            <img
              src={artSrc}
              alt=""
              className="yao-am-bg-img yao-am-bg-secondary"
              onError={() => setArtLoadFailed(true)}
            />
          </>
        )}
        <div className="yao-am-backdrop-scrim" />
      </div>

      {/* Top-Right Stage Actions */}
      <div className="yao-am-top-bar">
        <button
          type="button"
          className="yao-am-top-btn"
          onClick={() => void handleToggleOsFullscreen()}
          title={
            osFullscreen ? "Exit OS Fullscreen" : "Enter Fullscreen Window"
          }
        >
          {osFullscreen ? <Minimize size={16} /> : <Maximize size={16} />}
          <span>{osFullscreen ? "Windowed" : "Full Screen"}</span>
        </button>

        <button
          type="button"
          className="yao-am-top-btn"
          onClick={() => void handleClose()}
          title="Close Expanded Lyrics (Esc)"
        >
          <Minimize2 size={16} />
          <span>Close</span>
        </button>
      </div>

      {/* Main Two-Column Apple Music Stage */}
      <div className="yao-am-stage">
        {/* Left Column: Cover Art + Progress + Metadata + Controls */}
        <div className="yao-am-left-col">
          {currentTrack ? (
            <div className="yao-am-player-stack">
              <div
                className={`yao-am-cover-wrap ${
                  audioSnap.isPlaying ? "is-playing" : "is-paused"
                }`}
              >
                <ArtworkImage
                  artworkPath={currentTrack.artworkPath}
                  title={currentTrack.title}
                  subtitle={currentTrack.artist}
                  className="yao-am-cover"
                  limitProcessing={settings.limitArtworkProcessing}
                />
              </div>

              <div className="yao-am-scrubber-block">
                <div className="yao-am-time-row">
                  <span>{formatDuration(current)}</span>
                  <span>-{formatDuration(remaining)}</span>
                </div>

                <div className="yao-am-bar-track">
                  <div
                    className="yao-am-bar-fill"
                    style={{
                      width: `${Math.min(100, Math.max(0, progressPct))}%`,
                    }}
                  />
                  <input
                    type="range"
                    min={0}
                    max={duration > 0 ? duration : 100}
                    step={0.1}
                    value={current}
                    disabled={duration <= 0}
                    onChange={(e) => seekTo(parseFloat(e.target.value))}
                    className="yao-range-input"
                    aria-label="Seek song position"
                  />
                </div>
              </div>

              <div className="yao-am-meta-center">
                <h2 className="yao-am-song-title">{currentTrack.title}</h2>
                <p className="yao-am-song-sub">
                  {currentTrack.artist}
                  {currentTrack.album && currentTrack.album !== "Unknown Album"
                    ? ` — ${currentTrack.album}`
                    : ""}
                </p>
              </div>

              <div className="yao-am-transport">
                <button
                  type="button"
                  className={`yao-am-ctrl ${
                    settings.shuffle ? "is-active" : ""
                  }`}
                  onClick={toggleShuffle}
                  title="Shuffle"
                >
                  <Shuffle size={16} />
                </button>

                <button
                  type="button"
                  className="yao-am-ctrl"
                  onClick={() => void prevTrack()}
                  title="Previous"
                >
                  <SkipBack size={21} fill="currentColor" />
                </button>

                <button
                  type="button"
                  className="yao-am-play-btn"
                  onClick={() => void togglePlay()}
                  title={audioSnap.isPlaying ? "Pause" : "Play"}
                >
                  {audioSnap.isPlaying ? (
                    <Pause size={24} fill="currentColor" />
                  ) : (
                    <Play
                      size={24}
                      fill="currentColor"
                      className="yao-play-nudge"
                    />
                  )}
                </button>

                <button
                  type="button"
                  className="yao-am-ctrl"
                  onClick={() => void nextTrack()}
                  title="Next"
                >
                  <SkipForward size={21} fill="currentColor" />
                </button>

                <button
                  type="button"
                  className={`yao-am-ctrl ${
                    settings.repeatMode !== "off" ? "is-active" : ""
                  }`}
                  onClick={cycleRepeatMode}
                  title={`Repeat: ${settings.repeatMode}`}
                >
                  {settings.repeatMode === "one" ? (
                    <Repeat1 size={17} />
                  ) : (
                    <Repeat size={17} />
                  )}
                </button>

                <button
                  type="button"
                  className={`yao-am-ctrl ${isFav ? "is-fav" : ""}`}
                  onClick={() => toggleFavorite(currentTrack.path)}
                  title="Favorite"
                >
                  <Heart size={17} fill={isFav ? "currentColor" : "none"} />
                </button>
              </div>
            </div>
          ) : (
            <div className="yao-am-empty-box">
              <Music2 size={36} />
              <h3>Belum ada lagu yang diputar</h3>
            </div>
          )}
        </div>

        {/* Right Column: Large Expressive Lyrics Stream */}
        <div className="yao-am-right-col">
          {!currentTrack ? (
            <div className="yao-am-no-lyrics">
              <p>Putar lagu untuk menampilkan panggung lirik.</p>
            </div>
          ) : validated.isValid ? (
            <div ref={lyricsScrollRef} className="yao-am-lyrics-viewport">
              <div className="yao-am-lyrics-pad">
                {syncedLines.length > 0 ? (
                  syncedLines.map((line, i) => {
                    const isCurrent = i === activeLyricIdx;
                    const isPast = activeLyricIdx > i;
                    return (
                      <button
                        key={`${line.timeSec}_${i}`}
                        ref={isCurrent ? activeLineRef : null}
                        type="button"
                        className={`yao-am-lyric-line ${
                          isCurrent
                            ? "is-current"
                            : isPast
                            ? "is-past"
                            : "is-upcoming"
                        }`}
                        onClick={() => seekTo(line.timeSec)}
                      >
                        {line.text}
                      </button>
                    );
                  })
                ) : (
                  <div className="yao-am-plain-lyrics">
                    {validated.cleanedText.split("\n").map((line, idx) =>
                      line.trim() ? (
                        <p key={idx} className="yao-am-plain-line">
                          {line}
                        </p>
                      ) : (
                        <div key={idx} className="yao-am-plain-spacer" />
                      )
                    )}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="yao-am-no-lyrics">
              <h3>Lagu ini tidak memiliki lirik</h3>
              <p>
                Tidak ditemukan lirik yang valid untuk ditampilkan pada lagu ini.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
