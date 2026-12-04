import React, { useRef } from "react";
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat,
  Repeat1,
  Volume2,
  VolumeX,
  Heart,
  ListMusic,
  AudioWaveform,
  Maximize2,
  AlertCircle,
} from "lucide-react";
import { useYao } from "../../context/YaoContext";
import { usePlaybackClock } from "../../hooks/usePlaybackClock";
import { formatDuration } from "../../utils/formatters";
import { ArtworkImage } from "../common/ArtworkImage";
import { SpectrumVisualizer } from "./SpectrumVisualizer";

export const BottomPlayerBar: React.FC = () => {
  const {
    currentTrack,
    audioSnap,
    togglePlay,
    prevTrack,
    nextTrack,
    seekTo,
    favoriteSet,
    toggleFavorite,
    settings,
    updateSettings,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeatMode,
    queuePaths,
    nowPlayingTab,
    setNowPlayingTab,
    lyricsExpanded,
    setLyricsExpanded,
    setSelectedArtistKey,
    setActivePage,
  } = useYao();

  // Remember previous panel state before opening Queue so clicking Queue again cancels cleanly
  const queueReturnRef = useRef<{
    wasPanelOpen: boolean;
    prevTab: "playing" | "queue" | "lyrics";
  }>({
    wasPanelOpen: true,
    prevTab: "playing",
  });

  const clockSnap = usePlaybackClock();
  const isFav = currentTrack ? favoriteSet.has(currentTrack.path) : false;
  const duration =
    clockSnap.duration > 0
      ? clockSnap.duration
      : currentTrack?.durationSec || 0;
  const current = Math.min(clockSnap.currentTime || 0, duration || 0);
  const progressPct = duration > 0 ? (current / duration) * 100 : 0;

  const visualizerActive =
    settings.showVisualizer &&
    !settings.disableVisualizer &&
    settings.visualizerStyle !== "off";

  const isQueueActive =
    settings.showNowPlayingPanel && nowPlayingTab === "queue";

  const handleToggleQueue = () => {
    if (isQueueActive) {
      if (!queueReturnRef.current.wasPanelOpen) {
        updateSettings({ showNowPlayingPanel: false });
      } else {
        const restoreTab =
          queueReturnRef.current.prevTab === "queue"
            ? "playing"
            : queueReturnRef.current.prevTab;
        setNowPlayingTab(restoreTab);
      }
      return;
    }

    queueReturnRef.current = {
      wasPanelOpen: settings.showNowPlayingPanel,
      prevTab: nowPlayingTab === "queue" ? "playing" : nowPlayingTab,
    };
    setNowPlayingTab("queue");
    if (!settings.showNowPlayingPanel) {
      updateSettings({ showNowPlayingPanel: true });
    }
  };

  return (
    <footer className="yao-player-bar" aria-label="Playback controls">
      {/* Left: Clean Artwork + Track Title & Artist */}
      <div className="yao-player-left">
        {currentTrack ? (
          <>
            <div
              className="yao-player-art-click"
              onClick={() =>
                updateSettings({
                  showNowPlayingPanel: !settings.showNowPlayingPanel,
                })
              }
              title="Toggle Now Playing Panel"
            >
              <ArtworkImage
                artworkPath={currentTrack.artworkPath}
                title={currentTrack.title}
                subtitle={currentTrack.artist}
                className="yao-player-art"
                limitProcessing={settings.limitArtworkProcessing}
              />
            </div>

            <div className="yao-player-meta">
              <div className="yao-player-title" title={currentTrack.title}>
                {currentTrack.title}
              </div>
              <button
                type="button"
                className="yao-player-artist-link"
                onClick={() => {
                  setSelectedArtistKey(currentTrack.artist.toLowerCase());
                  setActivePage("artists");
                }}
              >
                {currentTrack.artist}
              </button>
              {audioSnap.error && (
                <div className="yao-player-err" title={audioSnap.error}>
                  <AlertCircle size={12} /> {audioSnap.error}
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="yao-player-idle">
            <div className="yao-player-idle-dot" />
            <div>
              <div className="yao-player-title">Ready to listen</div>
              <div className="yao-player-artist-muted">
                Select a song or add a local music folder
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Center: Transport (including Favorite Heart) + Progress */}
      <div className="yao-player-center">
        <div className="yao-transport-row">
          <button
            type="button"
            className={`yao-ctrl-btn yao-transport-fav ${
              isFav ? "is-fav" : ""
            }`}
            disabled={!currentTrack}
            onClick={() => {
              if (currentTrack) toggleFavorite(currentTrack.path);
            }}
            title={
              isFav ? "Remove from Favorites (L)" : "Save to Favorites (L)"
            }
          >
            <Heart size={15} fill={isFav ? "currentColor" : "none"} />
          </button>

          <button
            type="button"
            className={`yao-ctrl-btn ${settings.shuffle ? "is-active" : ""}`}
            onClick={toggleShuffle}
            title="Shuffle"
          >
            <Shuffle size={15} />
          </button>

          <button
            type="button"
            className="yao-ctrl-btn"
            onClick={() => void prevTrack()}
            title="Previous (Ctrl+Left)"
          >
            <SkipBack size={18} />
          </button>

          <button
            type="button"
            className="yao-play-fab"
            onClick={() => void togglePlay()}
            title={audioSnap.isPlaying ? "Pause (Space)" : "Play (Space)"}
          >
            {audioSnap.isPlaying ? (
              <Pause size={20} fill="currentColor" />
            ) : (
              <Play size={20} fill="currentColor" className="yao-play-nudge" />
            )}
          </button>

          <button
            type="button"
            className="yao-ctrl-btn"
            onClick={() => void nextTrack()}
            title="Next (Ctrl+Right)"
          >
            <SkipForward size={18} />
          </button>

          <button
            type="button"
            className={`yao-ctrl-btn ${
              settings.repeatMode !== "off" ? "is-active" : ""
            }`}
            onClick={cycleRepeatMode}
            title={`Repeat: ${settings.repeatMode}`}
          >
            {settings.repeatMode === "one" ? (
              <Repeat1 size={16} />
            ) : (
              <Repeat size={16} />
            )}
          </button>
        </div>

        <div className="yao-seek-row">
          <span className="yao-time-label">{formatDuration(current)}</span>
          <div className="yao-range-wrap">
            <div
              className="yao-range-fill"
              style={{ width: `${Math.min(100, Math.max(0, progressPct))}%` }}
            />
            {currentTrack && duration > 0 && (
              <span
                className="yao-range-thumb"
                style={{
                  left: `${Math.min(100, Math.max(0, progressPct))}%`,
                }}
              />
            )}
            <input
              type="range"
              min={0}
              max={duration > 0 ? duration : 100}
              step={0.2}
              value={current}
              disabled={!currentTrack || duration <= 0}
              onChange={(e) => seekTo(parseFloat(e.target.value))}
              className="yao-range-input"
              aria-label="Seek position"
            />
          </div>
          <span className="yao-time-label">{formatDuration(duration)}</span>
        </div>
      </div>

      {/* Right: Spectrum Visualizer + Volume + Lyrics Stage + Toggleable Queue */}
      <div className="yao-player-right">
        <SpectrumVisualizer
          isPlaying={audioSnap.isPlaying}
          enabled={visualizerActive}
          styleMode={settings.visualizerStyle}
          accentColor={settings.accentColor}
          retroPixel={settings.retroPixelMode}
          width={142}
          height={28}
        />

        <button
          type="button"
          className={`yao-icon-btn-sm ${
            visualizerActive ? "is-active-icon" : ""
          }`}
          onClick={() =>
            updateSettings({
              showVisualizer: !settings.showVisualizer,
              disableVisualizer: settings.showVisualizer
                ? settings.disableVisualizer
                : false,
            })
          }
          title="Toggle Audio Spectrum Visualizer"
        >
          <AudioWaveform size={16} />
        </button>

        <div className="yao-volume-group">
          <button
            type="button"
            className="yao-icon-btn-sm"
            onClick={toggleMute}
            title={settings.muted ? "Unmute (M)" : "Mute (M)"}
          >
            {settings.muted || settings.volume === 0 ? (
              <VolumeX size={16} />
            ) : (
              <Volume2 size={16} />
            )}
          </button>
          <div className="yao-vol-slider-wrap">
            <div
              className="yao-range-fill"
              style={{
                width: `${(settings.muted ? 0 : settings.volume) * 100}%`,
              }}
            />
            <span
              className="yao-range-thumb"
              style={{
                left: `${(settings.muted ? 0 : settings.volume) * 100}%`,
              }}
            />
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={settings.muted ? 0 : settings.volume}
              onChange={(e) => setVolume(parseFloat(e.target.value))}
              className="yao-range-input"
              aria-label="Volume"
            />
          </div>
        </div>

        <button
          type="button"
          className={`yao-icon-btn-sm ${
            lyricsExpanded ? "is-active-icon" : ""
          }`}
          onClick={() => setLyricsExpanded((v) => !v)}
          title="Expand Apple Music-Style Lyrics View (F)"
        >
          <Maximize2 size={15} />
        </button>

        <button
          type="button"
          className={`yao-queue-pill-btn ${isQueueActive ? "is-active" : ""}`}
          onClick={handleToggleQueue}
          title={isQueueActive ? "Close Queue" : "Open Playback Queue"}
        >
          <ListMusic size={15} />
          <span>{queuePaths.length}</span>
        </button>
      </div>
    </footer>
  );
};
