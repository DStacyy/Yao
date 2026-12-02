import React, { useMemo, useState } from "react";
import {
  Play,
  Shuffle,
  FolderPlus,
  FilePlus2,
  RefreshCw,
  ArrowUpDown,
  LayoutList,
  LayoutGrid,
  Heart,
  X,
  Folder,
} from "lucide-react";
import { ArtworkImage } from "../components/common/ArtworkImage";
import { VirtualizedTrackList } from "../components/common/VirtualizedTrackList";
import { useYao } from "../context/YaoContext";
import { SortDirection, SortField } from "../types/music";
import {
  filterAndSortTracks,
  groupTracksByAlbum,
  groupTracksByArtist,
  groupTracksByGenre,
} from "../utils/librarySelectors";

export const LibraryPage: React.FC = () => {
  const {
    tracks,
    folders,
    folderStats,
    isScanning,
    addMusicFolder,
    addMusicFiles,
    rescanLibrary,
    removeMusicFolder,
    librarySubTab,
    setLibrarySubTab,
    globalSearch,
    setGlobalSearch,
    favoriteSet,
    playTrack,
    playCollection,
    settings,
    updateSettings,
    setSelectedAlbumKey,
    setSelectedArtistKey,
    setSelectedGenreKey,
    setActivePage,
  } = useYao();

  const [sortField, setSortField] = useState<SortField>("title");
  const [sortDir, setSortDir] = useState<SortDirection>("asc");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [formatFilter, setFormatFilter] = useState<string>("ALL");
  const [showFoldersBar, setShowFoldersBar] = useState(false);

  const availableFormats = useMemo(() => {
    const s = new Set<string>();
    for (const t of tracks) s.add(t.format.toUpperCase());
    return ["ALL", ...Array.from(s).sort()];
  }, [tracks]);

  const filteredTracks = useMemo(
    () =>
      filterAndSortTracks(tracks, {
        query: globalSearch,
        sortField,
        sortDir,
        favoritesOnly,
        favoriteSet,
        formatFilter,
      }),
    [tracks, globalSearch, sortField, sortDir, favoritesOnly, favoriteSet, formatFilter]
  );

  const albums = useMemo(
    () => groupTracksByAlbum(filteredTracks),
    [filteredTracks]
  );
  const artists = useMemo(
    () => groupTracksByArtist(filteredTracks),
    [filteredTracks]
  );
  const genres = useMemo(
    () => groupTracksByGenre(filteredTracks),
    [filteredTracks]
  );

  return (
    <div className="yao-page">
      <div className="yao-page-header-row">
        <div>
          <h1 className="yao-page-title">Library</h1>
          <p className="yao-page-subtitle">
            {filteredTracks.length} of {tracks.length} tracks · {folders.length}{" "}
            watched folder(s)
          </p>
        </div>

        <div className="yao-header-btn-group">
          <button
            type="button"
            className="yao-btn yao-btn-subtle"
            onClick={() => setShowFoldersBar((v) => !v)}
          >
            <Folder size={15} /> Folders ({folders.length})
          </button>
          <button
            type="button"
            className="yao-btn yao-btn-subtle"
            onClick={() => void playCollection(filteredTracks, true)}
            disabled={filteredTracks.length === 0}
          >
            <Shuffle size={15} /> Shuffle
          </button>
          <button
            type="button"
            className="yao-btn yao-btn-primary"
            onClick={() => void playCollection(filteredTracks, false)}
            disabled={filteredTracks.length === 0}
          >
            <Play size={15} fill="currentColor" /> Play All
          </button>
        </div>
      </div>

      {/* Collapsible Folder Manager Drawer */}
      {showFoldersBar && (
        <div className="yao-folder-mgr-card">
          <div className="yao-folder-mgr-head">
            <span>Registered Local Music Directories</span>
            <div className="yao-header-btn-group">
              <button
                type="button"
                className="yao-btn yao-btn-ghost"
                onClick={() => void addMusicFolder()}
              >
                <FolderPlus size={14} /> Add Folder
              </button>
              <button
                type="button"
                className="yao-btn yao-btn-ghost"
                onClick={() => void addMusicFiles()}
              >
                <FilePlus2 size={14} /> Add Files
              </button>
              <button
                type="button"
                className="yao-btn yao-btn-ghost"
                onClick={() => void rescanLibrary()}
                disabled={isScanning}
              >
                <RefreshCw size={14} /> Rescan
              </button>
            </div>
          </div>

          {folders.length === 0 ? (
            <p className="yao-muted-note">
              No music folders registered yet. Click &ldquo;Add Folder&rdquo; to
              scan a directory.
            </p>
          ) : (
            <div className="yao-folder-chips">
              {folders.map((f) => {
                const stat = folderStats.find(
                  (s) => s.path.toLowerCase() === f.toLowerCase()
                );
                return (
                  <div key={f} className="yao-folder-chip">
                    <Folder size={14} />
                    <span className="yao-folder-chip-path">{f}</span>
                    {stat && (
                      <span className="yao-muted-count">
                        {stat.trackCount} tracks
                      </span>
                    )}
                    <button
                      type="button"
                      className="yao-icon-btn-xs"
                      onClick={() => void removeMusicFolder(f)}
                      title="Remove folder from Yao (keeps files on disk)"
                    >
                      <X size={13} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Sub-views + Filter & Sort Bar */}
      <div className="yao-toolbar-row">
        <div className="yao-pill-tabs">
          {(["songs", "albums", "artists", "genres"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              className={`yao-pill-tab ${
                librarySubTab === tab ? "is-active" : ""
              }`}
              onClick={() => setLibrarySubTab(tab)}
            >
              {tab[0].toUpperCase() + tab.slice(1)}
            </button>
          ))}
        </div>

        <div className="yao-filter-controls">
          <button
            type="button"
            className={`yao-chip-toggle ${favoritesOnly ? "is-active" : ""}`}
            onClick={() => setFavoritesOnly((v) => !v)}
          >
            <Heart size={13} fill={favoritesOnly ? "currentColor" : "none"} />{" "}
            Favorites
          </button>

          <select
            value={formatFilter}
            onChange={(e) => setFormatFilter(e.target.value)}
            className="yao-select-sm"
            aria-label="Filter by audio format"
          >
            {availableFormats.map((fmt) => (
              <option key={fmt} value={fmt}>
                {fmt === "ALL" ? "All Formats" : fmt}
              </option>
            ))}
          </select>

          <select
            value={sortField}
            onChange={(e) => setSortField(e.target.value as SortField)}
            className="yao-select-sm"
            aria-label="Sort tracks by"
          >
            <option value="title">Sort: Title</option>
            <option value="artist">Sort: Artist</option>
            <option value="album">Sort: Album</option>
            <option value="duration">Sort: Duration</option>
            <option value="recentlyAdded">Sort: Recently Added</option>
          </select>

          <button
            type="button"
            className="yao-icon-btn-sm"
            onClick={() =>
              setSortDir((d) => (d === "asc" ? "desc" : "asc"))
            }
            title={`Direction: ${sortDir.toUpperCase()}`}
          >
            <ArrowUpDown size={15} />
          </button>

          {librarySubTab === "songs" && (
            <div className="yao-view-switch">
              <button
                type="button"
                className={`yao-icon-btn-sm ${
                  settings.libraryView === "list" ? "is-active-icon" : ""
                }`}
                onClick={() => updateSettings({ libraryView: "list" })}
                title="List View"
              >
                <LayoutList size={15} />
              </button>
              <button
                type="button"
                className={`yao-icon-btn-sm ${
                  settings.libraryView === "grid" ? "is-active-icon" : ""
                }`}
                onClick={() => updateSettings({ libraryView: "grid" })}
                title="Grid View"
              >
                <LayoutGrid size={15} />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Empty States */}
      {tracks.length === 0 ? (
        <div className="yao-empty-card">
          <h3>Your library is empty</h3>
          <p>Select a music folder or add audio files to populate Yao.</p>
          <div className="yao-header-btn-group">
            <button
              type="button"
              className="yao-btn yao-btn-primary"
              onClick={() => void addMusicFolder()}
            >
              <FolderPlus size={15} /> Select Folder
            </button>
            <button
              type="button"
              className="yao-btn yao-btn-subtle"
              onClick={() => void addMusicFiles()}
            >
              <FilePlus2 size={15} /> Add Files
            </button>
          </div>
        </div>
      ) : filteredTracks.length === 0 ? (
        <div className="yao-empty-card">
          <h3>No matching tracks</h3>
          <p>Try clearing your search query or active filters.</p>
          <button
            type="button"
            className="yao-btn yao-btn-subtle"
            onClick={() => {
              setGlobalSearch("");
              setFavoritesOnly(false);
              setFormatFilter("ALL");
            }}
          >
            Reset Filters
          </button>
        </div>
      ) : librarySubTab === "songs" ? (
        settings.libraryView === "list" ? (
          <VirtualizedTrackList
            tracks={filteredTracks}
            showAlbum
            showGenre
          />
        ) : (
          <div className="yao-media-grid">
            {filteredTracks.map((t) => (
              <div
                key={t.path}
                className="yao-media-card"
                onClick={() => void playTrack(t, filteredTracks, 0)}
              >
                <ArtworkImage
                  artworkPath={t.artworkPath}
                  title={t.title}
                  subtitle={t.artist}
                  className="yao-media-card-art"
                  limitProcessing={settings.limitArtworkProcessing}
                />
                <div className="yao-media-card-title">{t.title}</div>
                <div className="yao-media-card-sub">{t.artist}</div>
              </div>
            ))}
          </div>
        )
      ) : librarySubTab === "albums" ? (
        <div className="yao-media-grid">
          {albums.map((alb) => (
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
                {alb.artist} · {alb.tracks.length} tracks
              </div>
            </div>
          ))}
        </div>
      ) : librarySubTab === "artists" ? (
        <div className="yao-media-grid">
          {artists.map((art) => (
            <div
              key={art.key}
              className="yao-media-card"
              onClick={() => {
                setSelectedArtistKey(art.key);
                setActivePage("artists");
              }}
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
      ) : (
        <div className="yao-media-grid">
          {genres.map((gen) => (
            <div
              key={gen.key}
              className="yao-genre-card"
              style={{
                background: `linear-gradient(135deg, hsla(${gen.accentHue}, 52%, 25%, 0.85), hsla(${
                  (gen.accentHue + 40) % 360
                }, 48%, 14%, 0.92))`,
              }}
              onClick={() => {
                setSelectedGenreKey(gen.key);
                setActivePage("genres");
              }}
            >
              <div className="yao-genre-card-name">{gen.name}</div>
              <div className="yao-genre-card-count">
                {gen.tracks.length} tracks
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
