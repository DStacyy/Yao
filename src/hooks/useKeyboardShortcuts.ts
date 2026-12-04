import { useEffect } from "react";

interface ShortcutHandlers {
  onTogglePlay: () => void;
  onSeekRelative: (deltaSec: number) => void;
  onNextTrack: () => void;
  onPrevTrack: () => void;
  onToggleMute: () => void;
  onToggleFavoriteCurrent: () => void;
  onToggleQuickNote: () => void;
  onFocusSearch: () => void;
  onToggleLyricsExpanded: () => void;
  onEscape: () => void;
}

export function isEditableElement(target: EventTarget | null): boolean {
  if (!target || !(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  if (tag === "input" || tag === "textarea" || tag === "select") return true;
  if (target.isContentEditable) return true;
  return false;
}

export function useKeyboardShortcuts(handlers: ShortcutHandlers): void {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        handlers.onEscape();
        return;
      }

      // Ctrl+N / Cmd+N toggles Quick Mini Note from anywhere without opening a new browser window
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "n") {
        e.preventDefault();
        handlers.onToggleQuickNote();
        return;
      }

      if (isEditableElement(e.target)) return;

      if (e.code === "Space") {
        e.preventDefault();
        handlers.onTogglePlay();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key === "ArrowRight") {
        e.preventDefault();
        handlers.onNextTrack();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key === "ArrowLeft") {
        e.preventDefault();
        handlers.onPrevTrack();
        return;
      }

      if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        if (e.key === "ArrowRight") {
          e.preventDefault();
          handlers.onSeekRelative(5);
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          handlers.onSeekRelative(-5);
        } else if (e.key.toLowerCase() === "m") {
          e.preventDefault();
          handlers.onToggleMute();
        } else if (e.key.toLowerCase() === "l") {
          e.preventDefault();
          handlers.onToggleFavoriteCurrent();
        } else if (e.key.toLowerCase() === "n") {
          e.preventDefault();
          handlers.onToggleQuickNote();
        } else if (e.key.toLowerCase() === "f") {
          e.preventDefault();
          handlers.onToggleLyricsExpanded();
        } else if (e.key === "/") {
          e.preventDefault();
          handlers.onFocusSearch();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handlers]);
}
