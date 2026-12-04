import { describe, expect, it } from "vitest";
import {
  COLOR_PALETTES,
  DEFAULT_APPEARANCE_SETTINGS,
  isLightHexColor,
  THEME_PRESETS,
} from "../constants/themes";
import { applyAppearanceToDocument } from "../hooks/useThemeEngine";
import { Track } from "../types/music";
import {
  formatBytes,
  formatDuration,
  parseLrcLyrics,
} from "../utils/formatters";
import { validateAndParseLyrics } from "../utils/lyricsValidator";
import {
  buildSuggestedLocalMixes,
  filterAndSortTracks,
  groupTracksByAlbum,
  groupTracksByArtist,
  groupTracksByGenre,
} from "../utils/librarySelectors";

const SAMPLE_TRACKS: Track[] = [
  {
    id: "t1",
    path: "C:/Music/Midnight/01 - Night Drive.mp3",
    fileName: "01 - Night Drive.mp3",
    folderPath: "C:/Music/Midnight",
    title: "Night Drive",
    artist: "The Midnight",
    album: "Nocturnal",
    albumArtist: "The Midnight",
    genre: "Synthwave",
    trackNumber: 1,
    year: 2017,
    durationSec: 266,
    format: "MP3",
    sizeBytes: 8_400_000,
    modifiedMs: 1700000000000,
    addedAtMs: 1700000001000,
    artworkPath: null,
    hasLocalLyrics: true,
  },
  {
    id: "t2",
    path: "C:/Music/Midnight/02 - Sunset Lover.flac",
    fileName: "02 - Sunset Lover.flac",
    folderPath: "C:/Music/Midnight",
    title: "Sunset Lover",
    artist: "Petit Biscuit",
    album: "Presence",
    albumArtist: "Petit Biscuit",
    genre: "Electronic",
    trackNumber: 2,
    year: 2017,
    durationSec: 237,
    format: "FLAC",
    sizeBytes: 24_000_000,
    modifiedMs: 1700000002000,
    addedAtMs: 1700000005000,
    artworkPath: null,
    hasLocalLyrics: false,
  },
  {
    id: "t3",
    path: "C:/Music/Indie/Holocene.wav",
    fileName: "Holocene.wav",
    folderPath: "C:/Music/Indie",
    title: "Holocene",
    artist: "Bon Iver",
    album: "Bon Iver",
    albumArtist: "Bon Iver",
    genre: "Indie Folk",
    trackNumber: 3,
    year: 2011,
    durationSec: 336,
    format: "WAV",
    sizeBytes: 52_000_000,
    modifiedMs: 1700000003000,
    addedAtMs: 1700000009000,
    artworkPath: null,
    hasLocalLyrics: false,
  },
];

describe("Yao Formatters & LRC Parser", () => {
  it("formats audio durations and byte sizes accurately", () => {
    expect(formatDuration(0)).toBe("0:00");
    expect(formatDuration(266)).toBe("4:26");
    expect(formatDuration(3665)).toBe("1:01:05");
    expect(formatBytes(1536)).toBe("1.5 KB");
  });

  it("parses synced .lrc timestamps in chronological order", () => {
    const raw = `[00:12.50] City lights floating by\n[00:04.00] Intro synth\n[01:02.250] Chorus line`;
    const lines = parseLrcLyrics(raw);
    expect(lines).toHaveLength(3);
    expect(lines[0]).toEqual({ timeSec: 4, text: "Intro synth" });
    expect(lines[1]).toEqual({ timeSec: 12.5, text: "City lights floating by" });
    expect(lines[2]).toEqual({ timeSec: 62.25, text: "Chorus line" });
  });
});

describe("Yao Library Selectors", () => {
  it("filters by query, format, favorites, and sorts by duration", () => {
    const favs = new Set([SAMPLE_TRACKS[0].path, SAMPLE_TRACKS[2].path]);
    const favSorted = filterAndSortTracks(SAMPLE_TRACKS, {
      favoritesOnly: true,
      favoriteSet: favs,
      sortField: "duration",
      sortDir: "desc",
    });
    expect(favSorted.map((t) => t.title)).toEqual(["Holocene", "Night Drive"]);

    const flacOnly = filterAndSortTracks(SAMPLE_TRACKS, {
      formatFilter: "FLAC",
    });
    expect(flacOnly).toHaveLength(1);
    expect(flacOnly[0].title).toBe("Sunset Lover");
  });

  it("groups tracks into albums, artists, genres, and suggested mixes", () => {
    expect(groupTracksByAlbum(SAMPLE_TRACKS)).toHaveLength(3);
    expect(groupTracksByArtist(SAMPLE_TRACKS)).toHaveLength(3);
    expect(groupTracksByGenre(SAMPLE_TRACKS)).toHaveLength(3);

    const mixes = buildSuggestedLocalMixes(
      SAMPLE_TRACKS,
      {
        [SAMPLE_TRACKS[0].path]: 8,
        [SAMPLE_TRACKS[1].path]: 4,
      },
      new Set([SAMPLE_TRACKS[0].path])
    );
    expect(mixes.length).toBeGreaterThanOrEqual(2);
    expect(mixes[0].title).toBe("Heavy Rotation");
  });
});

describe("Yao Theme & Performance Engine", () => {
  it("applies real rendering overrides when Performance Mode is enabled", () => {
    const fakeStyleMap = new Map<string, string>();
    const dataset: Record<string, string> = {};
    (globalThis as unknown as { document: unknown }).document = {
      documentElement: {
        style: {
          setProperty: (k: string, v: string) => fakeStyleMap.set(k, v),
        },
        dataset,
      },
    };

    const perfSettings = {
      ...DEFAULT_APPEARANCE_SETTINGS,
      ...THEME_PRESETS.performance.patch,
    };
    applyAppearanceToDocument(perfSettings, false);

    expect(fakeStyleMap.get("--yao-blur")).toBe("0px");
    expect(fakeStyleMap.get("--yao-anim-std")).toBe("0ms");
    expect(fakeStyleMap.get("--yao-row-py")).toBe("6px");
    expect(dataset.ambientGlow).toBe("off");
    expect(dataset.glassBlur).toBe("off");
    expect(dataset.liquidGlass).toBe("off");

    // Verify Liquid Glass Ultra activates refractive glass & higher blur
    const liquidSettings = {
      ...DEFAULT_APPEARANCE_SETTINGS,
      ...THEME_PRESETS.liquid.patch,
    };
    applyAppearanceToDocument(liquidSettings, false);
    expect(dataset.liquidGlass).toBe("on");
    expect(dataset.glassBlur).toBe("on");
    expect(fakeStyleMap.get("--yao-blur")).toBe("32px");

    // Verify Bold Borderless removes borders and enables data-borderless
    const borderlessSettings = {
      ...DEFAULT_APPEARANCE_SETTINGS,
      ...THEME_PRESETS.borderless.patch,
    };
    applyAppearanceToDocument(borderlessSettings, false);
    expect(dataset.borderless).toBe("on");
    expect(fakeStyleMap.get("--yao-border")).toBe("rgba(255, 255, 255, 0.000)");

    // Verify Light/Dark palette separation preserves mode brightness
    for (const pal of COLOR_PALETTES) {
      expect(isLightHexColor(pal.light.bg)).toBe(true);
      expect(isLightHexColor(pal.dark.bg)).toBe(false);
    }

    // Verify Retro Pixel Mode overrides radii to 2px
    applyAppearanceToDocument({ ...perfSettings, retroPixelMode: true }, false);
    expect(fakeStyleMap.get("--yao-card-radius")).toBe("2px");
    expect(dataset.retroPixel).toBe("on");
  });
});

describe("Yao Lyric Plausibility Validator", () => {
  it("rejects code-like text, HTML/XML tags, hex dumps, and broken timestamps", () => {
    expect(
      validateAndParseLyrics({
        trackPath: "a.mp3",
        source: "embedded",
        isSynced: false,
        rawText: "const x = 10;\nfunction init() {\n  return window.location;\n}",
      }).isValid
    ).toBe(false);

    expect(
      validateAndParseLyrics({
        trackPath: "b.mp3",
        source: "txt",
        isSynced: false,
        rawText: "<?xml version='1.0'?>\n<div><span class='weird'>tag</span></div>",
      }).isValid
    ).toBe(false);

    expect(
      validateAndParseLyrics({
        trackPath: "c.mp3",
        source: "embedded",
        isSynced: false,
        rawText: "000001A4 000002B9 00000C12 00000F44\n00000111 00000222 00000333 00000444",
      }).isValid
    ).toBe(false);

    expect(
      validateAndParseLyrics({
        trackPath: "d.mp3",
        source: "lrc",
        isSynced: true,
        rawText: "[99:88.00] Broken timestamp\n[xx:yy] Unplayable tag",
      }).isValid
    ).toBe(false);
  });

  it("accepts clean synced LRC and multi-line human song lyrics", () => {
    const syncedRes = validateAndParseLyrics({
      trackPath: "good.mp3",
      source: "lrc",
      isSynced: true,
      rawText:
        "[ti:Night Drive]\n[ar:The Midnight]\n[00:04.20] City lights floating by\n[00:08.50] Beneath the neon sky",
    });
    expect(syncedRes.isValid).toBe(true);
    expect(syncedRes.isSynced).toBe(true);
    expect(syncedRes.syncedLines).toHaveLength(2);

    const plainRes = validateAndParseLyrics({
      trackPath: "indo.mp3",
      source: "embedded",
      isSynced: false,
      rawText:
        "Di bawah langit senja yang teduh\nLangkah kita menyusuri jalan pulang\nMenyimpan cerita dalam nada",
    });
    expect(plainRes.isValid).toBe(true);
    expect(plainRes.isSynced).toBe(false);
  });
});
