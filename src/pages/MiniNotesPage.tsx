import React, { useMemo, useState } from "react";
import {
  Plus,
  Pin,
  Trash2,
  Link2,
  Link2Off,
  Music,
  Search,
  CheckCircle2,
  Clock,
} from "lucide-react";
import { NOTE_COLORS } from "../constants/themes";
import { useYao } from "../context/YaoContext";
import { yaoAudioEngine } from "../services/audioEngine";
import { NoteColorId } from "../types/music";
import { formatDuration, formatNoteTimestamp } from "../utils/formatters";

type NoteFilterMode = "all" | "pinned" | "linked" | "currentSong" | "today";

export const MiniNotesPage: React.FC = () => {
  const {
    notes,
    notesSaveState,
    createNote,
    updateNote,
    deleteNote,
    togglePinNote,
    currentTrack,
    openNoteLinkedTrack,
    globalSearch,
  } = useYao();

  const [localQuery, setLocalQuery] = useState("");
  const [filterMode, setFilterMode] = useState<NoteFilterMode>("all");

  const effectiveQuery = (localQuery || globalSearch).trim().toLowerCase();

  const visibleNotes = useMemo(() => {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const todayMs = startOfToday.getTime();

    const filtered = notes.filter((n) => {
      if (filterMode === "pinned" && !n.pinned) return false;
      if (filterMode === "linked" && !n.linkedTrackPath) return false;
      if (
        filterMode === "currentSong" &&
        (!currentTrack || n.linkedTrackPath !== currentTrack.path)
      ) {
        return false;
      }
      if (filterMode === "today" && n.updatedAt < todayMs) return false;

      if (!effectiveQuery) return true;
      return (
        n.title.toLowerCase().includes(effectiveQuery) ||
        n.content.toLowerCase().includes(effectiveQuery) ||
        (n.linkedTrackTitle || "").toLowerCase().includes(effectiveQuery) ||
        (n.linkedTrackArtist || "").toLowerCase().includes(effectiveQuery)
      );
    });

    filtered.sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.updatedAt - a.updatedAt;
    });
    return filtered;
  }, [notes, filterMode, currentTrack, effectiveQuery]);

  return (
    <div className="yao-page">
      <div className="yao-page-header-row">
        <div>
          <h1 className="yao-page-title">Mini Notes</h1>
          <p className="yao-page-subtitle yao-flex-inline">
            <CheckCircle2 size={14} />{" "}
            {notesSaveState === "saving"
              ? "Autosaving to local notes.json..."
              : `Autosaved locally · ${notes.length} note(s)`}
          </p>
        </div>

        <div className="yao-header-btn-group">
          {currentTrack && (
            <button
              type="button"
              className="yao-btn yao-btn-subtle"
              onClick={() =>
                createNote({
                  title: `Idea — ${currentTrack.title}`,
                  color: "violet",
                  linkCurrentTrack: true,
                })
              }
            >
              <Link2 size={15} /> Note on Current Song
            </button>
          )}
          <button
            type="button"
            className="yao-btn yao-btn-primary"
            onClick={() => createNote({ color: "amber", linkCurrentTrack: false })}
          >
            <Plus size={15} /> New Note
          </button>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="yao-toolbar-row">
        <div className="yao-pill-tabs">
          {(
            [
              ["all", "All Notes"],
              ["pinned", "Pinned"],
              ["linked", "Song-Linked"],
              ["currentSong", "Current Track"],
              ["today", "Modified Today"],
            ] as Array<[NoteFilterMode, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`yao-pill-tab ${filterMode === id ? "is-active" : ""}`}
              onClick={() => setFilterMode(id)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="yao-notes-search">
          <Search size={14} />
          <input
            type="text"
            value={localQuery}
            onChange={(e) => setLocalQuery(e.target.value)}
            placeholder="Search notes or linked songs..."
            className="yao-search-input"
          />
        </div>
      </div>

      {visibleNotes.length === 0 ? (
        <div className="yao-empty-card">
          <h3>No Mini Notes Yet</h3>
          <p>
            Capture song ideas, mix notes, lyrics fragments, or timestamps
            without interrupting music playback.
          </p>
          <button
            type="button"
            className="yao-btn yao-btn-primary"
            onClick={() =>
              createNote({ linkCurrentTrack: Boolean(currentTrack) })
            }
          >
            <Plus size={15} /> Create Sticky Note
          </button>
        </div>
      ) : (
        <div className="yao-notes-grid">
          {visibleNotes.map((note) => {
            const palette = NOTE_COLORS[note.color];
            return (
              <article
                key={note.id}
                className={`yao-note-card ${note.pinned ? "is-pinned" : ""}`}
                style={{
                  background: palette.bg,
                  borderColor: palette.border,
                }}
              >
                <div className="yao-note-card-top">
                  <div className="yao-color-dots">
                    {(Object.keys(NOTE_COLORS) as NoteColorId[]).map((cid) => (
                      <button
                        key={cid}
                        type="button"
                        className={`yao-note-dot ${
                          note.color === cid ? "is-selected" : ""
                        }`}
                        style={{ backgroundColor: NOTE_COLORS[cid].dot }}
                        onClick={() => updateNote(note.id, { color: cid })}
                        aria-label={NOTE_COLORS[cid].label}
                      />
                    ))}
                  </div>

                  <div className="yao-note-card-actions">
                    <button
                      type="button"
                      className={`yao-icon-btn-xs ${
                        note.pinned ? "is-active-icon" : ""
                      }`}
                      onClick={() => togglePinNote(note.id)}
                      title={note.pinned ? "Unpin note" : "Pin note to top"}
                    >
                      <Pin size={13} />
                    </button>

                    <button
                      type="button"
                      className={`yao-icon-btn-xs ${
                        note.linkedTrackPath ? "is-active-icon" : ""
                      }`}
                      disabled={!currentTrack && !note.linkedTrackPath}
                      onClick={() => {
                        if (note.linkedTrackPath) {
                          updateNote(note.id, {
                            linkedTrackPath: null,
                            linkedTrackTitle: null,
                            linkedTrackArtist: null,
                            linkedTimestampSec: null,
                          });
                        } else if (currentTrack) {
                          updateNote(note.id, {
                            linkedTrackPath: currentTrack.path,
                            linkedTrackTitle: currentTrack.title,
                            linkedTrackArtist: currentTrack.artist,
                            linkedTimestampSec: Math.floor(
                              yaoAudioEngine.getSnapshot().currentTime || 0
                            ),
                          });
                        }
                      }}
                      title={
                        note.linkedTrackPath
                          ? "Unlink song"
                          : "Link to currently playing song"
                      }
                    >
                      {note.linkedTrackPath ? (
                        <Link2Off size={13} />
                      ) : (
                        <Link2 size={13} />
                      )}
                    </button>

                    <button
                      type="button"
                      className="yao-icon-btn-xs yao-text-danger"
                      onClick={() => deleteNote(note.id)}
                      title="Delete note"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>

                <input
                  type="text"
                  value={note.title}
                  onChange={(e) =>
                    updateNote(note.id, { title: e.target.value })
                  }
                  placeholder="Note heading..."
                  className="yao-note-title-input"
                />

                <textarea
                  value={note.content}
                  onChange={(e) =>
                    updateNote(note.id, { content: e.target.value })
                  }
                  placeholder="Write your thoughts while listening..."
                  rows={5}
                  className="yao-note-body-input"
                />

                {note.linkedTrackTitle && (
                  <button
                    type="button"
                    className="yao-linked-song-chip"
                    onClick={() => void openNoteLinkedTrack(note)}
                    title="Click to play linked song"
                  >
                    <Music size={12} />
                    <span className="yao-truncate">
                      {note.linkedTrackTitle} — {note.linkedTrackArtist}
                    </span>
                    {note.linkedTimestampSec !== null && (
                      <span>@{formatDuration(note.linkedTimestampSec)}</span>
                    )}
                  </button>
                )}

                <div className="yao-note-timestamps">
                  <span>
                    <Clock size={11} /> Created{" "}
                    {formatNoteTimestamp(note.createdAt)}
                  </span>
                  <span>Edited {formatNoteTimestamp(note.updatedAt)}</span>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
