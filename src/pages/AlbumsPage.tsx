import React, { useMemo } from "react";
import { ArrowLeft, Play, Shuffle, ListPlus } from "lucide-react";
import { ArtworkImage } from "../components/common/ArtworkImage";
import { VirtualizedTrackList } from "../components/common/VirtualizedTrackList";
import { useYao } from "../context/YaoContext";
import { formatTotalHoursMins } from "../utils/formatters";
import { groupTracksByAlbum } from "../utils/librarySelectors";

export const AlbumsPage: React.FC = () => {
  const {
    tracks,
    globalSearch,
    selectedAlbumKey,
    setSelectedAlbumKey,
    playCollection,
    addToQueue,
    settings,
  } = useYao();

  const allAlbums = useMemo(() => groupTracksByAlbum(tracks), [tracks]);

  const filteredAlbums = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return allAlbums;
    return allAlbums.filter(
      (a) =>
        a.name.toLowerCase().includes(q) || a.artist.toLowerCase().includes(q)
    );
  }, [allAlbums, globalSearch]);

  const activeAlbum = useMemo(
    () => allAlbums.find((a) => a.key === selectedAlbumKey) || null,
    [allAlbums, selectedAlbumKey]
  );

  if (activeAlbum) {
    return (
      <div className="yao-page">
        <button
          type="button"
          className="yao-back-btn"
          onClick={() => setSelectedAlbumKey(null)}
        >
          <ArrowLeft size={16} /> Back to Albums
        </button>

        <div className="yao-detail-hero">
          <ArtworkImage
            artworkPath={activeAlbum.artworkPath}
            title={activeAlbum.name}
            subtitle={activeAlbum.artist}
            className="yao-detail-hero-art"
            limitProcessing={settings.limitArtworkProcessing}
          />
          <div className="yao-detail-hero-meta">
            <span className="yao-kicker">ALBUM</span>
            <h1 className="yao-detail-title">{activeAlbum.name}</h1>
            <p className="yao-detail-desc">{activeAlbum.artist}</p>
            <div className="yao-detail-stats">
              {activeAlbum.year ? `${activeAlbum.year} · ` : ""}
              {activeAlbum.tracks.length} tracks ·{" "}
              {formatTotalHoursMins(activeAlbum.totalDurationSec)}
            </div>

            <div className="yao-header-btn-group">
              <button
                type="button"
                className="yao-btn yao-btn-primary"
                onClick={() => void playCollection(activeAlbum.tracks, false)}
              >
                <Play size={15} fill="currentColor" /> Play Album
              </button>
              <button
                type="button"
                className="yao-btn yao-btn-subtle"
                onClick={() => void playCollection(activeAlbum.tracks, true)}
              >
                <Shuffle size={15} /> Shuffle
              </button>
              <button
                type="button"
                className="yao-btn yao-btn-subtle"
                onClick={() =>
                  activeAlbum.tracks.forEach((t) => addToQueue(t, false))
                }
              >
                <ListPlus size={15} /> Queue Album
              </button>
            </div>
          </div>
        </div>

        <VirtualizedTrackList
          tracks={activeAlbum.tracks}
          scopeId={`album_${activeAlbum.key}`}
          showAlbum={false}
          showGenre
        />
      </div>
    );
  }

  return (
    <div className="yao-page">
      <div className="yao-page-header-row">
        <div>
          <h1 className="yao-page-title">Albums</h1>
          <p className="yao-page-subtitle">
            {filteredAlbums.length} local albums
          </p>
        </div>
      </div>

      {filteredAlbums.length === 0 ? (
        <div className="yao-empty-card">
          <h3>No albums found</h3>
          <p>Add local music folders in Library to browse albums.</p>
        </div>
      ) : (
        <div className="yao-media-grid">
          {filteredAlbums.map((alb) => (
            <div
              key={alb.key}
              className="yao-media-card"
              onClick={() => setSelectedAlbumKey(alb.key)}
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
                {alb.artist} · {alb.tracks.length} tracks
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
