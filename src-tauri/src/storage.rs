use std::fs;
use std::path::{Path, PathBuf};

use serde_json::Value;

use crate::models::{AppError, LoadJsonResponse, StorageSummary, StoreFileInfo};

pub const ALLOWED_STORES: &[&str] = &[
    "settings",
    "library",
    "playlists",
    "favorites",
    "history",
    "notes",
];

pub fn normalize_path_str(path: &Path) -> String {
    let raw = path.to_string_lossy().to_string();
    #[cfg(target_os = "windows")]
    {
        let stripped = raw.strip_prefix(r"\\?\").unwrap_or(&raw);
        stripped.replace('\\', "/")
    }
    #[cfg(not(target_os = "windows"))]
    {
        raw
    }
}

pub fn ensure_app_dirs(base_dir: &Path) -> Result<(PathBuf, PathBuf), AppError> {
    let stores_dir = base_dir.join("stores");
    let artwork_dir = base_dir.join("artwork_cache");

    fs::create_dir_all(&stores_dir).map_err(|e| {
        AppError::new(
            "STORAGE_DIR_ERROR",
            format!("Failed to create local stores directory: {}", e),
        )
    })?;

    fs::create_dir_all(&artwork_dir).map_err(|e| {
        AppError::new(
            "ARTWORK_DIR_ERROR",
            format!("Failed to create local artwork cache directory: {}", e),
        )
    })?;

    Ok((stores_dir, artwork_dir))
}

fn validate_store_name(store: &str) -> Result<(), AppError> {
    if ALLOWED_STORES.contains(&store) {
        Ok(())
    } else {
        Err(AppError::new(
            "INVALID_STORE_NAME",
            format!("Store '{}' is not recognized by Yao.", store),
        ))
    }
}

pub fn load_store(base_dir: &Path, store: &str) -> Result<LoadJsonResponse, AppError> {
    validate_store_name(store)?;
    let (stores_dir, _) = ensure_app_dirs(base_dir)?;
    let primary = stores_dir.join(format!("{}.json", store));
    let backup = stores_dir.join(format!("{}.json.bak", store));

    if !primary.exists() {
        if backup.exists() {
            if let Ok(raw_bak) = fs::read_to_string(&backup) {
                if let Ok(parsed) = serde_json::from_str::<Value>(&raw_bak) {
                    let _ = fs::copy(&backup, &primary);
                    return Ok(LoadJsonResponse {
                        store: store.to_string(),
                        data: Some(parsed),
                        status: "recovered_from_backup".to_string(),
                        message: Some(format!("Recovered {}.json from local backup.", store)),
                    });
                }
            }
        }
        return Ok(LoadJsonResponse {
            store: store.to_string(),
            data: None,
            status: "empty".to_string(),
            message: None,
        });
    }

    match fs::read_to_string(&primary) {
        Ok(raw) => match serde_json::from_str::<Value>(&raw) {
            Ok(parsed) => Ok(LoadJsonResponse {
                store: store.to_string(),
                data: Some(parsed),
                status: "ok".to_string(),
                message: None,
            }),
            Err(_) => {
                // Attempt backup recovery before resetting corrupted file
                if backup.exists() {
                    if let Ok(raw_bak) = fs::read_to_string(&backup) {
                        if let Ok(parsed_bak) = serde_json::from_str::<Value>(&raw_bak) {
                            let _ = fs::copy(&backup, &primary);
                            return Ok(LoadJsonResponse {
                                store: store.to_string(),
                                data: Some(parsed_bak),
                                status: "recovered_from_backup".to_string(),
                                message: Some(format!(
                                    "Recovered corrupted {}.json from backup.",
                                    store
                                )),
                            });
                        }
                    }
                }
                let _ = fs::remove_file(&primary);
                Ok(LoadJsonResponse {
                    store: store.to_string(),
                    data: None,
                    status: "corrupted_reset".to_string(),
                    message: Some(format!(
                        "{}.json was corrupted and has been safely reset.",
                        store
                    )),
                })
            }
        },
        Err(e) => Err(AppError::new(
            "STORE_READ_ERROR",
            format!("Failed to read {}.json: {}", store, e),
        )),
    }
}

pub fn save_store(base_dir: &Path, store: &str, data: &Value) -> Result<(), AppError> {
    validate_store_name(store)?;
    let (stores_dir, _) = ensure_app_dirs(base_dir)?;
    let primary = stores_dir.join(format!("{}.json", store));
    let tmp = stores_dir.join(format!("{}.json.tmp", store));
    let backup = stores_dir.join(format!("{}.json.bak", store));

    let bytes = serde_json::to_vec_pretty(data).map_err(|e| {
        AppError::new(
            "STORE_SERIALIZE_ERROR",
            format!("Failed to serialize {}.json: {}", store, e),
        )
    })?;

    fs::write(&tmp, &bytes).map_err(|e| {
        AppError::new(
            "STORE_WRITE_ERROR",
            format!("Failed to write temporary {}.json: {}", store, e),
        )
    })?;

    if primary.exists() {
        let _ = fs::copy(&primary, &backup);
    }

    fs::rename(&tmp, &primary).or_else(|_| {
        fs::copy(&tmp, &primary)?;
        fs::remove_file(&tmp)
    }).map_err(|e| {
        AppError::new(
            "STORE_COMMIT_ERROR",
            format!("Failed to commit {}.json atomically: {}", store, e),
        )
    })?;

    Ok(())
}

pub fn reset_store(base_dir: &Path, store: &str) -> Result<(), AppError> {
    let (stores_dir, _) = ensure_app_dirs(base_dir)?;
    if store == "all" {
        for s in ALLOWED_STORES {
            let p = stores_dir.join(format!("{}.json", s));
            let b = stores_dir.join(format!("{}.json.bak", s));
            let _ = fs::remove_file(p);
            let _ = fs::remove_file(b);
        }
        return Ok(());
    }

    validate_store_name(store)?;
    let p = stores_dir.join(format!("{}.json", store));
    let b = stores_dir.join(format!("{}.json.bak", store));
    let _ = fs::remove_file(p);
    let _ = fs::remove_file(b);
    Ok(())
}

pub fn clear_artwork_cache(base_dir: &Path) -> Result<u64, AppError> {
    let (_, artwork_dir) = ensure_app_dirs(base_dir)?;
    let mut removed_bytes = 0u64;
    if let Ok(entries) = fs::read_dir(&artwork_dir) {
        for entry in entries.flatten() {
            let p = entry.path();
            if p.is_file() {
                if let Ok(meta) = p.metadata() {
                    removed_bytes += meta.len();
                }
                let _ = fs::remove_file(p);
            }
        }
    }
    Ok(removed_bytes)
}

pub fn compute_storage_summary(base_dir: &Path) -> Result<StorageSummary, AppError> {
    let (stores_dir, artwork_dir) = ensure_app_dirs(base_dir)?;

    let json_files = ALLOWED_STORES
        .iter()
        .map(|name| {
            let p = stores_dir.join(format!("{}.json", name));
            let (exists, size_bytes) = match p.metadata() {
                Ok(m) if m.is_file() => (true, m.len()),
                _ => (false, 0),
            };
            StoreFileInfo {
                name: format!("{}.json", name),
                exists,
                size_bytes,
            }
        })
        .collect();

    let mut artwork_count = 0u64;
    let mut artwork_bytes = 0u64;
    if let Ok(entries) = fs::read_dir(&artwork_dir) {
        for entry in entries.flatten() {
            let p = entry.path();
            if p.is_file() {
                artwork_count += 1;
                if let Ok(meta) = p.metadata() {
                    artwork_bytes += meta.len();
                }
            }
        }
    }

    Ok(StorageSummary {
        app_data_dir: normalize_path_str(base_dir),
        stores_dir: normalize_path_str(&stores_dir),
        artwork_cache_dir: normalize_path_str(&artwork_dir),
        json_files,
        artwork_count,
        artwork_bytes,
    })
}
