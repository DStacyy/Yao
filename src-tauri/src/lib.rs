pub mod audio_probe;
pub mod fs_scanner;
pub mod models;
pub mod storage;

use std::path::{Path, PathBuf};

use serde_json::Value;
use tauri::{AppHandle, Manager};

use crate::audio_probe::{load_lyrics_for_track, probe_audio_file};
use crate::fs_scanner::{browse_folder_within_roots, reveal_path_in_file_manager, scan_library};
use crate::models::{
    AppError, FolderBrowseResult, LibraryScanRequest, LibraryScanResponse, LoadJsonResponse,
    LyricsPayload, StorageSummary, TrackMetadata,
};
use crate::storage::{
    clear_artwork_cache, compute_storage_summary, ensure_app_dirs, load_store, reset_store,
    save_store,
};

fn resolve_app_dirs(app: &AppHandle) -> Result<(PathBuf, PathBuf), AppError> {
    let base = app.path().app_data_dir().map_err(|e| {
        AppError::new(
            "APP_DATA_PATH_ERROR",
            format!("Unable to resolve local application data directory: {}", e),
        )
    })?;
    let (_, artwork_dir) = ensure_app_dirs(&base)?;
    let _ = app
        .asset_protocol_scope()
        .allow_directory(&artwork_dir, false);
    Ok((base, artwork_dir))
}

#[tauri::command]
fn load_json_store(app: AppHandle, store: String) -> Result<LoadJsonResponse, AppError> {
    let (base, _) = resolve_app_dirs(&app)?;
    load_store(&base, &store)
}

#[tauri::command]
fn save_json_store(app: AppHandle, store: String, data: Value) -> Result<(), AppError> {
    let (base, _) = resolve_app_dirs(&app)?;
    save_store(&base, &store, &data)
}

#[tauri::command]
fn reset_json_store(app: AppHandle, store: String) -> Result<(), AppError> {
    let (base, _) = resolve_app_dirs(&app)?;
    reset_store(&base, &store)
}

#[tauri::command]
fn get_storage_summary(app: AppHandle) -> Result<StorageSummary, AppError> {
    let (base, _) = resolve_app_dirs(&app)?;
    compute_storage_summary(&base)
}

#[tauri::command]
fn clear_cached_artwork(app: AppHandle) -> Result<u64, AppError> {
    let (base, _) = resolve_app_dirs(&app)?;
    clear_artwork_cache(&base)
}

#[tauri::command]
fn scan_music_library(
    app: AppHandle,
    request: LibraryScanRequest,
) -> Result<LibraryScanResponse, AppError> {
    let (_, artwork_dir) = resolve_app_dirs(&app)?;

    for folder in &request.folders {
        let p = Path::new(folder);
        if p.is_dir() {
            let _ = app.asset_protocol_scope().allow_directory(p, true);
        }
    }
    for file in &request.manual_files {
        let p = Path::new(file);
        if p.is_file() {
            let _ = app.asset_protocol_scope().allow_file(p);
            if let Some(parent) = p.parent() {
                let _ = app.asset_protocol_scope().allow_directory(parent, false);
            }
        }
    }

    let response = scan_library(&request, &artwork_dir);
    for track in &response.tracks {
        let _ = app.asset_protocol_scope().allow_file(Path::new(&track.path));
        if let Some(art) = &track.artwork_path {
            let _ = app.asset_protocol_scope().allow_file(Path::new(art));
        }
    }

    Ok(response)
}

#[tauri::command]
fn probe_single_audio(app: AppHandle, path: String) -> Result<TrackMetadata, AppError> {
    let (_, artwork_dir) = resolve_app_dirs(&app)?;
    let p = Path::new(&path);
    let track = probe_audio_file(p, &artwork_dir, None).ok_or_else(|| {
        AppError::new(
            "UNSUPPORTED_OR_MISSING_AUDIO",
            "Audio file is missing or uses an unsupported format.",
        )
    })?;
    let _ = app.asset_protocol_scope().allow_file(Path::new(&track.path));
    if let Some(art) = &track.artwork_path {
        let _ = app.asset_protocol_scope().allow_file(Path::new(art));
    }
    Ok(track)
}

#[tauri::command]
fn browse_music_folder(
    app: AppHandle,
    target_path: String,
    allowed_roots: Vec<String>,
) -> Result<FolderBrowseResult, AppError> {
    let res = browse_folder_within_roots(Path::new(&target_path), &allowed_roots)?;
    let _ = app
        .asset_protocol_scope()
        .allow_directory(Path::new(&res.current_path), false);
    Ok(res)
}

#[tauri::command]
fn load_track_lyrics(path: String) -> LyricsPayload {
    load_lyrics_for_track(Path::new(&path))
}

#[tauri::command]
fn reveal_in_folder(path: String) -> Result<(), AppError> {
    reveal_path_in_file_manager(Path::new(&path))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let handle = app.handle().clone();
            let _ = resolve_app_dirs(&handle);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            load_json_store,
            save_json_store,
            reset_json_store,
            get_storage_summary,
            clear_cached_artwork,
            scan_music_library,
            probe_single_audio,
            browse_music_folder,
            load_track_lyrics,
            reveal_in_folder,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Yao desktop music player");
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use std::fs;
    use tempfile::tempdir;

    #[test]
    fn json_store_roundtrip_and_backup_recovery() {
        let tmp = tempdir().unwrap();
        let base = tmp.path();

        let empty = load_store(base, "settings").unwrap();
        assert_eq!(empty.status, "empty");

        let payload = json!({ "theme": "glass", "volume": 0.8 });
        save_store(base, "settings", &payload).unwrap();

        let loaded = load_store(base, "settings").unwrap();
        assert_eq!(loaded.status, "ok");
        assert_eq!(loaded.data.unwrap()["theme"], "glass");

        // Save second version so .bak is created
        let payload2 = json!({ "theme": "bold", "volume": 0.65 });
        save_store(base, "settings", &payload2).unwrap();

        // Corrupt primary file and verify automatic .bak recovery
        let corrupted_file = base.join("stores").join("settings.json");
        fs::write(&corrupted_file, b"{broken json").unwrap();

        let recovered = load_store(base, "settings").unwrap();
        assert_eq!(recovered.status, "recovered_from_backup");
        assert_eq!(recovered.data.unwrap()["theme"], "glass");
    }

    #[test]
    fn probes_mp3_id3v2_and_embedded_png_artwork() {
        let tmp = tempdir().unwrap();
        let music_dir = tmp.path().join("music");
        let art_dir = tmp.path().join("art");
        fs::create_dir_all(&music_dir).unwrap();
        fs::create_dir_all(&art_dir).unwrap();

        // Build minimal ID3v2.3 MP3 with TIT2, TPE1, TALB, TCON, APIC (PNG header), plus CBR frame
        let mut frames: Vec<u8> = Vec::new();
        let add_text_frame = |frames: &mut Vec<u8>, id: &[u8; 4], txt: &str| {
            let mut body = vec![3u8]; // UTF-8
            body.extend_from_slice(txt.as_bytes());
            frames.extend_from_slice(id);
            frames.extend_from_slice(&(body.len() as u32).to_be_bytes());
            frames.extend_from_slice(&[0, 0]);
            frames.extend_from_slice(&body);
        };
        add_text_frame(&mut frames, b"TIT2", "Midnight Signal");
        add_text_frame(&mut frames, b"TPE1", "Yao Synth");
        add_text_frame(&mut frames, b"TALB", "Obsidian Horizon");
        add_text_frame(&mut frames, b"TCON", "(18)"); // Techno

        // APIC frame with PNG signature
        let fake_png = b"\x89PNG\r\n\x1a\n\x00\x00\x00\x0dIHDR";
        let mut apic = vec![0u8];
        apic.extend_from_slice(b"image/png\0");
        apic.push(3); // front cover
        apic.push(0); // empty description
        apic.extend_from_slice(fake_png);
        frames.extend_from_slice(b"APIC");
        frames.extend_from_slice(&(apic.len() as u32).to_be_bytes());
        frames.extend_from_slice(&[0, 0]);
        frames.extend_from_slice(&apic);

        // Synchsafe size
        let sz = frames.len() as u32;
        let synch = [
            ((sz >> 21) & 0x7F) as u8,
            ((sz >> 14) & 0x7F) as u8,
            ((sz >> 7) & 0x7F) as u8,
            (sz & 0x7F) as u8,
        ];
        let mut mp3_bytes = Vec::new();
        mp3_bytes.extend_from_slice(b"ID3\x03\x00\x00");
        mp3_bytes.extend_from_slice(&synch);
        mp3_bytes.extend_from_slice(&frames);
        // Add 128kbps 44.1kHz MPEG1 Layer3 frame header + padding (~1s = 16000 bytes)
        mp3_bytes.extend_from_slice(&[0xFF, 0xFB, 0x90, 0x64]);
        mp3_bytes.extend_from_slice(&vec![0u8; 15996]);

        let song_path = music_dir.join("01 - Midnight Signal.mp3");
        fs::write(&song_path, &mp3_bytes).unwrap();
        // Also write valid multi-line sidecar .lrc
        fs::write(
            music_dir.join("01 - Midnight Signal.lrc"),
            "[ti:Midnight Signal]\n[00:01.00] City lights in obsidian rain\n[00:05.50] Neon echoes fade tonight",
        )
        .unwrap();

        let track = probe_audio_file(&song_path, &art_dir, Some(12345)).unwrap();
        assert_eq!(track.title, "Midnight Signal");
        assert_eq!(track.artist, "Yao Synth");
        assert_eq!(track.album, "Obsidian Horizon");
        assert_eq!(track.genre, "Techno");
        assert!(track.duration_sec > 0.9 && track.duration_sec < 1.1);
        assert!(track.artwork_path.is_some());
        assert!(track.has_local_lyrics);

        let lyrics = load_lyrics_for_track(&song_path);
        assert_eq!(lyrics.source, "lrc");
        assert!(lyrics.is_synced);
    }

    #[test]
    fn rejects_code_like_or_garbage_lyrics() {
        use crate::audio_probe::sanitize_and_validate_lyrics;

        // JavaScript / code-like content -> rejected
        let js_code = "const audio = new Audio();\nfunction play() {\n  console.log(audio.src);\n}";
        assert!(sanitize_and_validate_lyrics(js_code).is_none());

        // HTML / XML tag dump -> rejected
        let xml_dump = "<?xml version=\"1.0\"?>\n<plist><dict><key>iTunNORM</key></dict></plist>";
        assert!(sanitize_and_validate_lyrics(xml_dump).is_none());

        // SoundCheck hex dump -> rejected
        let hex_dump = "00000A1B 00000C2D 00001F3A 00002B4C\n00000111 00000222 00000333 00000444";
        assert!(sanitize_and_validate_lyrics(hex_dump).is_none());

        // Broken timestamps with no valid mm:ss lines -> rejected
        let broken_lrc = "[99:75.00] Invalid timestamp line\n[ab:cd] Another broken tag";
        assert!(sanitize_and_validate_lyrics(broken_lrc).is_none());

        // Clean Indonesian/English song lyrics -> accepted
        let real_lyrics = "Di bawah langit malam yang tenang\nKita berjalan menyusuri kota\nSuara hujan menemani langkah";
        let ok = sanitize_and_validate_lyrics(real_lyrics);
        assert!(ok.is_some());
        assert!(!ok.unwrap().1);
    }

    #[test]
    fn folder_browser_blocks_paths_outside_roots() {
        let tmp = tempdir().unwrap();
        let allowed = tmp.path().join("AllowedMusic");
        let secret = tmp.path().join("PrivateDocs");
        fs::create_dir_all(allowed.join("Synthwave")).unwrap();
        fs::create_dir_all(&secret).unwrap();

        let roots = vec![allowed.to_string_lossy().to_string()];
        let ok_res = browse_folder_within_roots(&allowed, &roots);
        assert!(ok_res.is_ok());
        assert_eq!(ok_res.unwrap().subfolders.len(), 1);

        let blocked_res = browse_folder_within_roots(&secret, &roots);
        assert!(blocked_res.is_err());
        assert_eq!(blocked_res.unwrap_err().code, "FORBIDDEN_PATH");
    }

    #[test]
    fn probes_multipage_opus_cover_and_tags() {
        use base64::Engine;
        let tmp = tempdir().unwrap();
        let music_dir = tmp.path().join("opus_music");
        let art_dir = tmp.path().join("art_cache");
        fs::create_dir_all(&music_dir).unwrap();
        fs::create_dir_all(&art_dir).unwrap();

        // Build a 110 KB fake JPEG image inside a FLAC picture block (exceeds 1 Ogg page AND >128KB in base64!)
        let mut fake_jpeg = vec![0xFF, 0xD8, 0xFF, 0xE0];
        fake_jpeg.extend_from_slice(&vec![0x42u8; 110_000]);
        let mut pic_block = Vec::new();
        pic_block.extend_from_slice(&3u32.to_be_bytes()); // Front cover
        pic_block.extend_from_slice(&10u32.to_be_bytes());
        pic_block.extend_from_slice(b"image/jpeg");
        pic_block.extend_from_slice(&0u32.to_be_bytes()); // empty desc
        pic_block.extend_from_slice(&[0u8; 16]); // w, h, depth, colors
        pic_block.extend_from_slice(&(fake_jpeg.len() as u32).to_be_bytes());
        pic_block.extend_from_slice(&fake_jpeg);

        let b64_pic = base64::engine::general_purpose::STANDARD.encode(&pic_block);

        // Build OpusTags packet with METADATA_BLOCK_PICTURE FIRST, followed by TITLE, ARTIST, ALBUM
        let mut opus_tags = Vec::new();
        opus_tags.extend_from_slice(b"OpusTags");
        let vendor = b"yao-test";
        opus_tags.extend_from_slice(&(vendor.len() as u32).to_le_bytes());
        opus_tags.extend_from_slice(vendor);
        let comments = [
            format!("METADATA_BLOCK_PICTURE={}", b64_pic),
            "TITLE=Super Trouper".to_string(),
            "ARTIST=ABBA".to_string(),
            "ALBUM=Super Trouper".to_string(),
        ];
        opus_tags.extend_from_slice(&(comments.len() as u32).to_le_bytes());
        for c in &comments {
            let cb = c.as_bytes();
            opus_tags.extend_from_slice(&(cb.len() as u32).to_le_bytes());
            opus_tags.extend_from_slice(cb);
        }

        // Helper to write an Ogg packet split across multiple OggS pages (max 255 segments * 255 = 65025 bytes/page)
        let write_ogg_packet = |out: &mut Vec<u8>, pkt: &[u8], mut seq: u32, granule: u64| -> u32 {
            let mut segs: Vec<u8> = Vec::new();
            let mut rem = pkt.len();
            while rem >= 255 {
                segs.push(255);
                rem -= 255;
            }
            segs.push(rem as u8);

            let mut pkt_offset = 0usize;
            let mut seg_idx = 0usize;
            let mut continued = false;
            while seg_idx < segs.len() {
                let take_segs = (segs.len() - seg_idx).min(255);
                let page_segs = &segs[seg_idx..seg_idx + take_segs];
                let body_len: usize = page_segs.iter().map(|&s| s as usize).sum();
                let is_last_page_of_pkt = seg_idx + take_segs == segs.len();

                out.extend_from_slice(b"OggS");
                out.push(0); // version
                out.push(if continued { 0x01 } else { 0x00 });
                let g = if is_last_page_of_pkt { granule } else { u64::MAX };
                out.extend_from_slice(&g.to_le_bytes());
                out.extend_from_slice(&1u32.to_le_bytes()); // serial
                out.extend_from_slice(&seq.to_le_bytes());
                out.extend_from_slice(&0u32.to_le_bytes()); // crc
                out.push(take_segs as u8);
                out.extend_from_slice(page_segs);
                out.extend_from_slice(&pkt[pkt_offset..pkt_offset + body_len]);

                pkt_offset += body_len;
                seg_idx += take_segs;
                seq += 1;
                continued = true;
            }
            seq
        };

        let mut ogg_bytes = Vec::new();
        // Packet 0: OpusHead
        let mut opus_head = Vec::new();
        opus_head.extend_from_slice(b"OpusHead");
        opus_head.extend_from_slice(&[1, 2]); // version 1, 2ch
        opus_head.extend_from_slice(&312u16.to_le_bytes()); // pre_skip
        opus_head.extend_from_slice(&48000u32.to_le_bytes());
        opus_head.extend_from_slice(&[0, 0, 0]);
        let seq = write_ogg_packet(&mut ogg_bytes, &opus_head, 0, 0);
        // Packet 1: Multi-page OpusTags (~150KB > 128KB!)
        let seq = write_ogg_packet(&mut ogg_bytes, &opus_tags, seq, 0);
        // Packet 2: Dummy audio page with granule = 48000 * 180 + 312 (180 seconds)
        let _ = write_ogg_packet(&mut ogg_bytes, &[0u8; 32], seq, 48000 * 180 + 312);

        // Filename intentionally uses "Title - Artist.opus" to prove tags win over filename!
        let opus_path = music_dir.join("Super Trouper - ABBA.opus");
        fs::write(&opus_path, &ogg_bytes).unwrap();

        let probed = probe_audio_file(&opus_path, &art_dir, None).unwrap();
        assert_eq!(probed.title, "Super Trouper");
        assert_eq!(probed.artist, "ABBA");
        assert_eq!(probed.album, "Super Trouper");
        assert!(probed.artwork_path.is_some());
        assert!((probed.duration_sec - 180.0).abs() < 0.5);
    }
}
