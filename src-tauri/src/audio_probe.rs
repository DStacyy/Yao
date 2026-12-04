use std::fs::{self, File};
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use base64::Engine;

use crate::models::{LyricsPayload, TrackMetadata};
use crate::storage::normalize_path_str;

pub const SUPPORTED_AUDIO_EXTENSIONS: &[&str] =
    &["mp3", "wav", "flac", "m4a", "aac", "ogg", "opus", "webm"];

#[derive(Default)]
struct RawTags {
    title: Option<String>,
    artist: Option<String>,
    album: Option<String>,
    album_artist: Option<String>,
    genre: Option<String>,
    track_number: Option<u32>,
    year: Option<u32>,
    duration_sec: Option<f64>,
    artwork_bytes: Option<Vec<u8>>,
    embedded_lyrics: Option<String>,
}

pub fn is_supported_audio_file(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .map(|e| SUPPORTED_AUDIO_EXTENSIONS.contains(&e.to_ascii_lowercase().as_str()))
        .unwrap_or(false)
}

pub fn fnv1a_hex(input: &str) -> String {
    let mut hash: u64 = 0xcbf29ce484222325;
    for b in input.as_bytes() {
        hash ^= *b as u64;
        hash = hash.wrapping_mul(0x100000001b3);
    }
    format!("{:016x}", hash)
}

fn fnv1a_bytes_hex(bytes: &[u8]) -> String {
    let mut hash: u64 = 0xcbf29ce484222325;
    for b in bytes {
        hash ^= *b as u64;
        hash = hash.wrapping_mul(0x100000001b3);
    }
    format!("{:016x}", hash)
}

fn now_unix_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn detect_image_ext(bytes: &[u8]) -> Option<&'static str> {
    if bytes.len() >= 3 && bytes[0] == 0xFF && bytes[1] == 0xD8 && bytes[2] == 0xFF {
        Some("jpg")
    } else if bytes.len() >= 8 && &bytes[0..8] == b"\x89PNG\r\n\x1a\n" {
        Some("png")
    } else if bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        Some("webp")
    } else {
        None
    }
}

fn write_cached_artwork(artwork_cache_dir: &Path, img_bytes: &[u8]) -> Option<String> {
    let ext = detect_image_ext(img_bytes)?;
    let hash = fnv1a_bytes_hex(img_bytes);
    let target: PathBuf = artwork_cache_dir.join(format!("art_{}.{}", hash, ext));
    if !target.exists() {
        fs::write(&target, img_bytes).ok()?;
    }
    Some(normalize_path_str(&target))
}

fn find_folder_cover_image(audio_path: &Path) -> Option<String> {
    let parent = audio_path.parent()?;
    let stem = audio_path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("");

    let mut candidates = Vec::new();
    if !stem.is_empty() {
        candidates.push(format!("{}.jpg", stem));
        candidates.push(format!("{}.jpeg", stem));
        candidates.push(format!("{}.png", stem));
        candidates.push(format!("{}.webp", stem));
    }
    for common in [
        "cover.jpg",
        "cover.jpeg",
        "cover.png",
        "cover.webp",
        "folder.jpg",
        "folder.png",
        "album.jpg",
        "album.png",
        "front.jpg",
    ] {
        candidates.push(common.to_string());
    }

    for name in candidates {
        let p = parent.join(&name);
        if p.is_file() {
            return Some(normalize_path_str(&p));
        }
    }
    None
}

fn load_valid_sidecar_lyrics(audio_path: &Path) -> Option<(String, &'static str, bool)> {
    let parent = audio_path.parent()?;
    let stem = audio_path.file_stem()?.to_str()?;
    let lrc = parent.join(format!("{}.lrc", stem));
    if lrc.is_file() {
        if let Ok(raw) = fs::read_to_string(&lrc) {
            if let Some((cleaned, is_synced)) = sanitize_and_validate_lyrics(&raw) {
                return Some((cleaned, "lrc", is_synced));
            }
        }
    }
    let txt = parent.join(format!("{}.txt", stem));
    if txt.is_file() {
        if let Ok(raw) = fs::read_to_string(&txt) {
            if let Some((cleaned, is_synced)) = sanitize_and_validate_lyrics(&raw) {
                return Some((cleaned, "txt", is_synced));
            }
        }
    }
    None
}

pub fn sanitize_and_validate_lyrics(raw: &str) -> Option<(String, bool)> {
    let trimmed = raw.replace('\0', "").trim().to_string();
    if trimmed.len() < 12 || trimmed.len() > 40_000 {
        return None;
    }

    // Reject Unicode replacement char (corrupt encoding) or control bytes
    if trimmed.contains('\u{FFFD}') {
        return None;
    }
    if trimmed
        .chars()
        .any(|c| (c as u32) < 32 && c != '\n' && c != '\r' && c != '\t')
    {
        return None;
    }

    let lower = trimmed.to_ascii_lowercase();
    const FORBIDDEN_SNIPPETS: &[&str] = &[
        "<html",
        "<!doctype",
        "<?xml",
        "<div",
        "<span",
        "<script",
        "<style",
        "<plist",
        "<dict>",
        "</div>",
        "</p>",
        "&nbsp;",
        "&quot;",
        "function(",
        "function ",
        "const ",
        "console.log",
        "document.",
        "window.",
        "#include",
        "public class ",
        "select * from",
        "exact audio copy",
        "eac extraction",
        "xld extraction",
        "cuetools",
        "itunnorm",
        "itunsmpb",
        "itunpgap",
        "replaygain_",
        "metadata_block_picture",
        "http://",
        "https://",
        "www.",
    ];
    for bad in FORBIDDEN_SNIPPETS {
        if lower.contains(bad) {
            return None;
        }
    }

    let mut content_lines: Vec<String> = Vec::new();
    let mut stripped_lines: Vec<String> = Vec::new();
    let mut synced_valid_count = 0usize;
    let mut code_line_endings = 0usize;
    let mut saw_any_time_tag = false;
    let mut bracket_prefixed_lines = 0usize;

    for line in trimmed.lines() {
        let l = line.trim();
        if l.is_empty() {
            content_lines.push(String::new());
            continue;
        }
        if is_lrc_metadata_header(l) {
            continue;
        }
        if l.starts_with('[') {
            bracket_prefixed_lines += 1;
        }

        let (rest_after_time, had_valid_time) = strip_valid_lrc_timestamps(l);
        if had_valid_time {
            saw_any_time_tag = true;
            if !rest_after_time.is_empty() {
                synced_valid_count += 1;
            }
        }

        content_lines.push(l.to_string());
        if !rest_after_time.is_empty() {
            if rest_after_time.ends_with(';')
                || rest_after_time.ends_with('{')
                || rest_after_time.ends_with('}')
            {
                code_line_endings += 1;
            }
            stripped_lines.push(rest_after_time);
        }
    }

    // Require at least 2 real lyric lines
    if stripped_lines.len() < 2 || code_line_endings >= 2 {
        return None;
    }

    // If it attempted LRC timestamps or bracket tags on half+ lines, require >=2 valid playable timestamped lines
    if (saw_any_time_tag || bracket_prefixed_lines * 2 >= stripped_lines.len())
        && synced_valid_count < 2
    {
        return None;
    }

    let mut total_non_ws = 0usize;
    let mut letter_count = 0usize;
    let mut code_sym_count = 0usize;
    let mut leftover_brackets = 0usize;

    for line in &stripped_lines {
        if line.chars().count() > 220 {
            return None;
        }
        // Reject SoundCheck-style hex dumps (e.g. 4+ 8-hex-digit words)
        let hex_words = line
            .split_whitespace()
            .filter(|w| w.len() == 8 && w.chars().all(|c| c.is_ascii_hexdigit()))
            .count();
        if hex_words >= 4 {
            return None;
        }
        for tok in line.split_whitespace() {
            if tok.chars().count() > 52 {
                return None;
            }
        }
        for ch in line.chars() {
            if ch.is_whitespace() {
                continue;
            }
            total_non_ws += 1;
            if ch.is_alphabetic() {
                letter_count += 1;
            } else if matches!(
                ch,
                '{' | '}' | '<' | '>' | '=' | ';' | '$' | '\\' | '|' | '~' | '^' | '@' | '#'
                    | '%' | '_' | '*' | '`'
            ) {
                code_sym_count += 1;
            } else if ch == '[' || ch == ']' {
                leftover_brackets += 1;
            }
        }
    }

    if letter_count < 12 || total_non_ws == 0 {
        return None;
    }

    if code_sym_count * 100 > total_non_ws * 8
        || leftover_brackets * 100 > total_non_ws * 10
        || letter_count * 100 < total_non_ws * 58
    {
        return None;
    }

    let out_text = content_lines.join("\n").trim().to_string();
    Some((out_text, saw_any_time_tag && synced_valid_count >= 2))
}

fn is_lrc_metadata_header(line: &str) -> bool {
    if !line.starts_with('[') || !line.ends_with(']') {
        return false;
    }
    let inner = &line[1..line.len() - 1];
    if let Some((k, _)) = inner.split_once(':') {
        let key = k.trim().to_ascii_lowercase();
        matches!(
            key.as_str(),
            "ti" | "ar" | "al" | "au" | "by" | "offset" | "re" | "ve" | "length" | "id" | "tool" | "la"
        )
    } else {
        false
    }
}

fn strip_valid_lrc_timestamps(line: &str) -> (String, bool) {
    let mut rest = line;
    let mut found = false;
    while let Some( after_open ) = rest.strip_prefix('[') {
        if let Some((tag, remainder)) = after_open.split_once(']') {
            if is_valid_mm_ss_tag(tag) {
                found = true;
                rest = remainder.trim_start();
                continue;
            }
        }
        break;
    }
    (rest.trim().to_string(), found)
}

fn is_valid_mm_ss_tag(tag: &str) -> bool {
    let Some((mm_str, sec_part)) = tag.split_once(':') else {
        return false;
    };
    if mm_str.is_empty() || mm_str.len() > 3 || !mm_str.chars().all(|c| c.is_ascii_digit()) {
        return false;
    }
    let Ok(mm) = mm_str.parse::<u32>() else {
        return false;
    };
    if mm > 120 {
        return false;
    }
    let (ss_str, frac_opt) = if let Some((s, f)) = sec_part.split_once('.') {
        (s, Some(f))
    } else if let Some((s, f)) = sec_part.split_once(':') {
        (s, Some(f))
    } else {
        (sec_part, None)
    };
    if ss_str.len() != 2 || !ss_str.chars().all(|c| c.is_ascii_digit()) {
        return false;
    }
    let Ok(ss) = ss_str.parse::<u32>() else {
        return false;
    };
    if ss >= 60 {
        return false;
    }
    if let Some(frac) = frac_opt {
        if frac.is_empty() || frac.len() > 3 || !frac.chars().all(|c| c.is_ascii_digit()) {
            return false;
        }
    }
    true
}

pub fn probe_audio_file(
    path: &Path,
    artwork_cache_dir: &Path,
    existing_added_at_ms: Option<u64>,
) -> Option<TrackMetadata> {
    if !path.is_file() || !is_supported_audio_file(path) {
        return None;
    }

    let meta = fs::metadata(path).ok()?;
    let size_bytes = meta.len();
    let modified_ms = meta
        .modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0);

    let normalized_path = normalize_path_str(path);
    let id = fnv1a_hex(&normalized_path.to_ascii_lowercase());
    let file_name = path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("Unknown.mp3")
        .to_string();
    let folder_path = path
        .parent()
        .map(normalize_path_str)
        .unwrap_or_default();
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("mp3")
        .to_ascii_uppercase();

    let mut raw = RawTags::default();
    if let Ok(mut file) = File::open(path) {
        dispatch_container_probe(&mut file, size_bytes, &ext, &mut raw);
    }

    let stem = path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("Untitled")
        .trim();

    let (fallback_artist, fallback_title) = split_artist_title_from_stem(stem);

    let title = clean_non_empty(raw.title).unwrap_or(fallback_title);
    let artist = clean_non_empty(raw.artist)
        .or(fallback_artist)
        .unwrap_or_else(|| "Unknown Artist".to_string());
    let album = clean_non_empty(raw.album).unwrap_or_else(|| "Unknown Album".to_string());
    let album_artist = clean_non_empty(raw.album_artist).unwrap_or_else(|| artist.clone());
    let genre = clean_non_empty(raw.genre).unwrap_or_else(|| "Uncategorized".to_string());

    let artwork_path = raw
        .artwork_bytes
        .as_deref()
        .and_then(|bytes| write_cached_artwork(artwork_cache_dir, bytes))
        .or_else(|| find_folder_cover_image(path));

    let has_local_lyrics = load_valid_sidecar_lyrics(path).is_some()
        || raw
            .embedded_lyrics
            .as_deref()
            .and_then(sanitize_and_validate_lyrics)
            .is_some();

    let duration_sec = raw
        .duration_sec
        .filter(|d| d.is_finite() && *d >= 0.0)
        .unwrap_or(0.0);

    Some(TrackMetadata {
        id,
        path: normalized_path,
        file_name,
        folder_path,
        title,
        artist,
        album,
        album_artist,
        genre,
        track_number: raw.track_number,
        year: raw.year,
        duration_sec,
        format: ext,
        size_bytes,
        modified_ms,
        added_at_ms: existing_added_at_ms.unwrap_or_else(now_unix_ms),
        artwork_path,
        has_local_lyrics,
        lyrics_schema_v: 3,
    })
}

pub fn load_lyrics_for_track(path: &Path) -> LyricsPayload {
    let track_path = normalize_path_str(path);
    if let Some((cleaned, kind, is_synced)) = load_valid_sidecar_lyrics(path) {
        return LyricsPayload {
            track_path,
            source: kind.to_string(),
            is_synced,
            raw_text: cleaned,
        };
    }

    if let Ok(meta) = fs::metadata(path) {
        if let Ok(mut file) = File::open(path) {
            let ext = path
                .extension()
                .and_then(|e| e.to_str())
                .unwrap_or("")
                .to_ascii_uppercase();
            let mut raw = RawTags::default();
            dispatch_container_probe(&mut file, meta.len(), &ext, &mut raw);
            if let Some(raw_embedded) = clean_non_empty(raw.embedded_lyrics) {
                if let Some((cleaned, is_synced)) = sanitize_and_validate_lyrics(&raw_embedded) {
                    return LyricsPayload {
                        track_path,
                        source: "embedded".to_string(),
                        is_synced,
                        raw_text: cleaned,
                    };
                }
            }
        }
    }

    LyricsPayload {
        track_path,
        source: "none".to_string(),
        is_synced: false,
        raw_text: String::new(),
    }
}

fn clean_non_empty(val: Option<String>) -> Option<String> {
    val.map(|s| s.replace('\0', "").trim().to_string())
        .filter(|s| !s.is_empty())
}

fn split_artist_title_from_stem(stem: &str) -> (Option<String>, String) {
    if let Some((left, right)) = stem.split_once(" - ") {
        let l = left.trim();
        let r = right.trim();
        if !l.is_empty() && !r.is_empty() {
            // Strip leading track numbers like "01. Artist" -> handled if numeric only
            if l.chars().all(|c| c.is_ascii_digit() || c == '.') {
                return (None, r.to_string());
            }
            return (Some(l.to_string()), r.to_string());
        }
    }
    (None, stem.to_string())
}

fn parse_leading_u32(text: &str) -> Option<u32> {
    let prefix: String = text
        .trim()
        .chars()
        .take_while(|c| c.is_ascii_digit())
        .collect();
    prefix.parse::<u32>().ok().filter(|n| *n > 0)
}

// ======================= ID3v2 / ID3v1 / MP3 =======================

fn synchsafe_to_u32(b: &[u8]) -> u32 {
    if b.len() < 4 {
        return 0;
    }
    ((b[0] as u32 & 0x7F) << 21)
        | ((b[1] as u32 & 0x7F) << 14)
        | ((b[2] as u32 & 0x7F) << 7)
        | (b[3] as u32 & 0x7F)
}

fn decode_id3_text(data: &[u8]) -> String {
    if data.is_empty() {
        return String::new();
    }
    let encoding = data[0];
    let body = &data[1..];
    match encoding {
        0 => body.iter().map(|&b| b as char).collect::<String>(),
        1 => decode_utf16_with_bom(body),
        2 => decode_utf16_be(body),
        3 => String::from_utf8_lossy(body).to_string(),
        _ => String::from_utf8_lossy(data).to_string(),
    }
    .trim_matches('\0')
    .trim()
    .to_string()
}

fn decode_utf16_with_bom(bytes: &[u8]) -> String {
    if bytes.len() < 2 {
        return String::new();
    }
    let (is_le, start) = if bytes[0] == 0xFF && bytes[1] == 0xFE {
        (true, 2)
    } else if bytes[0] == 0xFE && bytes[1] == 0xFF {
        (false, 2)
    } else {
        (true, 0)
    };
    let units: Vec<u16> = bytes[start..]
        .chunks_exact(2)
        .map(|c| {
            if is_le {
                u16::from_le_bytes([c[0], c[1]])
            } else {
                u16::from_be_bytes([c[0], c[1]])
            }
        })
        .take_while(|&u| u != 0)
        .collect();
    String::from_utf16_lossy(&units)
}

fn decode_utf16_be(bytes: &[u8]) -> String {
    let units: Vec<u16> = bytes
        .chunks_exact(2)
        .map(|c| u16::from_be_bytes([c[0], c[1]]))
        .take_while(|&u| u != 0)
        .collect();
    String::from_utf16_lossy(&units)
}

fn parse_id3v2_block(buf: &[u8], out: &mut RawTags) {
    if buf.len() < 10 || &buf[0..3] != b"ID3" {
        return;
    }
    let version = buf[3];
    let flags = buf[5];
    let tag_size = synchsafe_to_u32(&buf[6..10]) as usize;
    let end = (10 + tag_size).min(buf.len());
    let mut pos = 10usize;

    // Skip extended header if present
    if (flags & 0x40) != 0 && pos + 4 <= end {
        let ext_size = if version == 4 {
            synchsafe_to_u32(&buf[pos..pos + 4]) as usize
        } else {
            u32::from_be_bytes([buf[pos], buf[pos + 1], buf[pos + 2], buf[pos + 3]]) as usize
        };
        pos = pos.saturating_add(ext_size.max(4));
    }

    while pos < end {
        if version == 2 {
            if pos + 6 > end {
                break;
            }
            let id = &buf[pos..pos + 3];
            if id == [0, 0, 0] {
                break;
            }
            let fsize =
                ((buf[pos + 3] as usize) << 16) | ((buf[pos + 4] as usize) << 8) | (buf[pos + 5] as usize);
            pos += 6;
            if fsize == 0 || pos + fsize > end {
                break;
            }
            let fdata = &buf[pos..pos + fsize];
            pos += fsize;
            match id {
                b"TT2" => out.title = clean_non_empty(Some(decode_id3_text(fdata))),
                b"TP1" => out.artist = clean_non_empty(Some(decode_id3_text(fdata))),
                b"TAL" => out.album = clean_non_empty(Some(decode_id3_text(fdata))),
                b"TP2" => out.album_artist = clean_non_empty(Some(decode_id3_text(fdata))),
                b"TCO" => out.genre = normalize_genre(&decode_id3_text(fdata)),
                b"TRK" => out.track_number = parse_leading_u32(&decode_id3_text(fdata)),
                b"TYE" => out.year = parse_leading_u32(&decode_id3_text(fdata)),
                b"PIC" => {
                    if out.artwork_bytes.is_none() {
                        out.artwork_bytes = extract_pic_v22(fdata);
                    }
                }
                _ => {}
            }
        } else {
            if pos + 10 > end {
                break;
            }
            let id = &buf[pos..pos + 4];
            if id == [0, 0, 0, 0] {
                break;
            }
            let fsize = if version == 4 {
                synchsafe_to_u32(&buf[pos + 4..pos + 8]) as usize
            } else {
                u32::from_be_bytes([buf[pos + 4], buf[pos + 5], buf[pos + 6], buf[pos + 7]])
                    as usize
            };
            let fflags = u16::from_be_bytes([buf[pos + 8], buf[pos + 9]]);
            pos += 10;
            if fsize == 0 || pos + fsize > end {
                break;
            }
            let mut fdata_owned: Option<Vec<u8>> = None;
            let mut fdata = &buf[pos..pos + fsize];
            pos += fsize;

            // Skip compressed or encrypted binary frames so we never decode zlib/cipher bytes as text
            let is_compressed_or_encrypted = if version == 4 {
                (fflags & 0x000C) != 0
            } else {
                (fflags & 0x00C0) != 0
            };
            if is_compressed_or_encrypted {
                continue;
            }

            // Data length indicator flag in v2.4
            if version == 4 && (fflags & 0x0001) != 0 && fdata.len() >= 4 {
                fdata = &fdata[4..];
            }

            // Unsynchronisation flag (tag-level 0x80 or v2.4 frame-level 0x0002): 0xFF 0x00 -> 0xFF
            if (flags & 0x80) != 0 || (version == 4 && (fflags & 0x0002) != 0) {
                let mut deunsync = Vec::with_capacity(fdata.len());
                let mut idx = 0usize;
                while idx < fdata.len() {
                    deunsync.push(fdata[idx]);
                    if fdata[idx] == 0xFF && idx + 1 < fdata.len() && fdata[idx + 1] == 0x00 {
                        idx += 2;
                    } else {
                        idx += 1;
                    }
                }
                fdata_owned = Some(deunsync);
            }
            if let Some(ref owned) = fdata_owned {
                fdata = owned.as_slice();
            }

            match id {
                b"TIT2" => out.title = clean_non_empty(Some(decode_id3_text(fdata))),
                b"TPE1" => out.artist = clean_non_empty(Some(decode_id3_text(fdata))),
                b"TALB" => out.album = clean_non_empty(Some(decode_id3_text(fdata))),
                b"TPE2" => out.album_artist = clean_non_empty(Some(decode_id3_text(fdata))),
                b"TCON" => out.genre = normalize_genre(&decode_id3_text(fdata)),
                b"TRCK" => out.track_number = parse_leading_u32(&decode_id3_text(fdata)),
                b"TYER" | b"TDRC" => {
                    if out.year.is_none() {
                        out.year = parse_leading_u32(&decode_id3_text(fdata));
                    }
                }
                b"TLEN" => {
                    if let Ok(ms) = decode_id3_text(fdata).trim().parse::<f64>() {
                        if ms > 0.0 {
                            out.duration_sec = Some(ms / 1000.0);
                        }
                    }
                }
                b"USLT" => {
                    if out.embedded_lyrics.is_none() {
                        out.embedded_lyrics = extract_uslt_text(fdata);
                    }
                }
                b"APIC" => {
                    if out.artwork_bytes.is_none() {
                        out.artwork_bytes = extract_apic_image(fdata);
                    }
                }
                _ => {}
            }
        }
    }
}

fn extract_apic_image(fdata: &[u8]) -> Option<Vec<u8>> {
    if fdata.len() < 12 {
        return None;
    }
    let enc = fdata[0];
    let mut i = 1usize;
    // Skip null-terminated MIME string
    while i < fdata.len() && fdata[i] != 0 {
        i += 1;
    }
    i += 1; // past null
    if i >= fdata.len() {
        return None;
    }
    i += 1; // picture type byte
    // Skip null-terminated description
    if enc == 1 || enc == 2 {
        while i + 1 < fdata.len() {
            if fdata[i] == 0 && fdata[i + 1] == 0 {
                i += 2;
                break;
            }
            i += 2;
        }
    } else {
        while i < fdata.len() && fdata[i] != 0 {
            i += 1;
        }
        i += 1;
    }
    if i < fdata.len() && detect_image_ext(&fdata[i..]).is_some() {
        return Some(fdata[i..].to_vec());
    }
    // Fallback scan for JPEG/PNG signature inside APIC frame
    find_embedded_image_slice(fdata).map(|s| s.to_vec())
}

fn extract_pic_v22(fdata: &[u8]) -> Option<Vec<u8>> {
    find_embedded_image_slice(fdata).map(|s| s.to_vec())
}

fn find_embedded_image_slice(data: &[u8]) -> Option<&[u8]> {
    for idx in 0..data.len().min(256) {
        if detect_image_ext(&data[idx..]).is_some() {
            return Some(&data[idx..]);
        }
    }
    None
}

fn extract_uslt_text(fdata: &[u8]) -> Option<String> {
    if fdata.len() < 5 {
        return None;
    }
    let enc = fdata[0];
    let mut i = 4usize; // 1 enc + 3 lang
    let mut inherited_be = false;

    if enc == 1 || enc == 2 {
        if enc == 1 && i + 1 < fdata.len() {
            if fdata[i] == 0xFE && fdata[i + 1] == 0xFF {
                inherited_be = true;
            }
        } else if enc == 2 {
            inherited_be = true;
        }
        while i + 1 < fdata.len() {
            if fdata[i] == 0 && fdata[i + 1] == 0 {
                i += 2;
                break;
            }
            i += 2;
        }
    } else {
        while i < fdata.len() && fdata[i] != 0 {
            i += 1;
        }
        i += 1;
    }
    if i >= fdata.len() {
        return None;
    }
    let body = &fdata[i..];
    // Preserve BOM endianness if second UTF-16 string omitted its own BOM
    if enc == 1
        && inherited_be
        && body.len() >= 2
        && !(body[0] == 0xFF && body[1] == 0xFE)
        && !(body[0] == 0xFE && body[1] == 0xFF)
    {
        return clean_non_empty(Some(decode_utf16_be(body)));
    }
    let mut fake = Vec::with_capacity(1 + body.len());
    fake.push(enc);
    fake.extend_from_slice(body);
    clean_non_empty(Some(decode_id3_text(&fake)))
}

fn parse_mp3_file(file: &mut File, total_size: u64, out: &mut RawTags) {
    let mut header = [0u8; 10];
    let mut audio_offset = 0u64;

    if file.seek(SeekFrom::Start(0)).is_ok() && file.read_exact(&mut header).is_ok() {
        if &header[0..3] == b"ID3" {
            let tag_size = synchsafe_to_u32(&header[6..10]) as usize;
            let read_len = (10 + tag_size).min(12 * 1024 * 1024); // cap 12MB tag read
            let mut buf = vec![0u8; read_len];
            if file.seek(SeekFrom::Start(0)).is_ok() && file.read_exact(&mut buf).is_ok() {
                parse_id3v2_block(&buf, out);
            }
            audio_offset = (10 + tag_size) as u64;
        }
    }

    // ID3v1 fallback at last 128 bytes
    if total_size >= 128 {
        let mut v1 = [0u8; 128];
        if file.seek(SeekFrom::End(-128)).is_ok() && file.read_exact(&mut v1).is_ok() {
            if &v1[0..3] == b"TAG" {
                if out.title.is_none() {
                    out.title = clean_non_empty(Some(String::from_utf8_lossy(&v1[3..33]).to_string()));
                }
                if out.artist.is_none() {
                    out.artist = clean_non_empty(Some(String::from_utf8_lossy(&v1[33..63]).to_string()));
                }
                if out.album.is_none() {
                    out.album = clean_non_empty(Some(String::from_utf8_lossy(&v1[63..93]).to_string()));
                }
                if out.year.is_none() {
                    out.year = parse_leading_u32(&String::from_utf8_lossy(&v1[93..97]));
                }
                if out.genre.is_none() {
                    out.genre = id3v1_genre_name(v1[127]).map(|s| s.to_string());
                }
            }
        }
    }

    // Duration estimation from MPEG frame + Xing/Info/VBRI if TLEN wasn't provided
    if out.duration_sec.is_none() && audio_offset < total_size {
        if file.seek(SeekFrom::Start(audio_offset)).is_ok() {
            let mut probe_buf = vec![0u8; 16384.min((total_size - audio_offset) as usize)];
            if let Ok(n) = file.read(&mut probe_buf) {
                let audio_bytes = total_size.saturating_sub(audio_offset);
                out.duration_sec = estimate_mpeg_duration(&probe_buf[..n], audio_bytes);
            }
        }
    }
}

fn estimate_mpeg_duration(buf: &[u8], audio_bytes: u64) -> Option<f64> {
    for i in 0..buf.len().saturating_sub(4) {
        if buf[i] == 0xFF && (buf[i + 1] & 0xE0) == 0xE0 {
            let b1 = buf[i + 1];
            let b2 = buf[i + 2];
            let version_id = (b1 >> 3) & 0x03;
            let layer = (b1 >> 1) & 0x03;
            let bitrate_idx = (b2 >> 4) & 0x0F;
            let sr_idx = (b2 >> 2) & 0x03;

            if version_id == 1 || layer != 1 || bitrate_idx == 0 || bitrate_idx == 15 || sr_idx == 3 {
                continue; // Focus on Layer III valid frames
            }

            let sample_rate: u32 = match (version_id, sr_idx) {
                (3, 0) => 44100,
                (3, 1) => 48000,
                (3, 2) => 32000,
                (2, 0) => 22050,
                (2, 1) => 24000,
                (2, 2) => 16000,
                (0, 0) => 11025,
                (0, 1) => 12000,
                (0, 2) => 8000,
                _ => continue,
            };

            let bitrate_kbps: u32 = if version_id == 3 {
                [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0]
                    [bitrate_idx as usize]
            } else {
                [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0]
                    [bitrate_idx as usize]
            };

            if bitrate_kbps == 0 {
                continue;
            }

            let samples_per_frame: u32 = if version_id == 3 { 1152 } else { 576 };

            // Check for Xing / Info VBR header inside first frame
            let window_end = (i + 200).min(buf.len());
            let frame_slice = &buf[i..window_end];
            for k in 4..frame_slice.len().saturating_sub(12) {
                let tag = &frame_slice[k..k + 4];
                if tag == b"Xing" || tag == b"Info" {
                    let flags = u32::from_be_bytes([
                        frame_slice[k + 4],
                        frame_slice[k + 5],
                        frame_slice[k + 6],
                        frame_slice[k + 7],
                    ]);
                    if (flags & 0x01) != 0 && k + 12 <= frame_slice.len() {
                        let total_frames = u32::from_be_bytes([
                            frame_slice[k + 8],
                            frame_slice[k + 9],
                            frame_slice[k + 10],
                            frame_slice[k + 11],
                        ]);
                        if total_frames > 0 {
                            return Some(
                                (total_frames as f64 * samples_per_frame as f64)
                                    / sample_rate as f64,
                            );
                        }
                    }
                } else if tag == b"VBRI" && k + 18 <= frame_slice.len() {
                    let total_frames = u32::from_be_bytes([
                        frame_slice[k + 14],
                        frame_slice[k + 15],
                        frame_slice[k + 16],
                        frame_slice[k + 17],
                    ]);
                    if total_frames > 0 {
                        return Some(
                            (total_frames as f64 * samples_per_frame as f64) / sample_rate as f64,
                        );
                    }
                }
            }

            // CBR calculation
            return Some((audio_bytes as f64 * 8.0) / (bitrate_kbps as f64 * 1000.0));
        }
    }
    None
}

// ======================= FLAC =======================

fn parse_flac_file(file: &mut File, out: &mut RawTags) {
    if file.seek(SeekFrom::Start(0)).is_err() {
        return;
    }
    let mut start_offset = 0u64;
    let mut head10 = [0u8; 10];
    if file.read_exact(&mut head10).is_err() {
        return;
    }
    // Some taggers prepend an ID3v2 tag before the fLaC stream marker
    if &head10[0..3] == b"ID3" {
        let tag_size = synchsafe_to_u32(&head10[6..10]) as usize;
        let total_id3 = (10 + tag_size).min(12 * 1024 * 1024);
        let mut id3_buf = vec![0u8; total_id3];
        if file.seek(SeekFrom::Start(0)).is_ok() && file.read_exact(&mut id3_buf).is_ok() {
            parse_id3v2_block(&id3_buf, out);
        }
        start_offset = (10 + tag_size) as u64;
    }

    let mut magic = [0u8; 4];
    if file.seek(SeekFrom::Start(start_offset)).is_err() || file.read_exact(&mut magic).is_err() {
        return;
    }
    if &magic != b"fLaC" {
        return;
    }

    let mut found_front_cover = false;
    loop {
        let mut block_hdr = [0u8; 4];
        if file.read_exact(&mut block_hdr).is_err() {
            break;
        }
        let is_last = (block_hdr[0] & 0x80) != 0;
        let block_type = block_hdr[0] & 0x7F;
        let len = ((block_hdr[1] as usize) << 16)
            | ((block_hdr[2] as usize) << 8)
            | (block_hdr[3] as usize);

        if len > 16 * 1024 * 1024 {
            let _ = file.seek(SeekFrom::Current(len as i64));
        } else {
            let mut data = vec![0u8; len];
            if file.read_exact(&mut data).is_err() {
                break;
            }
            match block_type {
                0 if data.len() >= 18 => {
                    // STREAMINFO: bytes 10..18 hold sample_rate (20b), channels (3b), bps (5b), total_samples (36b)
                    let sr = ((data[10] as u32) << 12)
                        | ((data[11] as u32) << 4)
                        | ((data[12] as u32) >> 4);
                    let total_samples = (((data[13] & 0x0F) as u64) << 32)
                        | ((data[14] as u64) << 24)
                        | ((data[15] as u64) << 16)
                        | ((data[16] as u64) << 8)
                        | (data[17] as u64);
                    if sr > 0 && total_samples > 0 {
                        out.duration_sec = Some(total_samples as f64 / sr as f64);
                    }
                }
                4 => parse_vorbis_comments(&data, out),
                6 => {
                    if let Some((pic_type, img_bytes)) = parse_flac_picture_block_typed(&data) {
                        if out.artwork_bytes.is_none() || (!found_front_cover && pic_type == 3) {
                            if pic_type == 3 {
                                found_front_cover = true;
                            }
                            out.artwork_bytes = Some(img_bytes);
                        }
                    }
                }
                _ => {}
            }
        }

        if is_last {
            break;
        }
    }
}

fn decode_flexible_base64(raw: &str) -> Option<Vec<u8>> {
    let cleaned: String = raw.chars().filter(|c| !c.is_ascii_whitespace()).collect();
    if cleaned.is_empty() {
        return None;
    }
    base64::engine::general_purpose::STANDARD
        .decode(&cleaned)
        .or_else(|_| {
            base64::engine::general_purpose::STANDARD_NO_PAD.decode(cleaned.trim_end_matches('='))
        })
        .or_else(|_| {
            base64::engine::general_purpose::URL_SAFE_NO_PAD.decode(cleaned.trim_end_matches('='))
        })
        .ok()
}

fn parse_vorbis_comments(data: &[u8], out: &mut RawTags) {
    if data.len() < 8 {
        return;
    }
    let vendor_len = u32::from_le_bytes([data[0], data[1], data[2], data[3]]) as usize;
    let mut pos = 4usize.saturating_add(vendor_len);
    if pos + 4 > data.len() {
        return;
    }
    let count = u32::from_le_bytes([data[pos], data[pos + 1], data[pos + 2], data[pos + 3]]) as usize;
    pos += 4;

    let mut artists: Vec<String> = Vec::new();
    let mut performer_fallback: Option<String> = None;
    let mut found_front_cover = false;

    for _ in 0..count.min(512) {
        if pos + 4 > data.len() {
            break;
        }
        let clen =
            u32::from_le_bytes([data[pos], data[pos + 1], data[pos + 2], data[pos + 3]]) as usize;
        pos += 4;
        if pos + clen > data.len() {
            break;
        }
        let s = String::from_utf8_lossy(&data[pos..pos + clen]);
        pos += clen;
        if let Some((k, v)) = s.split_once('=') {
            let key = k.trim().to_ascii_uppercase();
            let val = v.trim().to_string();
            match key.as_str() {
                "TITLE" => {
                    if let Some(clean) = clean_non_empty(Some(val)) {
                        out.title = Some(clean);
                    }
                }
                "ARTIST" => {
                    if let Some(clean) = clean_non_empty(Some(val)) {
                        if !artists.iter().any(|a| a.eq_ignore_ascii_case(&clean)) {
                            artists.push(clean);
                        }
                    }
                }
                "PERFORMER" | "AUTHOR" => {
                    if performer_fallback.is_none() {
                        performer_fallback = clean_non_empty(Some(val));
                    }
                }
                "ALBUM" => {
                    if let Some(clean) = clean_non_empty(Some(val)) {
                        out.album = Some(clean);
                    }
                }
                "ALBUMARTIST" | "ALBUM ARTIST" | "ALBUM_ARTIST" => {
                    if let Some(clean) = clean_non_empty(Some(val)) {
                        out.album_artist = Some(clean);
                    }
                }
                "GENRE" => {
                    if let Some(g) = normalize_genre(&val) {
                        out.genre = Some(g);
                    }
                }
                "TRACKNUMBER" | "TRACK" => {
                    if let Some(tn) = parse_leading_u32(&val) {
                        out.track_number = Some(tn);
                    }
                }
                "DATE" | "YEAR" | "ORIGINALDATE" => {
                    if out.year.is_none() {
                        out.year = parse_leading_u32(&val);
                    }
                }
                "LYRICS" | "UNSYNCEDLYRICS" => {
                    if out.embedded_lyrics.is_none() {
                        out.embedded_lyrics = clean_non_empty(Some(val));
                    }
                }
                "METADATA_BLOCK_PICTURE" => {
                    if !found_front_cover {
                        if let Some(decoded) = decode_flexible_base64(&val) {
                            if let Some((pic_type, img_bytes)) =
                                parse_flac_picture_block_typed(&decoded)
                            {
                                if out.artwork_bytes.is_none() || pic_type == 3 {
                                    if pic_type == 3 {
                                        found_front_cover = true;
                                    }
                                    out.artwork_bytes = Some(img_bytes);
                                }
                            }
                        }
                    }
                }
                "COVERART" => {
                    if out.artwork_bytes.is_none() {
                        if let Some(decoded) = decode_flexible_base64(&val) {
                            if detect_image_ext(&decoded).is_some() {
                                out.artwork_bytes = Some(decoded);
                            } else if let Some(slice) = find_embedded_image_slice(&decoded) {
                                out.artwork_bytes = Some(slice.to_vec());
                            }
                        }
                    }
                }
                _ => {}
            }
        }
    }

    if !artists.is_empty() {
        out.artist = Some(artists.join(", "));
    } else if out.artist.is_none() {
        out.artist = performer_fallback;
    }
}

fn parse_flac_picture_block_typed(data: &[u8]) -> Option<(u32, Vec<u8>)> {
    if data.len() < 32 {
        return find_embedded_image_slice(data).map(|s| (0, s.to_vec()));
    }
    let pic_type = u32::from_be_bytes([data[0], data[1], data[2], data[3]]);
    let mut pos = 4usize;
    let mime_len =
        u32::from_be_bytes([data[pos], data[pos + 1], data[pos + 2], data[pos + 3]]) as usize;
    pos = pos.saturating_add(4 + mime_len);
    if pos + 4 <= data.len() {
        let desc_len =
            u32::from_be_bytes([data[pos], data[pos + 1], data[pos + 2], data[pos + 3]]) as usize;
        pos = pos.saturating_add(4 + desc_len + 16); // width, height, depth, colors
        if pos + 4 <= data.len() {
            let img_len =
                u32::from_be_bytes([data[pos], data[pos + 1], data[pos + 2], data[pos + 3]])
                    as usize;
            pos += 4;
            if img_len > 0 && pos + img_len <= data.len() {
                let candidate = &data[pos..pos + img_len];
                if detect_image_ext(candidate).is_some() {
                    return Some((pic_type, candidate.to_vec()));
                }
            }
        }
    }
    // Graceful fallback scan for JPEG/PNG/WebP header inside picture payload
    find_embedded_image_slice(data).map(|s| (pic_type, s.to_vec()))
}

// ======================= WAV (RIFF / WAVE) =======================

fn parse_wav_file(file: &mut File, out: &mut RawTags) {
    let mut riff = [0u8; 12];
    if file.seek(SeekFrom::Start(0)).is_err() || file.read_exact(&mut riff).is_err() {
        return;
    }
    if &riff[0..4] != b"RIFF" || &riff[8..12] != b"WAVE" {
        return;
    }

    let mut byte_rate: u32 = 0;
    let mut data_bytes: u64 = 0;

    loop {
        let mut chdr = [0u8; 8];
        if file.read_exact(&mut chdr).is_err() {
            break;
        }
        let cid = &chdr[0..4];
        let csize = u32::from_le_bytes([chdr[4], chdr[5], chdr[6], chdr[7]]) as u64;
        let next_pos = file
            .stream_position()
            .unwrap_or(0)
            .saturating_add(csize + (csize % 2));

        match cid {
            b"fmt " if csize >= 16 => {
                let mut fmt = [0u8; 16];
                if file.read_exact(&mut fmt).is_ok() {
                    byte_rate = u32::from_le_bytes([fmt[8], fmt[9], fmt[10], fmt[11]]);
                }
            }
            b"data" => {
                data_bytes = csize;
            }
            b"LIST" if csize >= 4 && csize <= 512 * 1024 => {
                let mut buf = vec![0u8; csize as usize];
                if file.read_exact(&mut buf).is_ok() && &buf[0..4] == b"INFO" {
                    let mut p = 4usize;
                    while p + 8 <= buf.len() {
                        let sub_id = &buf[p..p + 4];
                        let sub_len =
                            u32::from_le_bytes([buf[p + 4], buf[p + 5], buf[p + 6], buf[p + 7]])
                                as usize;
                        p += 8;
                        if p + sub_len > buf.len() {
                            break;
                        }
                        let txt = String::from_utf8_lossy(&buf[p..p + sub_len])
                            .trim_matches('\0')
                            .trim()
                            .to_string();
                        p += sub_len + (sub_len % 2);
                        match sub_id {
                            b"INAM" => out.title = clean_non_empty(Some(txt)),
                            b"IART" => out.artist = clean_non_empty(Some(txt)),
                            b"IPRD" => out.album = clean_non_empty(Some(txt)),
                            b"IGNR" => out.genre = normalize_genre(&txt),
                            b"ITRK" => out.track_number = parse_leading_u32(&txt),
                            b"ICRD" => out.year = parse_leading_u32(&txt),
                            _ => {}
                        }
                    }
                }
            }
            b"id3 " | b"ID3 " if csize <= 12 * 1024 * 1024 => {
                let mut buf = vec![0u8; csize as usize];
                if file.read_exact(&mut buf).is_ok() {
                    parse_id3v2_block(&buf, out);
                }
            }
            _ => {}
        }

        if file.seek(SeekFrom::Start(next_pos)).is_err() {
            break;
        }
    }

    if byte_rate > 0 && data_bytes > 0 {
        out.duration_sec = Some(data_bytes as f64 / byte_rate as f64);
    }
}

// ======================= MP4 / M4A (ISO BMFF / iTunes ilst) =======================

fn parse_mp4_file(file: &mut File, total_size: u64, out: &mut RawTags) {
    let mut pos = 0u64;
    while pos + 8 <= total_size {
        if file.seek(SeekFrom::Start(pos)).is_err() {
            break;
        }
        let mut hdr = [0u8; 8];
        if file.read_exact(&mut hdr).is_err() {
            break;
        }
        let mut box_size = u32::from_be_bytes([hdr[0], hdr[1], hdr[2], hdr[3]]) as u64;
        let box_type = [hdr[4], hdr[5], hdr[6], hdr[7]];
        let mut hdr_len = 8u64;

        if box_size == 1 {
            let mut ext = [0u8; 8];
            if file.read_exact(&mut ext).is_err() {
                break;
            }
            box_size = u64::from_be_bytes(ext);
            hdr_len = 16;
        } else if box_size == 0 {
            box_size = total_size - pos;
        }

        if box_size < hdr_len || pos + box_size > total_size {
            break;
        }

        if &box_type == b"moov" {
            let payload_len = (box_size - hdr_len).min(16 * 1024 * 1024) as usize;
            let mut moov_buf = vec![0u8; payload_len];
            if file.read_exact(&mut moov_buf).is_ok() {
                parse_mp4_container(&moov_buf, out);
            }
            break;
        }

        pos += box_size;
    }
}

fn parse_mp4_container(buf: &[u8], out: &mut RawTags) {
    let mut pos = 0usize;
    while pos + 8 <= buf.len() {
        let bsize = u32::from_be_bytes([buf[pos], buf[pos + 1], buf[pos + 2], buf[pos + 3]]) as usize;
        let btype = &buf[pos + 4..pos + 8];
        if bsize < 8 || pos + bsize > buf.len() {
            break;
        }
        let body = &buf[pos + 8..pos + bsize];

        match btype {
            b"mvhd" if body.len() >= 20 => {
                let version = body[0];
                if version == 0 && body.len() >= 20 {
                    let timescale = u32::from_be_bytes([body[12], body[13], body[14], body[15]]);
                    let duration = u32::from_be_bytes([body[16], body[17], body[18], body[19]]);
                    if timescale > 0 {
                        out.duration_sec = Some(duration as f64 / timescale as f64);
                    }
                } else if version == 1 && body.len() >= 32 {
                    let timescale = u32::from_be_bytes([body[20], body[21], body[22], body[23]]);
                    let duration = u64::from_be_bytes([
                        body[24], body[25], body[26], body[27], body[28], body[29], body[30],
                        body[31],
                    ]);
                    if timescale > 0 {
                        out.duration_sec = Some(duration as f64 / timescale as f64);
                    }
                }
            }
            b"udta" => parse_mp4_container(body, out),
            b"meta" if body.len() > 4 => parse_mp4_container(&body[4..], out),
            b"ilst" => parse_mp4_ilst(body, out),
            _ => {}
        }

        pos += bsize;
    }
}

fn parse_mp4_ilst(buf: &[u8], out: &mut RawTags) {
    let mut pos = 0usize;
    while pos + 8 <= buf.len() {
        let bsize = u32::from_be_bytes([buf[pos], buf[pos + 1], buf[pos + 2], buf[pos + 3]]) as usize;
        let btype = &buf[pos + 4..pos + 8];
        if bsize < 8 || pos + bsize > buf.len() {
            break;
        }
        let item_body = &buf[pos + 8..pos + bsize];
        if let Some(data_payload) = extract_mp4_data_atom(item_body) {
            match btype {
                b"\xa9nam" => out.title = clean_non_empty(Some(String::from_utf8_lossy(data_payload).to_string())),
                b"\xa9ART" => out.artist = clean_non_empty(Some(String::from_utf8_lossy(data_payload).to_string())),
                b"\xa9alb" => out.album = clean_non_empty(Some(String::from_utf8_lossy(data_payload).to_string())),
                b"aART" => out.album_artist = clean_non_empty(Some(String::from_utf8_lossy(data_payload).to_string())),
                b"\xa9gen" => out.genre = normalize_genre(&String::from_utf8_lossy(data_payload)),
                b"gnre" if data_payload.len() >= 2 => {
                    let idx = u16::from_be_bytes([data_payload[0], data_payload[1]]);
                    if idx > 0 {
                        out.genre = id3v1_genre_name((idx - 1) as u8).map(|s| s.to_string());
                    }
                }
                b"trkn" if data_payload.len() >= 4 => {
                    let trk = u16::from_be_bytes([data_payload[2], data_payload[3]]) as u32;
                    if trk > 0 {
                        out.track_number = Some(trk);
                    }
                }
                b"\xa9day" => out.year = parse_leading_u32(&String::from_utf8_lossy(data_payload)),
                b"\xa9lyr" => out.embedded_lyrics = clean_non_empty(Some(String::from_utf8_lossy(data_payload).to_string())),
                b"covr" => {
                    if out.artwork_bytes.is_none() && detect_image_ext(data_payload).is_some() {
                        out.artwork_bytes = Some(data_payload.to_vec());
                    }
                }
                _ => {}
            }
        }
        pos += bsize;
    }
}

fn extract_mp4_data_atom(item_body: &[u8]) -> Option<&[u8]> {
    let mut p = 0usize;
    while p + 16 <= item_body.len() {
        let dsize = u32::from_be_bytes([
            item_body[p],
            item_body[p + 1],
            item_body[p + 2],
            item_body[p + 3],
        ]) as usize;
        let dtype = &item_body[p + 4..p + 8];
        if dsize < 16 || p + dsize > item_body.len() {
            break;
        }
        if dtype == b"data" {
            return Some(&item_body[p + 16..p + dsize]);
        }
        p += dsize;
    }
    None
}

// ======================= OGG Vorbis / Opus =======================

fn parse_ogg_file(file: &mut File, total_size: u64, out: &mut RawTags) {
    if file.seek(SeekFrom::Start(0)).is_err() {
        return;
    }

    let mut start_offset = 0u64;
    let mut head10 = [0u8; 10];
    if file.read_exact(&mut head10).is_err() {
        return;
    }
    // Handle non-standard prepended ID3v2 header if present before OggS
    if &head10[0..3] == b"ID3" {
        let tag_size = synchsafe_to_u32(&head10[6..10]) as usize;
        let total_id3 = (10 + tag_size).min(12 * 1024 * 1024);
        let mut id3_buf = vec![0u8; total_id3];
        if file.seek(SeekFrom::Start(0)).is_ok() && file.read_exact(&mut id3_buf).is_ok() {
            parse_id3v2_block(&id3_buf, out);
        }
        start_offset = (10 + tag_size) as u64;
    }

    if file.seek(SeekFrom::Start(start_offset)).is_err() {
        return;
    }

    // Reassemble logical Ogg packets across multiple OggS pages (RFC 3533)
    // so large METADATA_BLOCK_PICTURE cover art (>64 KB) and subsequent TITLE/ARTIST tags never break!
    const MAX_COMMENT_PACKET_BYTES: usize = 16 * 1024 * 1024;
    const MAX_HEADER_PAGES: usize = 512;

    let mut sample_rate: u32 = 48000;
    let mut opus_pre_skip: u64 = 0;
    let mut current_packet: Vec<u8> = Vec::new();
    let mut parsed_comments = false;

    for _ in 0..MAX_HEADER_PAGES {
        let mut page_hdr = [0u8; 27];
        if file.read_exact(&mut page_hdr).is_err() {
            break;
        }
        if &page_hdr[0..4] != b"OggS" {
            break;
        }

        let seg_count = page_hdr[26] as usize;
        let mut seg_table = vec![0u8; seg_count];
        if file.read_exact(&mut seg_table).is_err() {
            break;
        }

        let page_body_len: usize = seg_table.iter().map(|&b| b as usize).sum();
        if current_packet.len().saturating_add(page_body_len) > MAX_COMMENT_PACKET_BYTES {
            break;
        }

        let mut page_body = vec![0u8; page_body_len];
        if file.read_exact(&mut page_body).is_err() {
            break;
        }

        let mut body_offset = 0usize;
        for &seg_len in &seg_table {
            let slen = seg_len as usize;
            current_packet.extend_from_slice(&page_body[body_offset..body_offset + slen]);
            body_offset += slen;

            // In Ogg lacing, a segment < 255 marks the end of the logical packet
            if seg_len < 255 {
                if current_packet.len() >= 16 && &current_packet[0..7] == b"\x01vorbis" {
                    sample_rate = u32::from_le_bytes([
                        current_packet[12],
                        current_packet[13],
                        current_packet[14],
                        current_packet[15],
                    ]);
                } else if current_packet.len() >= 12 && &current_packet[0..8] == b"OpusHead" {
                    sample_rate = 48000;
                    opus_pre_skip = u16::from_le_bytes([current_packet[10], current_packet[11]]) as u64;
                } else if current_packet.len() >= 7 && &current_packet[0..7] == b"\x03vorbis" {
                    parse_vorbis_comments(&current_packet[7..], out);
                    parsed_comments = true;
                } else if current_packet.len() >= 8 && &current_packet[0..8] == b"OpusTags" {
                    parse_vorbis_comments(&current_packet[8..], out);
                    parsed_comments = true;
                }

                current_packet.clear();
                if parsed_comments {
                    break;
                }
            }
        }

        if parsed_comments {
            break;
        }
    }

    // Read tail chunk to find final OggS granule position
    if sample_rate > 0 && total_size > 28 {
        let tail_len = 65536u64.min(total_size);
        let mut tail = vec![0u8; tail_len as usize];
        if file.seek(SeekFrom::End(-(tail_len as i64))).is_ok() && file.read_exact(&mut tail).is_ok()
        {
            for idx in (0..tail.len().saturating_sub(14)).rev() {
                if &tail[idx..idx + 4] == b"OggS" {
                    let granule = u64::from_le_bytes([
                        tail[idx + 6],
                        tail[idx + 7],
                        tail[idx + 8],
                        tail[idx + 9],
                        tail[idx + 10],
                        tail[idx + 11],
                        tail[idx + 12],
                        tail[idx + 13],
                    ]);
                    if granule > 0 && granule != u64::MAX {
                        let effective_samples = granule.saturating_sub(opus_pre_skip);
                        out.duration_sec = Some(effective_samples as f64 / sample_rate as f64);
                        break;
                    }
                }
            }
        }
    }
}

// ======================= Genre Helpers =======================

fn normalize_genre(raw: &str) -> Option<String> {
    let trimmed = raw.trim_matches('\0').trim();
    if trimmed.is_empty() {
        return None;
    }
    // Handle "(17)" or "(17)Rock" or "17"
    if let Some(rest) = trimmed.strip_prefix('(') {
        if let Some((num_str, after)) = rest.split_once(')') {
            let after_clean = after.trim();
            if !after_clean.is_empty() {
                return Some(after_clean.to_string());
            }
            if let Ok(code) = num_str.parse::<u8>() {
                if let Some(name) = id3v1_genre_name(code) {
                    return Some(name.to_string());
                }
            }
        }
    }
    if let Ok(code) = trimmed.parse::<u8>() {
        if let Some(name) = id3v1_genre_name(code) {
            return Some(name.to_string());
        }
    }
    Some(trimmed.to_string())
}

fn id3v1_genre_name(code: u8) -> Option<&'static str> {
    const GENRES: &[&str] = &[
        "Blues",
        "Classic Rock",
        "Country",
        "Dance",
        "Disco",
        "Funk",
        "Grunge",
        "Hip-Hop",
        "Jazz",
        "Metal",
        "New Age",
        "Oldies",
        "Other",
        "Pop",
        "R&B",
        "Rap",
        "Reggae",
        "Rock",
        "Techno",
        "Industrial",
        "Alternative",
        "Ska",
        "Death Metal",
        "Pranks",
        "Soundtrack",
        "Euro-Techno",
        "Ambient",
        "Trip-Hop",
        "Vocal",
        "Jazz+Funk",
        "Fusion",
        "Trance",
        "Classical",
        "Instrumental",
        "Acid",
        "House",
        "Game",
        "Sound Clip",
        "Gospel",
        "Noise",
        "AlternRock",
        "Bass",
        "Soul",
        "Punk",
        "Space",
        "Meditative",
        "Instrumental Pop",
        "Instrumental Rock",
        "Ethnic",
        "Gothic",
        "Darkwave",
        "Techno-Industrial",
        "Electronic",
        "Pop-Folk",
        "Eurodance",
        "Dream",
        "Southern Rock",
        "Comedy",
        "Cult",
        "Gangsta",
        "Top 40",
        "Christian Rap",
        "Pop/Funk",
        "Jungle",
        "Native American",
        "Cabaret",
        "New Wave",
        "Psychedelic",
        "Rave",
        "Showtunes",
        "Trailer",
        "Lo-Fi",
        "Tribal",
        "Acid Punk",
        "Acid Jazz",
        "Polka",
        "Retro",
        "Musical",
        "Rock & Roll",
        "Hard Rock",
        "Folk",
        "Folk-Rock",
        "National Folk",
        "Swing",
        "Fast Fusion",
        "Bebop",
        "Latin",
        "Revival",
        "Celtic",
        "Bluegrass",
        "Avantgarde",
        "Gothic Rock",
        "Progressive Rock",
        "Psychedelic Rock",
        "Symphonic Rock",
        "Slow Rock",
        "Big Band",
        "Chorus",
        "Easy Listening",
        "Acoustic",
        "Humour",
        "Speech",
        "Chanson",
        "Opera",
        "Chamber Music",
        "Sonata",
        "Symphony",
        "Booty Bass",
        "Primus",
        "Porn Groove",
        "Satire",
        "Slow Jam",
        "Club",
        "Tango",
        "Samba",
        "Folklore",
        "Ballad",
        "Power Ballad",
        "Rhythmic Soul",
        "Freestyle",
        "Duet",
        "Punk Rock",
        "Drum Solo",
        "A Cappella",
        "Euro-House",
        "Dance Hall",
        "Indie",
        "Synthpop",
    ];
    GENRES.get(code as usize).copied()
}


// ======================= Magic-Byte Dispatcher & Matroska/WebM =======================

fn dispatch_container_probe(file: &mut File, total_size: u64, ext: &str, out: &mut RawTags) {
    let mut magic = [0u8; 12];
    if file.seek(SeekFrom::Start(0)).is_ok() && file.read(&mut magic).unwrap_or(0) >= 4 {
        if &magic[0..4] == b"OggS" {
            parse_ogg_file(file, total_size, out);
            return;
        }
        if &magic[0..4] == b"fLaC" {
            parse_flac_file(file, out);
            return;
        }
        if &magic[0..4] == b"\x1A\x45\xDF\xA3" {
            parse_matroska_file(file, total_size, out);
            return;
        }
        if &magic[0..4] == b"RIFF" && &magic[8..12] == b"WAVE" {
            parse_wav_file(file, out);
            return;
        }
        if &magic[4..8] == b"ftyp" {
            parse_mp4_file(file, total_size, out);
            return;
        }
        // Check if an ID3v2 header precedes fLaC or OggS
        if &magic[0..3] == b"ID3" && total_size > 14 {
            let tag_size = synchsafe_to_u32(&magic[6..10]) as u64;
            let after = 10 + tag_size;
            let mut inner = [0u8; 4];
            if after + 4 <= total_size
                && file.seek(SeekFrom::Start(after)).is_ok()
                && file.read_exact(&mut inner).is_ok()
            {
                if &inner == b"fLaC" {
                    parse_flac_file(file, out);
                    return;
                }
                if &inner == b"OggS" {
                    parse_ogg_file(file, total_size, out);
                    return;
                }
            }
            parse_mp3_file(file, total_size, out);
            return;
        }
    }

    match ext {
        "MP3" | "AAC" => parse_mp3_file(file, total_size, out),
        "FLAC" => parse_flac_file(file, out),
        "WAV" => parse_wav_file(file, out),
        "M4A" => parse_mp4_file(file, total_size, out),
        "OGG" | "OPUS" => parse_ogg_file(file, total_size, out),
        "WEBM" => parse_matroska_file(file, total_size, out),
        _ => {}
    }
}

fn read_ebml_id(buf: &[u8]) -> Option<(u32, usize)> {
    if buf.is_empty() {
        return None;
    }
    let b0 = buf[0];
    let len = b0.leading_zeros() as usize + 1;
    if len == 0 || len > 4 || buf.len() < len {
        return None;
    }
    let mut id = 0u32;
    for &b in &buf[0..len] {
        id = (id << 8) | (b as u32);
    }
    Some((id, len))
}

fn read_ebml_size(buf: &[u8]) -> Option<(u64, usize)> {
    if buf.is_empty() {
        return None;
    }
    let b0 = buf[0];
    let len = b0.leading_zeros() as usize + 1;
    if len == 0 || len > 8 || buf.len() < len {
        return None;
    }
    let mask = if len == 8 { 0 } else { (1u8 << (8 - len)) - 1 };
    let mut size = (b0 & mask) as u64;
    for &b in &buf[1..len] {
        size = (size << 8) | (b as u64);
    }
    Some((size, len))
}

/// Parses Matroska / WebM containers (often saved with .opus/.webm extension by Android downloaders)
/// extracting SimpleTag metadata (TITLE, ARTIST, ALBUM, GENRE, LYRICS) and AttachedFile cover art.
fn parse_matroska_file(file: &mut File, total_size: u64, out: &mut RawTags) {
    // Scan head (up to 4 MB for front-attached covers/tags) and tail (up to 512 KB for ffmpeg tail tags)
    let head_len = (4 * 1024 * 1024usize).min(total_size as usize);
    let mut head = vec![0u8; head_len];
    if file.seek(SeekFrom::Start(0)).is_ok() {
        if let Ok(n) = file.read(&mut head) {
            scan_matroska_window(&head[..n], out);
        }
    }

    if total_size > head_len as u64 {
        let tail_len = (512 * 1024u64).min(total_size - head_len as u64) as usize;
        let mut tail = vec![0u8; tail_len];
        if file.seek(SeekFrom::End(-(tail_len as i64))).is_ok() {
            if let Ok(n) = file.read(&mut tail) {
                scan_matroska_window(&tail[..n], out);
            }
        }
    }
}

fn scan_matroska_window(buf: &[u8], out: &mut RawTags) {
    let mut i = 0usize;
    while i + 6 < buf.len() {
        // Matroska Tags element ID: 0x1254C367
        if buf[i..i + 4] == [0x12, 0x54, 0xC3, 0x67] {
            if let Some((sz, slen)) = read_ebml_size(&buf[i + 4..]) {
                let start = i + 4 + slen;
                let end = start.saturating_add(sz as usize).min(buf.len());
                if start < end {
                    parse_mkv_tags_children(&buf[start..end], out);
                    i = end;
                    continue;
                }
            }
        }
        // Matroska Attachments element ID: 0x1941A469
        if out.artwork_bytes.is_none() && buf[i..i + 4] == [0x19, 0x41, 0xA4, 0x69] {
            if let Some((sz, slen)) = read_ebml_size(&buf[i + 4..]) {
                let start = i + 4 + slen;
                let end = start.saturating_add(sz as usize).min(buf.len());
                if start < end {
                    parse_mkv_attachments(&buf[start..end], out);
                    i = end;
                    continue;
                }
            }
        }
        i += 1;
    }
}

fn parse_mkv_tags_children(buf: &[u8], out: &mut RawTags) {
    let mut pos = 0usize;
    while pos < buf.len() {
        let Some((id, id_len)) = read_ebml_id(&buf[pos..]) else {
            break;
        };
        let Some((sz, sz_len)) = read_ebml_size(&buf[pos + id_len..]) else {
            break;
        };
        let body_start = pos + id_len + sz_len;
        let body_end = body_start.saturating_add(sz as usize).min(buf.len());
        if body_start > body_end {
            break;
        }
        let body = &buf[body_start..body_end];
        // Tag (0x7373) -> recurse; SimpleTag (0x67C8) -> extract key/val
        if id == 0x7373 {
            parse_mkv_tags_children(body, out);
        } else if id == 0x67C8 {
            parse_mkv_simple_tag(body, out);
        }
        pos = body_end;
    }
}

fn parse_mkv_simple_tag(buf: &[u8], out: &mut RawTags) {
    let mut pos = 0usize;
    let mut key: Option<String> = None;
    let mut val: Option<String> = None;

    while pos < buf.len() {
        let Some((id, id_len)) = read_ebml_id(&buf[pos..]) else {
            break;
        };
        let Some((sz, sz_len)) = read_ebml_size(&buf[pos + id_len..]) else {
            break;
        };
        let body_start = pos + id_len + sz_len;
        let body_end = body_start.saturating_add(sz as usize).min(buf.len());
        if body_start > body_end {
            break;
        }
        let body = &buf[body_start..body_end];
        match id {
            0x45A3 => {
                // TagName
                key = Some(String::from_utf8_lossy(body).trim().to_ascii_uppercase());
            }
            0x4487 => {
                // TagString
                val = clean_non_empty(Some(String::from_utf8_lossy(body).to_string()));
            }
            0x67C8 => {
                parse_mkv_simple_tag(body, out);
            }
            _ => {}
        }
        pos = body_end;
    }

    if let (Some(k), Some(v)) = (key, val) {
        match k.as_str() {
            "TITLE" => {
                if out.title.is_none() {
                    out.title = Some(v);
                }
            }
            "ARTIST" | "PERFORMER" => {
                if out.artist.is_none() {
                    out.artist = Some(v);
                }
            }
            "ALBUM" => {
                if out.album.is_none() {
                    out.album = Some(v);
                }
            }
            "ALBUM_ARTIST" | "ALBUMARTIST" => {
                if out.album_artist.is_none() {
                    out.album_artist = Some(v);
                }
            }
            "GENRE" => {
                if out.genre.is_none() {
                    out.genre = normalize_genre(&v);
                }
            }
            "PART_NUMBER" | "TRACKNUMBER" => {
                if out.track_number.is_none() {
                    out.track_number = parse_leading_u32(&v);
                }
            }
            "DATE_RELEASED" | "DATE" | "YEAR" => {
                if out.year.is_none() {
                    out.year = parse_leading_u32(&v);
                }
            }
            "LYRICS" | "UNSYNCEDLYRICS" => {
                if out.embedded_lyrics.is_none() {
                    out.embedded_lyrics = Some(v);
                }
            }
            "PICTURE" | "METADATA_BLOCK_PICTURE" => {
                if out.artwork_bytes.is_none() {
                    if let Some(decoded) = decode_flexible_base64(&v) {
                        if let Some((_, img)) = parse_flac_picture_block_typed(&decoded) {
                            out.artwork_bytes = Some(img);
                        }
                    }
                }
            }
            _ => {}
        }
    }
}

fn parse_mkv_attachments(buf: &[u8], out: &mut RawTags) {
    let mut pos = 0usize;
    while pos < buf.len() && out.artwork_bytes.is_none() {
        let Some((id, id_len)) = read_ebml_id(&buf[pos..]) else {
            break;
        };
        let Some((sz, sz_len)) = read_ebml_size(&buf[pos + id_len..]) else {
            break;
        };
        let body_start = pos + id_len + sz_len;
        let body_end = body_start.saturating_add(sz as usize).min(buf.len());
        if body_start > body_end {
            break;
        }
        let body = &buf[body_start..body_end];
        // AttachedFile (0x61A7) -> look for FileData (0x465C)
        if id == 0x61A7 {
            parse_mkv_attachments(body, out);
        } else if id == 0x465C && detect_image_ext(body).is_some() {
            out.artwork_bytes = Some(body.to_vec());
            return;
        }
        pos = body_end;
    }
}
