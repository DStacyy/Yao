import React, { useEffect, useMemo } from "react";
import {
  Play,
  Pause,
  FolderPlus,
  FilePlus2,
  Sparkles,
  Flame,
  Heart,
  Clock,
  StickyNote,
  Plus,
  Shuffle,
  Music,
} from "lucide-react";
import { NOTE_COLORS } from "../constants/themes";
import { useTrackSelection } from "../context/TrackSelectionContext";
import { useYao } from "../context/YaoContext";
import { usePlaybackClock } from "../hooks/usePlaybackClock";
import {
  formatDuration,
  getGreetingByHour,
} from "../utils/formatters";
import { buildSuggestedLocalMixes } from "../utils/librarySelectors";
import { ArtworkImage } from "../components/common/ArtworkImage";
import { TrackRow } from "../components/common/TrackRow";

export const HomePage: React.FC = () => {
  const {
    tracks,
    trackMap,
    currentTrack,
    audioSnap,
    togglePlay,
    playCollection,
    addMusicFolder,
    addMusicFiles,
    recentlyPlayed,
    playCounts,
    favoritePaths,
    favoriteSet,
    lastSession,
    resumeLastSession,
    notes,
    createNote,
    openNoteLinkedTrack,
    setActivePage,
    setSelectedPlaylistId,
    settings,
  } = useYao();

  const greeting = useMemo(() => getGreetingByHour(), []);

  const recentlyAddedTracks = useMemo(
    () => [...tracks].sort((a, b) => b.addedAtMs - a.addedAtMs).slice(0, 20),
    [tracks]
  );

  const mostPlayedTracks = useMemo(
    () =>
      [...tracks]
        .filter((t) => (playCounts[t.path] || 0) > 0)
        .sort((a, b) => (playCounts[b.path] || 0) - (playCounts[a.path] || 0))
        .slice(0, 20),
    [tracks, playCounts]
  );

  const favoriteTracks = useMemo(
    () =>
      favoritePaths
        .map((p) => trackMap.get(p))
        .filter((t): t is NonNullable<typeof t> => Boolean(t)),
    [favoritePaths, trackMap]
  );

  const recentTracks = useMemo(() => {
    const resolved = recentlyPlayed
      .map((entry) => trackMap.get(entry.trackPath))
      .filter((t): t is NonNullable<typeof t> => Boolean(t));
    if (resolved.length > 0) return resolved.slice(0, 8);
    return recentlyAddedTracks.slice(0, 8);
  }, [recentlyPlayed, trackMap, recentlyAddedTracks]);

  const suggestedMixes = useMemo(
    () => buildSuggestedLocalMixes(tracks, playCounts, favoriteSet),
    [tracks, playCounts, favoriteSet]
  );

  const continueTrack = useMemo(() => {
    if (currentTrack) return currentTrack;
    if (lastSession?.trackPath) {
      return trackMap.get(lastSession.trackPath) || null;
    }
    return tracks[0] || null;
  }, [currentTrack, lastSession, trackMap, tracks]);

  const { registerTrackList } = useTrackSelection();
  const clockSnap = usePlaybackClock();

  useEffect(() => {
    registerTrackList("home-recent", recentTracks);
  }, [registerTrackList, recentTracks]);

  const continuePos = currentTrack
    ? clockSnap.currentTime
    : lastSession?.trackPath === continueTrack?.path
    ? lastSession?.positionSec || 0
    : 0;

  const continueDur = currentTrack
    ? clockSnap.duration || currentTrack.durationSec
    : continueTrack?.durationSec || 0;

  const continuePct =
    continueDur > 0 ? Math.min(100, (continuePos / continueDur) * 100) : 0;

  if (tracks.length === 0) {
    return (
      <div className="yao-page">
        <div className="yao-hero-empty">
          <div className="yao-hero-emblem">Y</div>
          <h1>Welcome to Yao</h1>
          <p>
            A private, database-less local music player. Point Yao to a folder
            on your computer or pick individual audio files — zero accounts,
            zero cloud sync, zero modifications to your files.
          </p>
          <div className="yao-hero-actions">
            <button
              type="button"
              className="yao-btn yao-btn-primary yao-btn-lg"
              onClick={() => void addMusicFolder()}
            >
              <FolderPlus size={18} /> Select Music Folder
            </button>
            <button
              type="button"
              className="yao-btn yao-btn-subtle yao-btn-lg"
              onClick={() => void addMusicFiles()}
            >
              <FilePlus2 size={18} /> Add Audio Files
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="yao-page">
      <div className="yao-home-top-head">
        <div>
          <h1 className="yao-page-title">{greeting}</h1>
          <p className="yao-page-subtitle">
            {tracks.length} local tracks ready · Offline & private
          </p>
        </div>
        <button
          type="button"
          className="yao-btn yao-btn-subtle"
          onClick={() => void playCollection(tracks, true)}
        >
          <Shuffle size={15} /> Shuffle All
        </button>
      </div>

      {/* Top Bento Row: Continue Listening + 3 Quick Collection Cards */}
      <section className="yao-bento-grid">
        {continueTrack && (
          <div className="yao-continue-card">
            <div className="yao-card-kicker">Continue Listening</div>
            <div className="yao-continue-main">
              <ArtworkImage
                artworkPath={continueTrack.artworkPath}
                title={continueTrack.title}
                subtitle={continueTrack.artist}
                className="yao-continue-art"
                limitProcessing={settings.limitArtworkProcessing}
              />
              <div className="yao-continue-info">
                <div className="yao-continue-title">{continueTrack.title}</div>
                <div className="yao-continue-artist">{continueTrack.artist}</div>
                <div className="yao-continue-album">{continueTrack.album}</div>
              </div>
            </div>

            <div className="yao-continue-footer">
              <div className="yao-continue-bar-wrap">
                <div className="yao-mini-progress-track">
                  <div
                    className="yao-mini-progress-fill"
                    style={{ width: `${continuePct}%` }}
                  />
                </div>
                <div className="yao-continue-times">
                  <span>{formatDuration(continuePos)}</span>
                  <span>{formatDuration(continueDur)}</span>
                </div>
              </div>

              <button
                type="button"
                className="yao-play-fab"
                onClick={() => {
                  if (currentTrack?.path === continueTrack.path) {
                    void togglePlay();
                  } else if (lastSession?.trackPath === continueTrack.path) {
                    void resumeLastSession();
                  } else {
                    void playCollection([continueTrack, ...tracks], false);
                  }
                }}
                title="Resume playback"
              >
                {currentTrack?.path === continueTrack.path &&
                audioSnap.isPlaying ? (
                  <Pause size={18} fill="currentColor" />
                ) : (
                  <Play size={18} fill="currentColor" className="yao-play-nudge" />
                )}
              </button>
            </div>
          </div>
        )}

        <button
          type="button"
          className="yao-stat-card yao-stat-blue"
          onClick={() =>
            recentlyAddedTracks.length > 0
              ? void playCollection(recentlyAddedTracks, false)
              : setActivePage("library")
          }
        >
          <div className="yao-stat-icon-orb">
            <Clock size={22} />
          </div>
          <div className="yao-stat-bottom">
            <div className="yao-stat-title">Recently Added</div>
            <div className="yao-stat-sub">
              {recentlyAddedTracks.length} tracks
            </div>
          </div>
        </button>

        <button
          type="button"
          className="yao-stat-card yao-stat-amber"
          onClick={() =>
            mostPlayedTracks.length > 0
              ? void playCollection(mostPlayedTracks, false)
              : void playCollection(tracks, false)
          }
        >
          <div className="yao-stat-icon-orb">
            <Flame size={22} />
          </div>
          <div className="yao-stat-bottom">
            <div className="yao-stat-title">Most Played</div>
            <div className="yao-stat-sub">{mostPlayedTracks.length} tracks</div>
          </div>
        </button>

        <button
          type="button"
          className="yao-stat-card yao-stat-rose"
          onClick={() => {
            setSelectedPlaylistId("__favorites__");
            setActivePage("playlists");
          }}
        >
          <div className="yao-stat-icon-orb">
            <Heart size={22} />
          </div>
          <div className="yao-stat-bottom">
            <div className="yao-stat-title">Favorites</div>
            <div className="yao-stat-sub">{favoriteTracks.length} tracks</div>
          </div>
        </button>
      </section>

      {/* Suggested Local Playlists */}
      {suggestedMixes.length > 0 && (
        <section className="yao-section">
          <div className="yao-section-header">
            <h2>
              <Sparkles size={17} /> Suggested Local Mixes
            </h2>
          </div>
          <div className="yao-mix-grid">
            {suggestedMixes.map((mix) => (
              <div
                key={mix.id}
                className="yao-mix-card"
                onClick={() => void playCollection(mix.tracks, false)}
              >
                <div className="yao-mix-top">
                  <ArtworkImage
                    artworkPath={mix.tracks[0]?.artworkPath}
                    title={mix.title}
                    subtitle={mix.subtitle}
                    className="yao-mix-art"
                    limitProcessing={settings.limitArtworkProcessing}
                  />
                  <span
                    className="yao-mix-badge"
                    style={{ color: mix.accent }}
                  >
                    {mix.badge}
                  </span>
                </div>
                <div className="yao-mix-title">{mix.title}</div>
                <div className="yao-mix-sub">{mix.subtitle}</div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Split Bottom: Recently Played + Mini Notes Preview */}
      <div className="yao-home-lower-grid">
        <section className="yao-section">
          <div className="yao-section-header">
            <h2>Recently Played</h2>
            <button
              type="button"
              className="yao-link-btn"
              onClick={() => setActivePage("library")}
            >
              View all
            </button>
          </div>

          <div className="yao-track-list-card">
            {recentTracks.map((t, i) => (
              <TrackRow
                key={t.path}
                track={t}
                index={i}
                contextTracks={recentTracks}
                scopeId="home-recent"
                showAlbum={false}
                showGenre
              />
            ))}
          </div>
        </section>

        <section className="yao-section">
          <div className="yao-section-header">
            <h2>
              <StickyNote size={16} /> Mini Notes
            </h2>
            <button
              type="button"
              className="yao-link-btn"
              onClick={() => setActivePage("notes")}
            >
              Open board
            </button>
          </div>

          <div className="yao-home-notes-box">
            {notes.length === 0 ? (
              <div className="yao-home-notes-empty">
                <p>
                  Jot song thoughts, timestamps, or mix ideas while listening.
                </p>
                <button
                  type="button"
                  className="yao-btn yao-btn-subtle"
                  onClick={() => {
                    createNote({ linkCurrentTrack: Boolean(currentTrack) });
                    setActivePage("notes");
                  }}
                >
                  <Plus size={14} /> New Mini Note
                </button>
              </div>
            ) : (
              notes.slice(0, 2).map((n) => (
                <div
                  key={n.id}
                  className="yao-home-note-preview"
                  style={{
                    background: NOTE_COLORS[n.color].bg,
                    borderColor: NOTE_COLORS[n.color].border,
                  }}
                  onClick={() => setActivePage("notes")}
                >
                  <div className="yao-home-note-title">
                    {n.title || "Untitled Note"}
                  </div>
                  <div className="yao-home-note-body">
                    {n.content || "Empty note..."}
                  </div>
                  {n.linkedTrackTitle && (
                    <button
                      type="button"
                      className="yao-linked-song-chip"
                      onClick={(e) => {
                        e.stopPropagation();
                        void openNoteLinkedTrack(n);
                      }}
                    >
                      <Music size={11} />
                      <span className="yao-truncate">{n.linkedTrackTitle}</span>
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
