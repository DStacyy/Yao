import React, { useMemo, useRef } from "react";
import { ToastStack } from "./components/common/ToastStack";
import { Sidebar } from "./components/layout/Sidebar";
import { TopBar } from "./components/layout/TopBar";
import { QuickNoteDrawer } from "./components/notes/QuickNoteDrawer";
import { BottomPlayerBar } from "./components/player/BottomPlayerBar";
import { ExpandedLyricsOverlay } from "./components/player/ExpandedLyricsOverlay";
import { NowPlayingPanel } from "./components/player/NowPlayingPanel";
import { TrackSelectionProvider } from "./context/TrackSelectionContext";
import { YaoProvider, useYao } from "./context/YaoContext";
import { useKeyboardShortcuts } from "./hooks/useKeyboardShortcuts";
import { setWindowFullscreen } from "./services/tauriBridge";
import { AlbumsPage } from "./pages/AlbumsPage";
import { ArtistsPage } from "./pages/ArtistsPage";
import { FolderBrowserPage } from "./pages/FolderBrowserPage";
import { GenresPage } from "./pages/GenresPage";
import { HomePage } from "./pages/HomePage";
import { LibraryPage } from "./pages/LibraryPage";
import { MiniNotesPage } from "./pages/MiniNotesPage";
import { PlaylistsPage } from "./pages/PlaylistsPage";
import { SettingsPage } from "./pages/SettingsPage";

const YaoShell: React.FC = () => {
  const {
    activePage,
    togglePlay,
    seekRelative,
    nextTrack,
    prevTrack,
    toggleMute,
    currentTrack,
    toggleFavorite,
    quickNoteOpen,
    setQuickNoteOpen,
    lyricsExpanded,
    setLyricsExpanded,
  } = useYao();

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const shortcutHandlers = useMemo(
    () => ({
      onTogglePlay: () => void togglePlay(),
      onSeekRelative: (delta: number) => seekRelative(delta),
      onNextTrack: () => void nextTrack(),
      onPrevTrack: () => void prevTrack(),
      onToggleMute: () => toggleMute(),
      onToggleFavoriteCurrent: () => {
        if (currentTrack) toggleFavorite(currentTrack.path);
      },
      onToggleQuickNote: () => setQuickNoteOpen((v) => !v),
      onFocusSearch: () => searchInputRef.current?.focus(),
      onToggleLyricsExpanded: () => setLyricsExpanded((v) => !v),
      onEscape: () => {
        if (lyricsExpanded) {
          void setWindowFullscreen(false);
          setLyricsExpanded(false);
        } else if (quickNoteOpen) {
          setQuickNoteOpen(false);
        }
      },
    }),
    [
      togglePlay,
      seekRelative,
      nextTrack,
      prevTrack,
      toggleMute,
      currentTrack,
      toggleFavorite,
      quickNoteOpen,
      setQuickNoteOpen,
      lyricsExpanded,
      setLyricsExpanded,
    ]
  );

  useKeyboardShortcuts(shortcutHandlers);

  const renderPage = () => {
    switch (activePage) {
      case "home":
        return <HomePage />;
      case "library":
        return <LibraryPage />;
      case "playlists":
        return <PlaylistsPage />;
      case "albums":
        return <AlbumsPage />;
      case "artists":
        return <ArtistsPage />;
      case "genres":
        return <GenresPage />;
      case "folders":
        return <FolderBrowserPage />;
      case "notes":
        return <MiniNotesPage />;
      case "settings":
        return <SettingsPage />;
      default:
        return <HomePage />;
    }
  };

  return (
    <div className="yao-app-shell">
      <div className="yao-ambient-backdrop" aria-hidden="true" />

      <div className="yao-upper-workspace">
        <Sidebar />

        <div className="yao-center-column">
          <TopBar searchInputRef={searchInputRef} />
          <main key={activePage} className="yao-main-scroll">
            {renderPage()}
          </main>
        </div>

        <NowPlayingPanel />
      </div>

      <BottomPlayerBar />
      <ExpandedLyricsOverlay />
      <QuickNoteDrawer />
      <ToastStack />
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <YaoProvider>
      <TrackSelectionProvider>
        <YaoShell />
      </TrackSelectionProvider>
    </YaoProvider>
  );
};

export default App;
