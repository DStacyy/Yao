import React from "react";
import {
  Search,
  X,
  FolderPlus,
  FilePlus2,
  StickyNote,
  PanelRightClose,
  PanelRightOpen,
  RefreshCw,
} from "lucide-react";
import { useYao } from "../../context/YaoContext";

interface TopBarProps {
  searchInputRef: React.RefObject<HTMLInputElement | null>;
}

export const TopBar: React.FC<TopBarProps> = ({ searchInputRef }) => {
  const {
    activePage,
    setActivePage,
    globalSearch,
    setGlobalSearch,
    addMusicFolder,
    addMusicFiles,
    rescanLibrary,
    isScanning,
    quickNoteOpen,
    setQuickNoteOpen,
    settings,
    updateSettings,
  } = useYao();

  const handleSearchChange = (val: string) => {
    setGlobalSearch(val);
    if (
      val.trim() &&
      activePage !== "library" &&
      activePage !== "albums" &&
      activePage !== "artists" &&
      activePage !== "genres" &&
      activePage !== "notes"
    ) {
      setActivePage("library");
    }
  };

  return (
    <header className="yao-topbar">
      <div className="yao-search-wrap">
        <Search size={16} className="yao-search-icon" />
        <input
          ref={searchInputRef}
          type="text"
          value={globalSearch}
          onChange={(e) => handleSearchChange(e.target.value)}
          placeholder="Search songs, artists, albums, genres... (/)"
          className="yao-search-input"
        />
        {globalSearch && (
          <button
            type="button"
            className="yao-icon-btn-sm"
            onClick={() => setGlobalSearch("")}
            aria-label="Clear search"
          >
            <X size={14} />
          </button>
        )}
      </div>

      <div className="yao-topbar-actions">
        <button
          type="button"
          className="yao-btn yao-btn-ghost"
          onClick={() => void addMusicFolder()}
          title="Select a local music folder"
        >
          <FolderPlus size={15} />
          <span className="yao-hide-narrow">Add Folder</span>
        </button>

        <button
          type="button"
          className="yao-btn yao-btn-ghost"
          onClick={() => void addMusicFiles()}
          title="Add individual audio files"
        >
          <FilePlus2 size={15} />
          <span className="yao-hide-narrow">Add Files</span>
        </button>

        <button
          type="button"
          className={`yao-icon-btn ${isScanning ? "is-spinning" : ""}`}
          onClick={() => void rescanLibrary()}
          title="Refresh & rescan music library"
          disabled={isScanning}
        >
          <RefreshCw size={15} />
        </button>

        <button
          type="button"
          className={`yao-btn yao-btn-subtle ${
            quickNoteOpen ? "is-active-btn" : ""
          }`}
          onClick={() => setQuickNoteOpen((v) => !v)}
          title="Quick Mini Note (Ctrl+N)"
        >
          <StickyNote size={15} />
          <span className="yao-hide-narrow">Quick Note</span>
        </button>

        <button
          type="button"
          className={`yao-icon-btn ${
            settings.showNowPlayingPanel ? "is-active-icon" : ""
          }`}
          onClick={() =>
            updateSettings({
              showNowPlayingPanel: !settings.showNowPlayingPanel,
            })
          }
          title={
            settings.showNowPlayingPanel
              ? "Hide Now Playing panel"
              : "Show Now Playing panel"
          }
        >
          {settings.showNowPlayingPanel ? (
            <PanelRightClose size={17} />
          ) : (
            <PanelRightOpen size={17} />
          )}
        </button>
      </div>
    </header>
  );
};
