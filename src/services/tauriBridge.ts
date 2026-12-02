import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  FolderBrowseResult,
  LibraryScanRequest,
  LibraryScanResponse,
  LyricsPayload,
  StorageSummary,
  Track,
} from "../types/music";

export type YaoStoreName =
  | "settings"
  | "library"
  | "playlists"
  | "favorites"
  | "history"
  | "notes";

export interface LoadJsonResponse<T = unknown> {
  store: YaoStoreName;
  data: T | null;
  status: "ok" | "empty" | "recovered_from_backup" | "corrupted_reset";
  message?: string | null;
}

const ALL_STORES: YaoStoreName[] = [
  "settings",
  "library",
  "playlists",
  "favorites",
  "history",
  "notes",
];

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function toAssetUrl(filePath?: string | null): string {
  if (!filePath) return "";
  if (
    filePath.startsWith("blob:") ||
    filePath.startsWith("data:") ||
    filePath.startsWith("http://") ||
    filePath.startsWith("https://") ||
    filePath.startsWith("asset:")
  ) {
    return filePath;
  }
  if (isTauriRuntime()) {
    return convertFileSrc(filePath);
  }
  return filePath;
}

export function extractErrorMessage(err: unknown): string {
  if (err && typeof err === "object") {
    const rec = err as Record<string, unknown>;
    if (typeof rec.message === "string") return rec.message;
  }
  if (typeof err === "string") return err;
  return "An unexpected local operation error occurred.";
}

export async function loadJsonStore<T>(
  store: YaoStoreName
): Promise<LoadJsonResponse<T>> {
  if (!isTauriRuntime()) {
    const raw = localStorage.getItem(`yao_${store}`);
    if (!raw) return { store, data: null, status: "empty" };
    try {
      return { store, data: JSON.parse(raw) as T, status: "ok" };
    } catch {
      localStorage.removeItem(`yao_${store}`);
      return {
        store,
        data: null,
        status: "corrupted_reset",
        message: `${store}.json in browser storage was corrupted and reset.`,
      };
    }
  }
  return invoke<LoadJsonResponse<T>>("load_json_store", { store });
}

export async function saveJsonStore<T>(
  store: YaoStoreName,
  data: T
): Promise<void> {
  if (!isTauriRuntime()) {
    localStorage.setItem(`yao_${store}`, JSON.stringify(data));
    return;
  }
  await invoke("save_json_store", { store, data });
}

export async function resetJsonStore(
  store: YaoStoreName | "all"
): Promise<void> {
  if (!isTauriRuntime()) {
    if (store === "all") {
      ALL_STORES.forEach((s) => localStorage.removeItem(`yao_${s}`));
    } else {
      localStorage.removeItem(`yao_${store}`);
    }
    return;
  }
  await invoke("reset_json_store", { store });
}

export async function getStorageSummary(): Promise<StorageSummary> {
  if (!isTauriRuntime()) {
    return {
      appDataDir: "LocalStorage (Browser Dev Mode)",
      storesDir: "LocalStorage (yao_*)",
      artworkCacheDir: "In-Memory Blob Cache",
      jsonFiles: ALL_STORES.map((s) => {
        const raw = localStorage.getItem(`yao_${s}`);
        return {
          name: `${s}.json`,
          exists: Boolean(raw),
          sizeBytes: raw ? new Blob([raw]).size : 0,
        };
      }),
      artworkCount: 0,
      artworkBytes: 0,
    };
  }
  return invoke<StorageSummary>("get_storage_summary");
}

export async function clearCachedArtwork(): Promise<number> {
  if (!isTauriRuntime()) return 0;
  return invoke<number>("clear_cached_artwork");
}

export async function scanMusicLibrary(
  request: LibraryScanRequest
): Promise<LibraryScanResponse> {
  if (!isTauriRuntime()) {
    return {
      tracks: request.cachedTracks,
      folderStats: request.folders.map((f) => ({
        path: f,
        name: f.split("/").pop() || f,
        exists: true,
        trackCount: request.cachedTracks.filter((t) =>
          t.folderPath.startsWith(f)
        ).length,
      })),
      scannedCount: 0,
      reusedCacheCount: request.cachedTracks.length,
      missingFilesSkipped: 0,
    };
  }
  return invoke<LibraryScanResponse>("scan_music_library", { request });
}

export async function probeSingleAudio(path: string): Promise<Track> {
  return invoke<Track>("probe_single_audio", { path });
}

export async function browseMusicFolder(
  targetPath: string,
  allowedRoots: string[]
): Promise<FolderBrowseResult> {
  if (!isTauriRuntime()) {
    return {
      currentPath: targetPath,
      currentName: targetPath.split("/").pop() || targetPath,
      rootPath: allowedRoots[0] || targetPath,
      parentPath: null,
      subfolders: [],
      audioFiles: [],
    };
  }
  return invoke<FolderBrowseResult>("browse_music_folder", {
    targetPath,
    allowedRoots,
  });
}

export async function loadTrackLyrics(path: string): Promise<LyricsPayload> {
  if (!isTauriRuntime()) {
    return {
      trackPath: path,
      source: "none",
      isSynced: false,
      rawText: "",
    };
  }
  return invoke<LyricsPayload>("load_track_lyrics", { path });
}

export async function revealInFolder(path: string): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("reveal_in_folder", { path });
}

export async function toggleWindowFullscreen(): Promise<boolean> {
  if (!isTauriRuntime()) {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
      return true;
    }
    await document.exitFullscreen();
    return false;
  }
  const win = getCurrentWindow();
  const current = await win.isFullscreen();
  await win.setFullscreen(!current);
  return !current;
}

export async function setWindowFullscreen(fullscreen: boolean): Promise<void> {
  if (!isTauriRuntime()) {
    if (!fullscreen && document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {});
    }
    return;
  }
  const win = getCurrentWindow();
  const current = await win.isFullscreen();
  if (current !== fullscreen) {
    await win.setFullscreen(fullscreen);
  }
}

export async function pickMusicFolder(): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  const selected = await open({
    directory: true,
    multiple: false,
    title: "Select Local Music Folder",
  });
  if (!selected || Array.isArray(selected)) return null;
  return selected.replace(/\\/g, "/");
}

export async function pickMusicFiles(): Promise<string[]> {
  if (!isTauriRuntime()) return [];
  const selected = await open({
    directory: false,
    multiple: true,
    title: "Add Audio Files to Yao",
    filters: [
      {
        name: "Audio Files",
        extensions: ["mp3", "wav", "flac", "m4a", "aac", "ogg", "opus"],
      },
    ],
  });
  if (!selected) return [];
  const arr = Array.isArray(selected) ? selected : [selected];
  return arr.map((p) => p.replace(/\\/g, "/"));
}

/** Browser-only fallback file picker when previewing outside Tauri */
export function pickBrowserAudioFiles(): Promise<Track[]> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = true;
    input.accept = ".mp3,.wav,.flac,.m4a,.aac,.ogg,.opus,audio/*";
    input.onchange = () => {
      const files = Array.from(input.files || []);
      const now = Date.now();
      const tracks: Track[] = files.map((file, idx) => {
        const stem = file.name.replace(/\.[^.]+$/, "");
        const parts = stem.split(" - ");
        const artist = parts.length > 1 ? parts[0].trim() : "Unknown Artist";
        const title =
          parts.length > 1 ? parts.slice(1).join(" - ").trim() : stem;
        const ext =
          file.name.split(".").pop()?.toUpperCase() || "MP3";
        const blobUrl = URL.createObjectURL(file);
        return {
          id: `browser_${now}_${idx}_${file.name}`,
          path: `browser://${file.name}`,
          fileName: file.name,
          folderPath: "Browser Local Selection",
          title,
          artist,
          album: "Local Selection",
          albumArtist: artist,
          genre: "Local",
          durationSec: 0,
          format: ext,
          sizeBytes: file.size,
          modifiedMs: file.lastModified || now,
          addedAtMs: now,
          artworkPath: null,
          hasLocalLyrics: false,
          browserBlobUrl: blobUrl,
        };
      });
      resolve(tracks);
    };
    input.oncancel = () => resolve([]);
    input.click();
  });
}
