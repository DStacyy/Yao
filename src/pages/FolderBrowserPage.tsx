import React, { useEffect, useMemo, useState } from "react";
import {
  Folder,
  FolderOpen,
  FolderPlus,
  CornerLeftUp,
  Play,
  Shuffle,
  Trash2,
  ShieldCheck,
} from "lucide-react";
import { VirtualizedTrackList } from "../components/common/VirtualizedTrackList";
import { useYao } from "../context/YaoContext";
import {
  browseMusicFolder,
  extractErrorMessage,
  isTauriRuntime,
} from "../services/tauriBridge";
import { FolderBrowseResult, Track } from "../types/music";

export const FolderBrowserPage: React.FC = () => {
  const {
    folders,
    tracks,
    trackMap,
    addMusicFolder,
    removeMusicFolder,
    playCollection,
    pushToast,
  } = useYao();

  const [currentDir, setCurrentDir] = useState<string | null>(null);
  const [browseData, setBrowseData] = useState<FolderBrowseResult | null>(null);
  const [loading, setLoading] = useState(false);

  const effectiveDir = currentDir && folders.some((r) => currentDir.toLowerCase().startsWith(r.toLowerCase()))
    ? currentDir
    : folders[0] || null;

  useEffect(() => {
    if (!effectiveDir || folders.length === 0) {
      setBrowseData(null);
      return;
    }
    if (!isTauriRuntime()) {
      setBrowseData({
        currentPath: effectiveDir,
        currentName: effectiveDir.split("/").pop() || effectiveDir,
        rootPath: effectiveDir,
        parentPath: null,
        subfolders: [],
        audioFiles: tracks
          .filter((t) => t.folderPath === effectiveDir)
          .map((t) => t.path),
      });
      return;
    }

    let cancelled = false;
    setLoading(true);
    browseMusicFolder(effectiveDir, folders)
      .then((res) => {
        if (!cancelled) setBrowseData(res);
      })
      .catch((err) => {
        if (!cancelled) pushToast(extractErrorMessage(err), "error");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [effectiveDir, folders, tracks, pushToast]);

  const currentTracks = useMemo<Track[]>(() => {
    if (!browseData) return [];
    const lowerMap = new Map<string, Track>();
    for (const [k, v] of trackMap.entries()) {
      lowerMap.set(k.toLowerCase(), v);
    }
    return browseData.audioFiles
      .map((p) => lowerMap.get(p.toLowerCase()))
      .filter((t): t is Track => Boolean(t));
  }, [browseData, trackMap]);

  if (folders.length === 0) {
    return (
      <div className="yao-page">
        <div className="yao-page-header-row">
          <div>
            <h1 className="yao-page-title">Folder Browser</h1>
            <p className="yao-page-subtitle">
              Browse music strictly inside folders you explicitly grant to Yao
            </p>
          </div>
        </div>

        <div className="yao-empty-card">
          <FolderOpen size={34} />
          <h3>No Music Folders Selected</h3>
          <p>
            Add one or more music directories. Yao never accesses arbitrary
            filesystem folders outside your selected directories.
          </p>
          <button
            type="button"
            className="yao-btn yao-btn-primary"
            onClick={() => void addMusicFolder()}
          >
            <FolderPlus size={15} /> Select Music Folder
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="yao-page">
      <div className="yao-page-header-row">
        <div>
          <h1 className="yao-page-title">Folder Browser</h1>
          <p className="yao-page-subtitle yao-flex-inline">
            <ShieldCheck size={14} /> Sandboxed to {folders.length} user-granted
            root directory(s)
          </p>
        </div>

        <div className="yao-header-btn-group">
          <button
            type="button"
            className="yao-btn yao-btn-subtle"
            onClick={() => void addMusicFolder()}
          >
            <FolderPlus size={15} /> Add Folder
          </button>
          <button
            type="button"
            className="yao-btn yao-btn-subtle"
            disabled={currentTracks.length === 0}
            onClick={() => void playCollection(currentTracks, true)}
          >
            <Shuffle size={15} /> Shuffle Folder
          </button>
          <button
            type="button"
            className="yao-btn yao-btn-primary"
            disabled={currentTracks.length === 0}
            onClick={() => void playCollection(currentTracks, false)}
          >
            <Play size={15} fill="currentColor" /> Play Folder
          </button>
        </div>
      </div>

      {/* Root Folder Switcher */}
      <div className="yao-root-tabs">
        {folders.map((root) => {
          const activeRoot =
            browseData?.rootPath.toLowerCase() === root.toLowerCase() ||
            effectiveDir?.toLowerCase().startsWith(root.toLowerCase());
          const label = root.split("/").filter(Boolean).pop() || root;
          return (
            <div
              key={root}
              className={`yao-root-pill ${activeRoot ? "is-active" : ""}`}
            >
              <button
                type="button"
                className="yao-root-pill-btn"
                onClick={() => setCurrentDir(root)}
                title={root}
              >
                <Folder size={14} />
                <span>{label}</span>
              </button>
              <button
                type="button"
                className="yao-icon-btn-xs"
                onClick={() => void removeMusicFolder(root)}
                title="Remove folder from Yao library (files stay intact)"
              >
                <Trash2 size={12} />
              </button>
            </div>
          );
        })}
      </div>

      {/* Current Path Breadcrumb Bar */}
      {browseData && (
        <div className="yao-path-bar">
          {browseData.parentPath && (
            <button
              type="button"
              className="yao-btn yao-btn-ghost"
              onClick={() => setCurrentDir(browseData.parentPath || null)}
            >
              <CornerLeftUp size={14} /> Up
            </button>
          )}
          <span className="yao-path-code">{browseData.currentPath}</span>
        </div>
      )}

      {loading ? (
        <div className="yao-empty-card">
          <p>Reading directory...</p>
        </div>
      ) : (
        <>
          {browseData && browseData.subfolders.length > 0 && (
            <section className="yao-section">
              <div className="yao-section-header">
                <h2>Subfolders ({browseData.subfolders.length})</h2>
              </div>
              <div className="yao-subfolder-grid">
                {browseData.subfolders.map((sub) => (
                  <button
                    key={sub.path}
                    type="button"
                    className="yao-subfolder-card"
                    onClick={() => setCurrentDir(sub.path)}
                  >
                    <FolderOpen size={20} className="yao-accent-icon" />
                    <div className="yao-subfolder-info">
                      <div className="yao-truncate yao-bold">{sub.name}</div>
                      <div className="yao-muted-sm">
                        {sub.audioCount} songs · {sub.subfolderCount} folders
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          <section className="yao-section">
            <div className="yao-section-header">
              <h2>Audio Files in Folder ({currentTracks.length})</h2>
            </div>
            {currentTracks.length === 0 ? (
              <div className="yao-empty-card">
                <p>
                  No direct audio files in this folder level. Check subfolders
                  above.
                </p>
              </div>
            ) : (
              <VirtualizedTrackList
                tracks={currentTracks}
                scopeId={`folder_${browseData?.currentPath || "root"}`}
                showAlbum
              />
            )}
          </section>
        </>
      )}
    </div>
  );
};
