import { ThemePresetId, YaoAppearanceSettings } from "../types/music";

export interface PaletteToneSet {
  accent: string;
  bg: string;
  surface: string;
}

export interface ColorPaletteOption {
  id: string;
  darkName: string;
  lightName: string;
  dark: PaletteToneSet;
  light: PaletteToneSet;
}

export function isLightHexColor(hex: string): boolean {
  const clean = hex.replace("#", "").trim();
  let r = 11,
    g = 14,
    b = 23;
  if (clean.length === 3) {
    r = parseInt(clean[0] + clean[0], 16) || 0;
    g = parseInt(clean[1] + clean[1], 16) || 0;
    b = parseInt(clean[2] + clean[2], 16) || 0;
  } else if (clean.length === 6) {
    r = parseInt(clean.slice(0, 2), 16) || 0;
    g = parseInt(clean.slice(2, 4), 16) || 0;
    b = parseInt(clean.slice(4, 6), 16) || 0;
  }
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.62;
}

export const COLOR_PALETTES: ColorPaletteOption[] = [
  {
    id: "obsidian-cobalt",
    darkName: "Obsidian Cobalt",
    lightName: "Cobalt Ice",
    dark: {
      accent: "#5B8CFF",
      bg: "#0B0E17",
      surface: "#141927",
    },
    light: {
      accent: "#2F62F5",
      bg: "#F2F5FC",
      surface: "#FFFFFF",
    },
  },
  {
    id: "violet-nocturne",
    darkName: "Violet Nocturne",
    lightName: "Lavender Mist",
    dark: {
      accent: "#8B6DFF",
      bg: "#0D0B18",
      surface: "#18152B",
    },
    light: {
      accent: "#6D48F5",
      bg: "#F5F2FC",
      surface: "#FFFFFF",
    },
  },
  {
    id: "warm-amber",
    darkName: "Warm Vinyl",
    lightName: "Warm Ivory",
    dark: {
      accent: "#F59E42",
      bg: "#0F0D0C",
      surface: "#1C1816",
    },
    light: {
      accent: "#D97706",
      bg: "#FAF6F0",
      surface: "#FFFFFF",
    },
  },
  {
    id: "emerald-studio",
    darkName: "Emerald Studio",
    lightName: "Mint Porcelain",
    dark: {
      accent: "#34D399",
      bg: "#091112",
      surface: "#122022",
    },
    light: {
      accent: "#059669",
      bg: "#F0F8F5",
      surface: "#FFFFFF",
    },
  },
  {
    id: "crimson-pulse",
    darkName: "Crimson Pulse",
    lightName: "Rose Quartz",
    dark: {
      accent: "#F45B7A",
      bg: "#100B10",
      surface: "#1E141E",
    },
    light: {
      accent: "#E11D48",
      bg: "#FCF2F5",
      surface: "#FFFFFF",
    },
  },
  {
    id: "graphite-mono",
    darkName: "Graphite Slate",
    lightName: "Pure Daylight",
    dark: {
      accent: "#94A3B8",
      bg: "#08090D",
      surface: "#12151E",
    },
    light: {
      accent: "#334155",
      bg: "#F4F6F9",
      surface: "#FFFFFF",
    },
  },
];

export const DEFAULT_APPEARANCE_SETTINGS: YaoAppearanceSettings = {
  preset: "glass",
  accentColor: "#5B8CFF",
  backgroundColor: "#0B0E17",
  surfaceColor: "#141927",
  textContrast: "normal",
  cornerRadius: 14,
  cardRadius: 14,
  buttonRadius: 10,
  controlRadius: 999,
  density: "standard",
  liquidGlass: false,
  glassmorphism: true,
  transparency: true,
  blurIntensity: 18,
  surfaceOpacity: 0.76,
  solidSurfaceMode: false,
  sidebarWidth: 236,
  compactSidebar: false,
  showNowPlayingPanel: true,
  showVisualizer: true,
  visualizerStyle: "bars",
  playerBarDensity: "standard",
  artworkSize: "standard",
  libraryView: "list",
  animationLevel: "full",
  disableTransparency: false,
  disableBackdropBlur: false,
  disableAnimatedArtwork: false,
  disableVisualizer: false,
  reduceAnimationIntensity: false,
  reduceBackgroundEffects: false,
  useCompactLayouts: false,
  limitArtworkProcessing: false,
  volume: 0.8,
  muted: false,
  shuffle: false,
  repeatMode: "off",
  retroPixelMode: false,
};

export const THEME_PRESETS: Record<
  ThemePresetId,
  {
    label: string;
    subtitle: string;
    patch: Partial<YaoAppearanceSettings>;
  }
> = {
  liquid: {
    label: "Liquid Glass (Ultra)",
    subtitle:
      "iOS-style refractive specular glass, living aurora depth & spring micro-motion (higher GPU/CPU)",
    patch: {
      preset: "liquid",
      accentColor: "#6698FF",
      backgroundColor: "#070A13",
      surfaceColor: "#151E32",
      textContrast: "normal",
      cornerRadius: 18,
      cardRadius: 20,
      buttonRadius: 13,
      controlRadius: 999,
      density: "standard",
      liquidGlass: true,
      glassmorphism: true,
      transparency: true,
      blurIntensity: 32,
      surfaceOpacity: 0.54,
      solidSurfaceMode: false,
      animationLevel: "full",
      disableTransparency: false,
      disableBackdropBlur: false,
      disableAnimatedArtwork: false,
      disableVisualizer: false,
      reduceAnimationIntensity: false,
      reduceBackgroundEffects: false,
      useCompactLayouts: false,
      limitArtworkProcessing: false,
    },
  },
  glass: {
    label: "Glass Default",
    subtitle: "Deep navy-charcoal foundation with subtle translucent depth",
    patch: {
      preset: "glass",
      accentColor: "#5B8CFF",
      backgroundColor: "#0B0E17",
      surfaceColor: "#141927",
      textContrast: "normal",
      cornerRadius: 14,
      cardRadius: 14,
      buttonRadius: 10,
      controlRadius: 999,
      density: "standard",
      liquidGlass: false,
      glassmorphism: true,
      transparency: true,
      blurIntensity: 18,
      surfaceOpacity: 0.76,
      solidSurfaceMode: false,
      animationLevel: "full",
      disableTransparency: false,
      disableBackdropBlur: false,
      disableAnimatedArtwork: false,
      disableVisualizer: false,
      reduceAnimationIntensity: false,
      reduceBackgroundEffects: false,
      useCompactLayouts: false,
      limitArtworkProcessing: false,
    },
  },
  bold: {
    label: "Bold / Sharp",
    subtitle: "Crisp architectural geometry, warm amber accent, high contrast",
    patch: {
      preset: "bold",
      accentColor: "#F59E42",
      backgroundColor: "#08090D",
      surfaceColor: "#13151D",
      textContrast: "high",
      cornerRadius: 4,
      cardRadius: 4,
      buttonRadius: 4,
      controlRadius: 4,
      density: "standard",
      liquidGlass: false,
      glassmorphism: false,
      transparency: false,
      blurIntensity: 0,
      surfaceOpacity: 1,
      solidSurfaceMode: true,
      animationLevel: "reduced",
      disableTransparency: true,
      disableBackdropBlur: true,
      disableAnimatedArtwork: false,
      disableVisualizer: false,
      reduceAnimationIntensity: false,
      reduceBackgroundEffects: true,
      useCompactLayouts: false,
      limitArtworkProcessing: false,
    },
  },
  solid: {
    label: "Solid Color",
    subtitle: "Zero blur, opaque matte surfaces for clean distraction-free focus",
    patch: {
      preset: "solid",
      accentColor: "#7C6CFF",
      backgroundColor: "#0E1118",
      surfaceColor: "#171C28",
      textContrast: "normal",
      cornerRadius: 12,
      cardRadius: 12,
      buttonRadius: 9,
      controlRadius: 12,
      density: "standard",
      liquidGlass: false,
      glassmorphism: false,
      transparency: false,
      blurIntensity: 0,
      surfaceOpacity: 1,
      solidSurfaceMode: true,
      animationLevel: "full",
      disableTransparency: true,
      disableBackdropBlur: true,
      disableAnimatedArtwork: false,
      disableVisualizer: false,
      reduceAnimationIntensity: false,
      reduceBackgroundEffects: true,
      useCompactLayouts: false,
      limitArtworkProcessing: false,
    },
  },
  performance: {
    label: "Performance Mode",
    subtitle: "Minimal GPU/CPU overhead, compact rows, zero blur or live loops",
    patch: {
      preset: "performance",
      accentColor: "#34D399",
      backgroundColor: "#0A0C10",
      surfaceColor: "#12161E",
      textContrast: "high",
      cornerRadius: 8,
      cardRadius: 8,
      buttonRadius: 6,
      controlRadius: 8,
      density: "compact",
      liquidGlass: false,
      glassmorphism: false,
      transparency: false,
      blurIntensity: 0,
      surfaceOpacity: 1,
      solidSurfaceMode: true,
      showVisualizer: false,
      animationLevel: "none",
      disableTransparency: true,
      disableBackdropBlur: true,
      disableAnimatedArtwork: true,
      disableVisualizer: true,
      reduceAnimationIntensity: true,
      reduceBackgroundEffects: true,
      useCompactLayouts: true,
      limitArtworkProcessing: true,
    },
  },
  light: {
    label: "Light Mode",
    subtitle: "Airy daylight surfaces with crisp ink typography and soft elevation",
    patch: {
      preset: "light",
      accentColor: "#2F62F5",
      backgroundColor: "#F2F5FC",
      surfaceColor: "#FFFFFF",
      textContrast: "normal",
      cornerRadius: 14,
      cardRadius: 14,
      buttonRadius: 10,
      controlRadius: 999,
      density: "standard",
      liquidGlass: false,
      glassmorphism: true,
      transparency: true,
      blurIntensity: 16,
      surfaceOpacity: 0.86,
      solidSurfaceMode: false,
      animationLevel: "full",
      disableTransparency: false,
      disableBackdropBlur: false,
      disableAnimatedArtwork: false,
      disableVisualizer: false,
      reduceAnimationIntensity: false,
      reduceBackgroundEffects: false,
      useCompactLayouts: false,
      limitArtworkProcessing: false,
    },
  },
};

export const NOTE_COLORS = {
  amber: {
    label: "Warm Amber",
    bg: "rgba(245, 184, 65, 0.16)",
    border: "rgba(245, 184, 65, 0.42)",
    dot: "#F5B841",
  },
  mint: {
    label: "Soft Mint",
    bg: "rgba(52, 211, 153, 0.15)",
    border: "rgba(52, 211, 153, 0.40)",
    dot: "#34D399",
  },
  rose: {
    label: "Coral Rose",
    bg: "rgba(244, 104, 134, 0.16)",
    border: "rgba(244, 104, 134, 0.40)",
    dot: "#F46886",
  },
  violet: {
    label: "Soft Violet",
    bg: "rgba(139, 109, 255, 0.17)",
    border: "rgba(139, 109, 255, 0.42)",
    dot: "#8B6DFF",
  },
  slate: {
    label: "Minimal Slate",
    bg: "rgba(148, 163, 184, 0.14)",
    border: "rgba(148, 163, 184, 0.34)",
    dot: "#94A3B8",
  },
} as const;
