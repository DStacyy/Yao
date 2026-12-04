import React, { useMemo } from "react";
import { ArrowLeft, Play, Shuffle } from "lucide-react";
import { VirtualizedTrackList } from "../components/common/VirtualizedTrackList";
import { useYao } from "../context/YaoContext";
import { formatTotalHoursMins } from "../utils/formatters";
import { groupTracksByGenre } from "../utils/librarySelectors";

export const GenresPage: React.FC = () => {
  const {
    tracks,
    globalSearch,
    selectedGenreKey,
    setSelectedGenreKey,
    playCollection,
  } = useYao();

  const allGenres = useMemo(() => groupTracksByGenre(tracks), [tracks]);

  const filteredGenres = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return allGenres;
    return allGenres.filter((g) => g.name.toLowerCase().includes(q));
  }, [allGenres, globalSearch]);

  const activeGenre = useMemo(
    () => allGenres.find((g) => g.key === selectedGenreKey) || null,
    [allGenres, selectedGenreKey]
  );

  if (activeGenre) {
    return (
      <div className="yao-page">
        <button
          type="button"
          className="yao-back-btn"
          onClick={() => setSelectedGenreKey(null)}
        >
          <ArrowLeft size={16} /> Back to Genres
        </button>

        <div
          className="yao-detail-hero yao-genre-hero"
          style={{
            background: `linear-gradient(135deg, hsla(${activeGenre.accentHue}, 48%, 22%, 0.72), hsla(${
              (activeGenre.accentHue + 45) % 360
            }, 45%, 12%, 0.85))`,
          }}
        >
          <div className="yao-detail-hero-meta">
            <span className="yao-kicker">GENRE</span>
            <h1 className="yao-detail-title">{activeGenre.name}</h1>
            <div className="yao-detail-stats">
              {activeGenre.tracks.length} tracks ·{" "}
              {formatTotalHoursMins(activeGenre.totalDurationSec)}
            </div>
            <div className="yao-header-btn-group">
              <button
                type="button"
                className="yao-btn yao-btn-primary"
                onClick={() => void playCollection(activeGenre.tracks, false)}
              >
                <Play size={15} fill="currentColor" /> Play Genre
              </button>
              <button
                type="button"
                className="yao-btn yao-btn-subtle"
                onClick={() => void playCollection(activeGenre.tracks, true)}
              >
                <Shuffle size={15} /> Shuffle
              </button>
            </div>
          </div>
        </div>

        <VirtualizedTrackList
          tracks={activeGenre.tracks}
          scopeId={`genre_${activeGenre.key}`}
          showAlbum
        />
      </div>
    );
  }

  return (
    <div className="yao-page">
      <div className="yao-page-header-row">
        <div>
          <h1 className="yao-page-title">Genres</h1>
          <p className="yao-page-subtitle">
            {filteredGenres.length} genres extracted from local metadata
          </p>
        </div>
      </div>

      {filteredGenres.length === 0 ? (
        <div className="yao-empty-card">
          <h3>No genres available</h3>
          <p>Add music files to group your library by genre metadata.</p>
        </div>
      ) : (
        <div className="yao-media-grid">
          {filteredGenres.map((gen) => (
            <div
              key={gen.key}
              className="yao-genre-card"
              style={{
                background: `linear-gradient(135deg, hsla(${gen.accentHue}, 52%, 25%, 0.85), hsla(${
                  (gen.accentHue + 40) % 360
                }, 48%, 14%, 0.92))`,
              }}
              onClick={() => setSelectedGenreKey(gen.key)}
            >
              <div className="yao-genre-card-name">{gen.name}</div>
              <div className="yao-genre-card-count">
                {gen.tracks.length} tracks ·{" "}
                {formatTotalHoursMins(gen.totalDurationSec)}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
