import { LyricsPayload, SyncedLyricLine } from "../types/music";

const CODE_OR_DUMP_PATTERNS: RegExp[] = [
  /<\s*(html|!doctype|\?xml|div|span|script|style|plist|dict|body|head)\b/i,
  /<\/[a-z0-9_-]+>/i,
  /&(nbsp|quot|lt|gt|amp);/i,
  /\b(function\s*\(|const\s+[a-z_$]|let\s+[a-z_$]|var\s+[a-z_$]|import\s+.*from|export\s+(default|const|function)|console\.log|document\.|window\.|#include\s*<|public\s+class\b|SELECT\s+.+\s+FROM\b)/i,
  /=>\s*[{(]/,
  /\b(exact audio copy|eac extraction|xld extraction|cuetools|itunnorm|itunsmpb|itunpgap|replaygain_|metadata_block_picture|lavf\d|lame3\.)\b/i,
  /https?:\/\/\S+/i,
  /\bwww\.[a-z0-9.-]+\.[a-z]{2,}/i,
  /(?:\b[0-9A-Fa-f]{8}\b\s+){3,}\b[0-9A-Fa-f]{8}\b/,
];

const LRC_META_LINE_RE =
  /^\s*\[(ti|ar|al|au|by|offset|re|ve|length|id|tool| editor|la)\s*:[^\]]*\]\s*$/i;

const LRC_TIME_TAG_GLOBAL_RE = /\[(\d{1,3}):([0-5]\d)(?:[.:](\d{1,3}))?\]/g;
const LRC_TIME_TAG_TEST_RE = /\[(\d{1,3}):([0-5]\d)(?:[.:](\d{1,3}))?\]/;

const CODE_SYMBOL_RE = /[{}<>=;$\\|~^@#%_*`]/;
const UNICODE_LETTER_RE = /\p{L}/u;

export interface ValidatedLyricsResult {
  isValid: boolean;
  isSynced: boolean;
  cleanedText: string;
  syncedLines: SyncedLyricLine[];
}

export function validateAndParseLyrics(
  payload: LyricsPayload | null | undefined
): ValidatedLyricsResult {
  const empty: ValidatedLyricsResult = {
    isValid: false,
    isSynced: false,
    cleanedText: "",
    syncedLines: [],
  };

  if (!payload || payload.source === "none" || !payload.rawText) {
    return empty;
  }

  const raw = payload.rawText.replace(/\0/g, "").trim();
  if (raw.length < 12 || raw.length > 40_000) {
    return empty;
  }

  // Reject replacement chars (mojibake) or raw control characters
  if (raw.includes("\uFFFD")) {
    return empty;
  }
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    if (code < 32 && code !== 9 && code !== 10 && code !== 13) {
      return empty;
    }
  }

  // Reject obvious code, HTML/XML, URLs, or audio encoder/ripper hex dumps
  for (const pattern of CODE_OR_DUMP_PATTERNS) {
    if (pattern.test(raw)) {
      return empty;
    }
  }

  // Filter out LRC header metadata tags like [ti:...], [ar:...], [by:...]
  const rawLines = raw.split(/\r?\n/);
  const contentRawLines: string[] = [];
  for (const line of rawLines) {
    const trimmed = line.trim();
    if (!trimmed) {
      contentRawLines.push("");
      continue;
    }
    if (LRC_META_LINE_RE.test(trimmed)) {
      continue;
    }
    contentRawLines.push(trimmed);
  }

  const hasTimeTags = contentRawLines.some((l) => LRC_TIME_TAG_TEST_RE.test(l));
  const nonEmptyContentLines = contentRawLines.filter((l) => l.length > 0);
  const bracketPrefixedLines = nonEmptyContentLines.filter((l) =>
    l.startsWith("[")
  ).length;

  // If half+ lines start with [...] or source is .lrc, it must have valid [mm:ss] tags
  if (
    (payload.source === "lrc" ||
      bracketPrefixedLines * 2 >= nonEmptyContentLines.length) &&
    !hasTimeTags
  ) {
    return empty;
  }

  // Extract text bodies without valid [mm:ss.xx] tags to inspect linguistic quality
  const strippedNonEmptyLines: string[] = [];
  let semicolonOrBraceEndings = 0;

  for (const line of contentRawLines) {
    if (!line) continue;
    const withoutTimestamps = line.replace(LRC_TIME_TAG_GLOBAL_RE, "").trim();
    if (!withoutTimestamps) continue;
    strippedNonEmptyLines.push(withoutTimestamps);
    if (/[;{}]$/.test(withoutTimestamps)) {
      semicolonOrBraceEndings++;
    }
  }

  // Song lyrics must have at least 2 meaningful lines
  if (strippedNonEmptyLines.length < 2) {
    return empty;
  }

  // Reject code blocks where multiple lines end with ; { or }
  if (semicolonOrBraceEndings >= 2) {
    return empty;
  }

  let totalNonWs = 0;
  let letterCount = 0;
  let codeSymbolCount = 0;
  let leftoverBracketCount = 0;

  for (const line of strippedNonEmptyLines) {
    // Average lyric line isn't a 400-char minified log line
    if (line.length > 220) {
      return empty;
    }
    // Reject long unbroken tokens (hashes, base64, file paths, encoded blobs)
    const tokens = line.split(/\s+/);
    for (const tok of tokens) {
      if (tok.length > 52) {
        return empty;
      }
    }

    for (const ch of line) {
      if (/\s/.test(ch)) continue;
      totalNonWs++;
      if (UNICODE_LETTER_RE.test(ch)) {
        letterCount++;
      } else if (CODE_SYMBOL_RE.test(ch)) {
        codeSymbolCount++;
      } else if (ch === "[" || ch === "]") {
        leftoverBracketCount++;
      }
    }
  }

  if (letterCount < 12 || totalNonWs === 0) {
    return empty;
  }

  // Reject if code symbols exceed 8% or leftover brackets exceed 10% or letters < 58%
  if (
    codeSymbolCount / totalNonWs > 0.08 ||
    leftoverBracketCount / totalNonWs > 0.1 ||
    letterCount / totalNonWs < 0.58
  ) {
    return empty;
  }

  // If timestamps exist, parse synced lines strictly
  if (hasTimeTags) {
    const synced: SyncedLyricLine[] = [];
    for (const line of contentRawLines) {
      if (!line) continue;
      const matches = Array.from(line.matchAll(LRC_TIME_TAG_GLOBAL_RE));
      if (matches.length === 0) continue;
      const text = line.replace(LRC_TIME_TAG_GLOBAL_RE, "").trim();
      // Skip empty instrumental timestamp rows unless meaningful, never render weird noise
      if (!text) continue;

      for (const m of matches) {
        const mins = parseInt(m[1], 10);
        const secs = parseInt(m[2], 10);
        if (mins > 120 || secs >= 60) continue;
        const fracRaw = m[3] || "0";
        const frac =
          fracRaw.length === 3
            ? parseInt(fracRaw, 10) / 1000
            : fracRaw.length === 2
            ? parseInt(fracRaw, 10) / 100
            : parseInt(fracRaw, 10) / 10;
        const timeSec = mins * 60 + secs + frac;
        if (Number.isFinite(timeSec) && timeSec >= 0 && timeSec < 7200) {
          synced.push({ timeSec, text });
        }
      }
    }

    synced.sort((a, b) => a.timeSec - b.timeSec);
    if (synced.length >= 2) {
      return {
        isValid: true,
        isSynced: true,
        cleanedText: synced.map((s) => s.text).join("\n"),
        syncedLines: synced,
      };
    }
    // Had broken timestamps that failed to yield >=2 valid synced lines -> reject
    return empty;
  }

  // Clean plain unsynced lyrics (collapse >2 consecutive blank lines)
  const cleanedPlain = contentRawLines
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return {
    isValid: true,
    isSynced: false,
    cleanedText: cleanedPlain,
    syncedLines: [],
  };
}
