use serde::{Deserialize, Serialize};
use serde_json::Value;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppError {
    pub code: String,
    pub message: String,
}

impl AppError {
    pub fn new(code: impl Into<String>, message: impl Into<String>) -> Self {
        Self {
            code: code.into(),
            message: message.into(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LoadJsonResponse {
    pub store: String,
    pub data: Option<Value>,
    pub status: String,
    pub message: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StoreFileInfo {
    pub name: String,
    pub exists: bool,
    pub size_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StorageSummary {
    pub app_data_dir: String,
    pub stores_dir: String,
    pub artwork_cache_dir: String,
    pub json_files: Vec<StoreFileInfo>,
    pub artwork_count: u64,
    pub artwork_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct TrackMetadata {
    pub id: String,
    pub path: String,
    pub file_name: String,
    pub folder_path: String,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub album_artist: String,
    pub genre: String,
    pub track_number: Option<u32>,
    pub year: Option<u32>,
    pub duration_sec: f64,
    pub format: String,
    pub size_bytes: u64,
    pub modified_ms: u64,
    pub added_at_ms: u64,
    pub artwork_path: Option<String>,
    pub has_local_lyrics: bool,
    #[serde(default)]
    pub lyrics_schema_v: u8,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LibraryScanRequest {
    pub folders: Vec<String>,
    pub manual_files: Vec<String>,
    pub cached_tracks: Vec<TrackMetadata>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FolderStat {
    pub path: String,
    pub name: String,
    pub exists: bool,
    pub track_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LibraryScanResponse {
    pub tracks: Vec<TrackMetadata>,
    pub folder_stats: Vec<FolderStat>,
    pub scanned_count: usize,
    pub reused_cache_count: usize,
    pub missing_files_skipped: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SubfolderEntry {
    pub name: String,
    pub path: String,
    pub audio_count: usize,
    pub subfolder_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FolderBrowseResult {
    pub current_path: String,
    pub current_name: String,
    pub root_path: String,
    pub parent_path: Option<String>,
    pub subfolders: Vec<SubfolderEntry>,
    pub audio_files: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LyricsPayload {
    pub track_path: String,
    pub source: String, // "lrc" | "txt" | "embedded" | "none"
    pub is_synced: bool,
    pub raw_text: String,
}
