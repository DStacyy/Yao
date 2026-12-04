import React, { useMemo } from "react";
import { ArrowLeft, Play, Shuffle } from "lucide-react";
import { ArtworkImage } from "../components/common/ArtworkImage";
import { VirtualizedTrackList } from "../components/common/VirtualizedTrackList";
import { useYao } from "../context/YaoContext";
import { formatTotalHoursMins } from "../utils/formatters";
import { groupTracksByArtist } from "../utils/librarySelectors";

export const ArtistsPage: React.FC = () => {
  const {
    tracks,
    globalSearch,
    selectedArtistKey,
    setSelectedArtistKey,
    setSelectedAlbumKey,
    setActivePage,
    playCollection,
    settings,
  } = useYao();

  const allArtists = useMemo(() => groupTracksByArtist(tracks), [tracks]);

  const filteredArtists = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return allArtists;
    return allArtists.filter((a) => a.name.toLowerCase().includes(q));
  }, [allArtists, globalSearch]);

  const activeArtist = useMemo(
    () => allArtists.find((a) => a.key === selectedArtistKey) || null,
    [allArtists, selectedArtistKey]
  );

  if (activeArtist) {
    return (
      <div className="yao-page">
        <button
          type="button"
          className="yao-back-btn"
          onClick={() => setSelectedArtistKey(null)}
        >
          <ArrowLeft size={16} /> Back to Artists
        </button>

        <div className="yao-detail-hero">
          <ArtworkImage
            artworkPath={activeArtist.artworkPath}
            title={activeArtist.name}
            className="yao-detail-hero-art is-artist-round"
            limitProcessing={settings.limitArtworkProcessing}
          />
          <div className="yao-detail-hero-meta">
            <span className="yao-kicker">ARTIST</span>
            <h1 className="yao-detail-title">{activeArtist.name}</h1>
            <div className="yao-detail-stats">
              {activeArtist.albums.length} album(s) ·{" "}
              {activeArtist.tracks.length} tracks ·{" "}
              {formatTotalHoursMins(activeArtist.totalDurationSec)}
            </div>
            <div className="yao-header-btn-group">
              <button
                type="button"
                className="yao-btn yao-btn-primary"
                onClick={() => void playCollection(activeArtist.tracks, false)}
              >
                <Play size={15} fill="currentColor" /> Play Artist
              </button>
              <button
                type="button"
                className="yao-btn yao-btn-subtle"
                onClick={() => void playCollection(activeArtist.tracks, true)}
              >
                <Shuffle size={15} /> Shuffle
              </button>
            </div>
          </div>
        </div>

        <section className="yao-section">
          <div className="yao-section-header">
            <h2>Albums by {activeArtist.name}</h2>
          </div>
          <div className="yao-media-grid">
            {activeArtist.albums.map((alb) => (
              <div
                key={alb.key}
                className="yao-media-card"
                onClick={() => {
                  setSelectedAlbumKey(alb.key);
                  setActivePage("albums");
                }}
              >
                <ArtworkImage
                  artworkPath={alb.artworkPath}
                  title={alb.name}
                  subtitle={alb.artist}
                  className="yao-media-card-art"
                  limitProcessing={settings.limitArtworkProcessing}
                />
                <div className="yao-media-card-title">{alb.name}</div>
                <div className="yao-media-card-sub">
                  {alb.tracks.length} tracks
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="yao-section">
          <div className="yao-section-header">
            <h2>All Songs</h2>
          </div>
          <VirtualizedTrackList
            tracks={activeArtist.tracks}
            scopeId={`artist_${activeArtist.key}`}
            showAlbum
          />
        </section>
      </div>
    );
  }

  return (
    <div className="yao-page">
      <div className="yao-page-header-row">
        <div>
          <h1 className="yao-page-title">Artists</h1>
          <p className="yao-page-subtitle">
            {filteredArtists.length} artists in your local collection
          </p>
        </div>
      </div>

      {filteredArtists.length === 0 ? (
        <div className="yao-empty-card">
          <h3>No artists found</h3>
          <p>Scan your music directory to browse artists.</p>
        </div>
      ) : (
        <div className="yao-media-grid">
          {filteredArtists.map((art) => (
            <div
              key={art.key}
              className="yao-media-card"
              onClick={() => setSelectedArtistKey(art.key)}
            >
              <ArtworkImage
                artworkPath={art.artworkPath}
                title={art.name}
                className="yao-media-card-art is-artist-round"
                limitProcessing={settings.limitArtworkProcessing}
              />
              <div className="yao-media-card-title">{art.name}</div>
              <div className="yao-media-card-sub">
                {art.albums.length} album(s) · {art.tracks.length} tracks
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
