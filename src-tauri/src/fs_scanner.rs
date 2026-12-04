use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::UNIX_EPOCH;

use crate::audio_probe::{is_supported_audio_file, probe_audio_file};
use crate::models::{
    AppError, FolderBrowseResult, FolderStat, LibraryScanRequest, LibraryScanResponse,
    SubfolderEntry, TrackMetadata,
};
use crate::storage::normalize_path_str;

const MAX_SCAN_DEPTH: usize = 12;
const MAX_LIBRARY_FILES: usize = 25_000;

pub fn scan_library(req: &LibraryScanRequest, artwork_cache_dir: &Path) -> LibraryScanResponse {
    let mut cache_map: HashMap<String, TrackMetadata> = HashMap::with_capacity(req.cached_tracks.len());
    for item in &req.cached_tracks {
        cache_map.insert(item.path.to_ascii_lowercase(), item.clone());
    }

    let mut discovered_files: Vec<PathBuf> = Vec::new();
    let mut seen_keys: HashSet<String> = HashSet::new();
    let mut folder_stats: Vec<FolderStat> = Vec::with_capacity(req.folders.len());
    let mut missing_files_skipped = 0usize;

    for raw_folder in &req.folders {
        let folder_path = Path::new(raw_folder);
        let norm_folder = normalize_path_str(folder_path);
        let name = folder_path
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or(&norm_folder)
            .to_string();

        if !folder_path.exists() || !folder_path.is_dir() {
            folder_stats.push(FolderStat {
                path: norm_folder,
                name,
                exists: false,
                track_count: 0,
            });
            continue;
        }

        let mut folder_files: Vec<PathBuf> = Vec::new();
        collect_audio_files_recursive(folder_path, 0, &mut folder_files);
        let mut count_in_folder = 0usize;

        for f in folder_files {
            if discovered_files.len() >= MAX_LIBRARY_FILES {
                break;
            }
            count_in_folder += 1;
            let key = normalize_path_str(&f).to_ascii_lowercase();
            if seen_keys.insert(key) {
                discovered_files.push(f);
            }
        }

        folder_stats.push(FolderStat {
            path: norm_folder,
            name,
            exists: true,
            track_count: count_in_folder,
        });
    }

    for raw_file in &req.manual_files {
        if discovered_files.len() >= MAX_LIBRARY_FILES {
            break;
        }
        let p = PathBuf::from(raw_file);
        if !p.is_file() {
            missing_files_skipped += 1;
            continue;
        }
        if !is_supported_audio_file(&p) {
            continue;
        }
        let key = normalize_path_str(&p).to_ascii_lowercase();
        if seen_keys.insert(key) {
            discovered_files.push(p);
        }
    }

    let mut tracks: Vec<TrackMetadata> = Vec::with_capacity(discovered_files.len());
    let mut scanned_count = 0usize;
    let mut reused_cache_count = 0usize;

    for file_path in discovered_files {
        let norm_key = normalize_path_str(&file_path).to_ascii_lowercase();
        let fs_meta = match fs::metadata(&file_path) {
            Ok(m) => m,
            Err(_) => {
                missing_files_skipped += 1;
                continue;
            }
        };

        let size_bytes = fs_meta.len();
        let modified_ms = fs_meta
            .modified()
            .ok()
            .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
            .map(|d| d.as_millis() as u64)
            .unwrap_or(0);

        let existing = cache_map.get(&norm_key);
        if let Some(cached) = existing {
            let artwork_still_valid = cached
                .artwork_path
                .as_ref()
                .map(|ap| Path::new(ap).is_file())
                .unwrap_or(true);

            if cached.size_bytes == size_bytes
                && cached.modified_ms == modified_ms
                && artwork_still_valid
                && cached.lyrics_schema_v >= 3
            {
                tracks.push(cached.clone());
                reused_cache_count += 1;
                continue;
            }
        }

        let prev_added = existing.map(|c| c.added_at_ms);
        if let Some(probed) = probe_audio_file(&file_path, artwork_cache_dir, prev_added) {
            tracks.push(probed);
            scanned_count += 1;
        }
    }

    tracks.sort_by(|a, b| {
        a.title
            .to_ascii_lowercase()
            .cmp(&b.title.to_ascii_lowercase())
    });

    LibraryScanResponse {
        tracks,
        folder_stats,
        scanned_count,
        reused_cache_count,
        missing_files_skipped,
    }
}

fn collect_audio_files_recursive(dir: &Path, depth: usize, out: &mut Vec<PathBuf>) {
    if depth > MAX_SCAN_DEPTH || out.len() >= MAX_LIBRARY_FILES {
        return;
    }
    let entries = match fs::read_dir(dir) {
        Ok(e) => e,
        Err(_) => return,
    };

    let mut subdirs: Vec<PathBuf> = Vec::new();
    for entry in entries.flatten() {
        let p = entry.path();
        let file_type = match entry.file_type() {
            Ok(ft) => ft,
            Err(_) => continue,
        };
        if file_type.is_symlink() {
            continue;
        }
        let name = entry.file_name();
        let name_str = name.to_string_lossy();
        if name_str.starts_with('.') {
            continue;
        }
        if file_type.is_dir() {
            subdirs.push(p);
        } else if file_type.is_file() && is_supported_audio_file(&p) {
            out.push(p);
            if out.len() >= MAX_LIBRARY_FILES {
                return;
            }
        }
    }

    subdirs.sort();
    for sub in subdirs {
        collect_audio_files_recursive(&sub, depth + 1, out);
    }
}

pub fn browse_folder_within_roots(
    target_path: &Path,
    allowed_roots: &[String],
) -> Result<FolderBrowseResult, AppError> {
    if allowed_roots.is_empty() {
        return Err(AppError::new(
            "NO_ALLOWED_FOLDERS",
            "No music folders have been added to Yao yet.",
        ));
    }

    let canonical_target = fs::canonicalize(target_path).map_err(|e| {
        AppError::new(
            "FOLDER_NOT_FOUND",
            format!("Selected folder is unavailable: {}", e),
        )
    })?;

    if !canonical_target.is_dir() {
        return Err(AppError::new(
            "NOT_A_DIRECTORY",
            "The requested path is not a directory.",
        ));
    }

    let mut matched_root: Option<PathBuf> = None;
    for root_str in allowed_roots {
        if let Ok(canon_root) = fs::canonicalize(Path::new(root_str)) {
            if canonical_target.starts_with(&canon_root) {
                matched_root = Some(canon_root);
                break;
            }
        }
    }

    let canon_root = matched_root.ok_or_else(|| {
        AppError::new(
            "FORBIDDEN_PATH",
            "Access denied: folder is outside user-granted music directories.",
        )
    })?;

    let parent_path = if canonical_target != canon_root {
        canonical_target
            .parent()
            .filter(|p| p.starts_with(&canon_root))
            .map(normalize_path_str)
    } else {
        None
    };

    let entries = fs::read_dir(&canonical_target).map_err(|e| {
        AppError::new(
            "READ_DIR_ERROR",
            format!("Unable to read directory contents: {}", e),
        )
    })?;

    let mut subfolders: Vec<SubfolderEntry> = Vec::new();
    let mut audio_files: Vec<String> = Vec::new();

    for entry in entries.flatten() {
        let Ok(ft) = entry.file_type() else { continue };
        if ft.is_symlink() {
            continue;
        }
        let name = entry.file_name().to_string_lossy().to_string();
        if name.starts_with('.') {
            continue;
        }
        let p = entry.path();
        if ft.is_dir() {
            let (audio_count, subfolder_count) = count_immediate_children(&p);
            subfolders.push(SubfolderEntry {
                name,
                path: normalize_path_str(&p),
                audio_count,
                subfolder_count,
            });
        } else if ft.is_file() && is_supported_audio_file(&p) {
            audio_files.push(normalize_path_str(&p));
        }
    }

    subfolders.sort_by(|a, b| a.name.to_ascii_lowercase().cmp(&b.name.to_ascii_lowercase()));
    audio_files.sort_by(|a, b| a.to_ascii_lowercase().cmp(&b.to_ascii_lowercase()));

    let current_str = normalize_path_str(&canonical_target);
    let current_name = canonical_target
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or(&current_str)
        .to_string();

    Ok(FolderBrowseResult {
        current_path: current_str,
        current_name,
        root_path: normalize_path_str(&canon_root),
        parent_path,
        subfolders,
        audio_files,
    })
}

fn count_immediate_children(dir: &Path) -> (usize, usize) {
    let mut audio = 0usize;
    let mut subs = 0usize;
    if let Ok(entries) = fs::read_dir(dir) {
        for e in entries.flatten() {
            let Ok(ft) = e.file_type() else { continue };
            if ft.is_symlink() {
                continue;
            }
            if ft.is_dir() {
                subs += 1;
            } else if ft.is_file() && is_supported_audio_file(&e.path()) {
                audio += 1;
            }
        }
    }
    (audio, subs)
}

pub fn reveal_path_in_file_manager(path: &Path) -> Result<(), AppError> {
    if !path.exists() {
        return Err(AppError::new(
            "FILE_NOT_FOUND",
            "Cannot reveal file because it no longer exists on disk.",
        ));
    }

    #[cfg(target_os = "windows")]
    {
        let win_path = path.to_string_lossy().replace('/', "\\");
        Command::new("explorer")
            .args(["/select,", &win_path])
            .spawn()
            .map_err(|e| AppError::new("REVEAL_ERROR", format!("Failed to open Explorer: {}", e)))?;
    }

    #[cfg(target_os = "macos")]
    {
        Command::new("open")
            .arg("-R")
            .arg(path)
            .spawn()
            .map_err(|e| AppError::new("REVEAL_ERROR", format!("Failed to open Finder: {}", e)))?;
    }

    #[cfg(all(not(target_os = "windows"), not(target_os = "macos")))]
    {
        let dir = path.parent().unwrap_or(path);
        Command::new("xdg-open")
            .arg(dir)
            .spawn()
            .map_err(|e| {
                AppError::new("REVEAL_ERROR", format!("Failed to open file manager: {}", e))
            })?;
    }

    Ok(())
}
