import React, { useState } from "react";
import {
  Home,
  Library,
  ListMusic,
  Disc3,
  Mic2,
  Tags,
  FolderTree,
  StickyNote,
  Settings as SettingsIcon,
  Heart,
  Plus,
  Sun,
  Sparkles,
  Zap,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { YaoLogo } from "../brand/YaoLogo";
import { useYao } from "../../context/YaoContext";
import { PageId } from "../../types/music";

const NAV_ITEMS: Array<{
  id: PageId;
  label: string;
  icon: React.FC<{ size?: number }>;
}> = [
  { id: "home", label: "Home", icon: Home },
  { id: "library", label: "Library", icon: Library },
  { id: "playlists", label: "Playlists", icon: ListMusic },
  { id: "albums", label: "Albums", icon: Disc3 },
  { id: "artists", label: "Artists", icon: Mic2 },
  { id: "genres", label: "Genres", icon: Tags },
  { id: "folders", label: "Folder", icon: FolderTree },
  { id: "notes", label: "Mini Notes", icon: StickyNote },
  { id: "settings", label: "Settings", icon: SettingsIcon },
];

export const Sidebar: React.FC = () => {
  const {
    activePage,
    setActivePage,
    setLibrarySubTab,
    setSelectedAlbumKey,
    setSelectedArtistKey,
    setSelectedGenreKey,
    playlists,
    createPlaylist,
    setSelectedPlaylistId,
    addTracksToPlaylist,
    favoritePaths,
    notes,
    settings,
    updateSettings,
    applyThemePreset,
    triggerLogoEasterEggClick,
  } = useYao();

  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const compact = settings.compactSidebar;

  const handleNavItemClick = (id: PageId) => {
    // Always reset sub-page detail drilldowns so clicking Albums / Artists / Genres returns to overview
    if (id === "albums") {
      setSelectedAlbumKey(null);
    } else if (id === "artists") {
      setSelectedArtistKey(null);
    } else if (id === "genres") {
      setSelectedGenreKey(null);
    } else if (id === "library" && activePage === "library") {
      setLibrarySubTab("songs");
    }
    setActivePage(id);
  };

  const handleQuickCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) {
      setCreating(false);
      return;
    }
    const pl = createPlaylist(newName.trim());
    setNewName("");
    setCreating(false);
    setSelectedPlaylistId(pl.id);
    setActivePage("playlists");
  };

  return (
    <aside
      className={`yao-sidebar ${compact ? "is-compact" : "is-expanded"}`}
      aria-label="Primary navigation"
    >
      <div className="yao-sidebar-header">
        <YaoLogo
          size={32}
          compact={compact}
          retroMode={settings.retroPixelMode}
          onClick={triggerLogoEasterEggClick}
        />
      </div>

      <nav className="yao-nav-list">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className={`yao-nav-btn ${active ? "is-active" : ""}`}
              onClick={() => handleNavItemClick(item.id)}
              title={compact ? item.label : undefined}
            >
              <span className="yao-nav-icon-slot">
                <Icon size={18} />
              </span>
              <span className="yao-nav-label">{item.label}</span>
              {item.id === "notes" && notes.length > 0 && (
                <span className="yao-nav-badge">{notes.length}</span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="yao-sidebar-playlists" aria-hidden={compact}>
        <div className="yao-sidebar-section-head">
          <span>PLAYLISTS</span>
          <button
            type="button"
            className="yao-icon-btn-sm"
            onClick={() => setCreating((v) => !v)}
            title="New Playlist"
            tabIndex={compact ? -1 : 0}
          >
            <Plus size={14} />
          </button>
        </div>

        {creating && !compact && (
          <form onSubmit={handleQuickCreate} className="yao-quick-pl-form">
            <input
              type="text"
              placeholder="Playlist name..."
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              autoFocus
              className="yao-input-sm"
            />
          </form>
        )}

        <div className="yao-sidebar-pl-scroll">
          <button
            type="button"
            className="yao-sidebar-pl-item"
            tabIndex={compact ? -1 : 0}
            onClick={() => {
              setSelectedPlaylistId("__favorites__");
              setActivePage("playlists");
            }}
          >
            <Heart size={14} className="yao-text-rose" />
            <span className="yao-truncate">Favorites</span>
            <span className="yao-muted-count">{favoritePaths.length}</span>
          </button>

          {playlists.map((pl) => (
            <button
              key={pl.id}
              type="button"
              tabIndex={compact ? -1 : 0}
              className={`yao-sidebar-pl-item ${
                dragOverId === pl.id ? "is-drop-target" : ""
              }`}
              onClick={() => {
                setSelectedPlaylistId(pl.id);
                setActivePage("playlists");
              }}
              onDragOver={(e) => {
                if (e.dataTransfer.types.includes("application/x-yao-track")) {
                  e.preventDefault();
                  setDragOverId(pl.id);
                }
              }}
              onDragLeave={() => setDragOverId(null)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOverId(null);
                const multiRaw = e.dataTransfer.getData(
                  "application/x-yao-tracks"
                );
                if (multiRaw) {
                  try {
                    const parsed = JSON.parse(multiRaw) as string[];
                    if (Array.isArray(parsed) && parsed.length > 0) {
                      addTracksToPlaylist(pl.id, parsed);
                      return;
                    }
                  } catch {
                    // fallback below
                  }
                }
                const trackPath = e.dataTransfer.getData(
                  "application/x-yao-track"
                );
                if (trackPath) {
                  addTracksToPlaylist(pl.id, [trackPath]);
                }
              }}
              title="Click to open, or drag any track here to add"
            >
              <span
                className="yao-pl-dot"
                style={{ backgroundColor: pl.accentColor }}
              />
              <span className="yao-truncate">{pl.name}</span>
              <span className="yao-muted-count">{pl.trackPaths.length}</span>
            </button>
          ))}

          <button
            type="button"
            tabIndex={compact ? -1 : 0}
            className="yao-sidebar-new-pl-btn"
            onClick={() => setCreating(true)}
          >
            <Plus size={14} />
            <span>New Playlist</span>
          </button>
        </div>
      </div>

      <div className="yao-sidebar-footer">
        <button
          type="button"
          className={`yao-icon-btn-sm ${
            settings.preset === "glass" || settings.preset === "liquid"
              ? "is-active-icon"
              : ""
          }`}
          onClick={() =>
            applyThemePreset(settings.preset === "glass" ? "liquid" : "glass")
          }
          title={
            settings.preset === "glass"
              ? "Switch to Liquid Glass (Ultra)"
              : "Glass Default / Liquid Glass"
          }
        >
          <Sparkles size={15} />
        </button>
        <button
          type="button"
          className={`yao-icon-btn-sm ${
            settings.preset === "light" ? "is-active-icon" : ""
          }`}
          onClick={() => applyThemePreset("light")}
          title="Light Mode Theme"
        >
          <Sun size={15} />
        </button>
        <button
          type="button"
          className={`yao-icon-btn-sm ${
            settings.preset === "performance" ? "is-active-icon" : ""
          }`}
          onClick={() => applyThemePreset("performance")}
          title="Performance Mode"
        >
          <Zap size={15} />
        </button>
        <button
          type="button"
          className="yao-icon-btn-sm"
          onClick={() =>
            updateSettings({ compactSidebar: !settings.compactSidebar })
          }
          title={compact ? "Expand Sidebar" : "Compact Sidebar"}
        >
          {compact ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
        </button>
      </div>
    </aside>
  );
};
