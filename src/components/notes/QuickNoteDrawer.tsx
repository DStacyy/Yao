import React, { useEffect, useState } from "react";
import {
  X,
  Plus,
  Pin,
  Link2,
  Link2Off,
  ExternalLink,
  Music,
} from "lucide-react";
import { NOTE_COLORS } from "../../constants/themes";
import { useYao } from "../../context/YaoContext";
import { yaoAudioEngine } from "../../services/audioEngine";
import { NoteColorId } from "../../types/music";
import { formatDuration } from "../../utils/formatters";

export const QuickNoteDrawer: React.FC = () => {
  const {
    quickNoteOpen,
    setQuickNoteOpen,
    notes,
    notesSaveState,
    createNote,
    updateNote,
    togglePinNote,
    currentTrack,
    openNoteLinkedTrack,
    setActivePage,
    settings,
  } = useYao();

  const [rendered, setRendered] = useState(quickNoteOpen);
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    if (quickNoteOpen) {
      setRendered(true);
      setClosing(false);
    } else if (rendered) {
      setClosing(true);
      const t = window.setTimeout(() => {
        setRendered(false);
        setClosing(false);
      }, settings.animationLevel === "none" ? 0 : 160);
      return () => window.clearTimeout(t);
    }
  }, [quickNoteOpen, rendered, settings.animationLevel]);

  if (!rendered) return null;

  const activeNote = notes[0] || null;

  const handleLinkCurrent = () => {
    if (!activeNote) return;
    if (activeNote.linkedTrackPath) {
      updateNote(activeNote.id, {
        linkedTrackPath: null,
        linkedTrackTitle: null,
        linkedTrackArtist: null,
        linkedTimestampSec: null,
      });
    } else if (currentTrack) {
      updateNote(activeNote.id, {
        linkedTrackPath: currentTrack.path,
        linkedTrackTitle: currentTrack.title,
        linkedTrackArtist: currentTrack.artist,
        linkedTimestampSec: Math.floor(
          yaoAudioEngine.getSnapshot().currentTime || 0
        ),
      });
    }
  };

  return (
    <div
      className={`yao-quick-note-drawer ${closing ? "is-closing" : ""}`}
      role="dialog"
      aria-label="Quick Mini Note"
    >
      <div className="yao-qn-header">
        <div className="yao-qn-head-left">
          <span className="yao-qn-title">Quick Mini Note</span>
          <span className="yao-autosave-pill">
            {notesSaveState === "saving" ? "Saving..." : "Saved locally"}
          </span>
        </div>

        <div className="yao-qn-actions">
          <button
            type="button"
            className="yao-icon-btn-sm"
            onClick={() =>
              createNote({
                linkCurrentTrack: Boolean(currentTrack),
              })
            }
            title="New sticky note"
          >
            <Plus size={15} />
          </button>
          <button
            type="button"
            className="yao-icon-btn-sm"
            onClick={() => {
              setQuickNoteOpen(false);
              setActivePage("notes");
            }}
            title="Open full Mini Notes page"
          >
            <ExternalLink size={14} />
          </button>
          <button
            type="button"
            className="yao-icon-btn-sm"
            onClick={() => setQuickNoteOpen(false)}
            title="Close"
          >
            <X size={15} />
          </button>
        </div>
      </div>

      {!activeNote ? (
        <div className="yao-qn-empty">
          <p>Capture song ideas, timestamps, or listening thoughts instantly.</p>
          <button
            type="button"
            className="yao-btn yao-btn-primary"
            onClick={() =>
              createNote({ linkCurrentTrack: Boolean(currentTrack) })
            }
          >
            <Plus size={15} /> Start First Note
          </button>
        </div>
      ) : (
        <div
          className="yao-qn-editor"
          style={{
            background: NOTE_COLORS[activeNote.color].bg,
            borderColor: NOTE_COLORS[activeNote.color].border,
          }}
        >
          <div className="yao-qn-toolbar">
            <div className="yao-color-dots">
              {(Object.keys(NOTE_COLORS) as NoteColorId[]).map((cid) => (
                <button
                  key={cid}
                  type="button"
                  className={`yao-note-dot ${
                    activeNote.color === cid ? "is-selected" : ""
                  }`}
                  style={{ backgroundColor: NOTE_COLORS[cid].dot }}
                  onClick={() => updateNote(activeNote.id, { color: cid })}
                  aria-label={NOTE_COLORS[cid].label}
                />
              ))}
            </div>

            <div className="yao-qn-tool-btns">
              <button
                type="button"
                className={`yao-icon-btn-xs ${
                  activeNote.pinned ? "is-active-icon" : ""
                }`}
                onClick={() => togglePinNote(activeNote.id)}
                title="Pin note"
              >
                <Pin size={13} />
              </button>
              <button
                type="button"
                className={`yao-icon-btn-xs ${
                  activeNote.linkedTrackPath ? "is-active-icon" : ""
                }`}
                onClick={handleLinkCurrent}
                disabled={!currentTrack && !activeNote.linkedTrackPath}
                title={
                  activeNote.linkedTrackPath
                    ? "Unlink song"
                    : "Link to currently playing song"
                }
              >
                {activeNote.linkedTrackPath ? (
                  <Link2Off size={13} />
                ) : (
                  <Link2 size={13} />
                )}
              </button>
            </div>
          </div>

          <input
            type="text"
            value={activeNote.title}
            onChange={(e) =>
              updateNote(activeNote.id, { title: e.target.value })
            }
            placeholder="Note title..."
            className="yao-qn-title-input"
          />

          <textarea
            value={activeNote.content}
            onChange={(e) =>
              updateNote(activeNote.id, { content: e.target.value })
            }
            placeholder="Write lyric ideas, mix timestamps, or personal thoughts..."
            rows={4}
            className="yao-qn-textarea"
          />

          {activeNote.linkedTrackTitle && (
            <button
              type="button"
              className="yao-linked-song-chip"
              onClick={() => void openNoteLinkedTrack(activeNote)}
            >
              <Music size={12} />
              <span className="yao-truncate">
                {activeNote.linkedTrackTitle} — {activeNote.linkedTrackArtist}
              </span>
              {activeNote.linkedTimestampSec !== null && (
                <span>@{formatDuration(activeNote.linkedTimestampSec)}</span>
              )}
            </button>
          )}
        </div>
      )}
    </div>
  );
};
