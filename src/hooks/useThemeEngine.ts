import { useEffect } from "react";
import { YaoAppearanceSettings } from "../types/music";

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace("#", "").trim();
  if (clean.length === 3) {
    return {
      r: parseInt(clean[0] + clean[0], 16) || 91,
      g: parseInt(clean[1] + clean[1], 16) || 140,
      b: parseInt(clean[2] + clean[2], 16) || 255,
    };
  }
  if (clean.length === 6) {
    return {
      r: parseInt(clean.slice(0, 2), 16) || 91,
      g: parseInt(clean.slice(2, 4), 16) || 140,
      b: parseInt(clean.slice(4, 6), 16) || 255,
    };
  }
  return { r: 91, g: 140, b: 255 };
}

function isLightHex(hex: string): boolean {
  const { r, g, b } = hexToRgb(hex);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.62;
}

export function applyAppearanceToDocument(
  settings: YaoAppearanceSettings,
  osPrefersReducedMotion = false
): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;

  const isLight = isLightHex(settings.backgroundColor);
  const accentRgb = hexToRgb(settings.accentColor);
  const surfaceRgb = hexToRgb(settings.surfaceColor);
  const bgRgb = hexToRgb(settings.backgroundColor);

  const effectiveSolid =
    settings.solidSurfaceMode ||
    !settings.transparency ||
    settings.disableTransparency;

  const effectiveLiquidGlass = Boolean(
    settings.liquidGlass &&
      settings.glassmorphism &&
      !effectiveSolid &&
      !settings.disableBackdropBlur
  );

  const maxBlur = effectiveLiquidGlass ? 38 : 28;
  const effectiveBlur =
    !settings.glassmorphism ||
    settings.disableBackdropBlur ||
    effectiveSolid
      ? 0
      : Math.max(
          effectiveLiquidGlass ? 24 : 0,
          Math.min(maxBlur, settings.blurIntensity)
        );

  const effectiveOpacity = effectiveSolid
    ? 1
    : Math.max(
        effectiveLiquidGlass ? 0.42 : 0.45,
        Math.min(1, settings.surfaceOpacity)
      );

  const effectiveDensity = settings.useCompactLayouts
    ? "compact"
    : settings.density;

  // Animation timings honoring user settings + OS reduced motion + Liquid Glass fluidity
  let fastMs = effectiveLiquidGlass ? 175 : 130;
  let stdMs = effectiveLiquidGlass ? 265 : 190;
  let panelMs = effectiveLiquidGlass ? 350 : 250;

  if (
    settings.animationLevel === "none" ||
    osPrefersReducedMotion
  ) {
    fastMs = 0;
    stdMs = 0;
    panelMs = 0;
  } else if (
    settings.animationLevel === "minimal" ||
    settings.reduceAnimationIntensity
  ) {
    fastMs = 70;
    stdMs = 100;
    panelMs = 130;
  } else if (settings.animationLevel === "reduced") {
    fastMs = 95;
    stdMs = 140;
    panelMs = 180;
  }

  const highContrast = settings.textContrast === "high";

  // Colors & Contrast
  const borderStrength = settings.borderlessMode
    ? 0
    : Math.max(0, Math.min(1, settings.borderOpacity ?? 0.42));

  root.style.setProperty("--yao-bg", settings.backgroundColor);
  root.style.setProperty(
    "--yao-bg-rgb",
    `${bgRgb.r}, ${bgRgb.g}, ${bgRgb.b}`
  );
  root.style.setProperty("--yao-surface-solid", settings.surfaceColor);
  root.style.setProperty(
    "--yao-surface-rgb",
    `${surfaceRgb.r}, ${surfaceRgb.g}, ${surfaceRgb.b}`
  );
  root.style.setProperty(
    "--yao-surface",
    `rgba(${surfaceRgb.r}, ${surfaceRgb.g}, ${surfaceRgb.b}, ${effectiveOpacity})`
  );
  root.style.setProperty(
    "--yao-surface-elevated",
    isLight
      ? effectiveSolid
        ? "#FFFFFF"
        : `rgba(255, 255, 255, ${Math.min(1, effectiveOpacity + 0.1)})`
      : effectiveSolid
      ? `rgb(${Math.min(255, surfaceRgb.r + 12)}, ${Math.min(
          255,
          surfaceRgb.g + 14
        )}, ${Math.min(255, surfaceRgb.b + 20)})`
      : `rgba(${Math.min(255, surfaceRgb.r + 16)}, ${Math.min(
          255,
          surfaceRgb.g + 18
        )}, ${Math.min(255, surfaceRgb.b + 26)}, ${Math.min(
          1,
          effectiveOpacity + 0.1
        )})`
  );

  root.style.setProperty("--yao-accent", settings.accentColor);
  root.style.setProperty(
    "--yao-accent-rgb",
    `${accentRgb.r}, ${accentRgb.g}, ${accentRgb.b}`
  );
  root.style.setProperty(
    "--yao-accent-soft",
    `rgba(${accentRgb.r}, ${accentRgb.g}, ${accentRgb.b}, ${
      isLight ? 0.13 : 0.18
    })`
  );

  if (isLight) {
    const maxBorderAlpha = highContrast ? 0.28 : 0.18;
    root.style.setProperty("--yao-text", highContrast ? "#05070D" : "#121726");
    root.style.setProperty(
      "--yao-text-secondary",
      highContrast ? "#263047" : "#4A556E"
    );
    root.style.setProperty(
      "--yao-text-muted",
      highContrast ? "#45516B" : "#6E7B96"
    );
    root.style.setProperty(
      "--yao-border",
      `rgba(15, 23, 42, ${(maxBorderAlpha * borderStrength).toFixed(3)})`
    );
    root.style.setProperty("--yao-slider-track", "rgba(15, 23, 42, 0.11)");
    root.style.setProperty(
      "--yao-slider-outline",
      `rgba(15, 23, 42, ${(0.18 * borderStrength).toFixed(3)})`
    );
    root.style.setProperty("--yao-hover", "rgba(15, 23, 42, 0.055)");
  } else {
    const maxBorderAlpha = highContrast ? 0.26 : 0.16;
    root.style.setProperty("--yao-text", highContrast ? "#FFFFFF" : "#F1F5FB");
    root.style.setProperty(
      "--yao-text-secondary",
      highContrast ? "#D8E1F0" : "#9BA8C2"
    );
    root.style.setProperty(
      "--yao-text-muted",
      highContrast ? "#A9B6D1" : "#697691"
    );
    root.style.setProperty(
      "--yao-border",
      `rgba(255, 255, 255, ${(maxBorderAlpha * borderStrength).toFixed(3)})`
    );
    root.style.setProperty("--yao-slider-track", "rgba(255, 255, 255, 0.13)");
    root.style.setProperty(
      "--yao-slider-outline",
      `rgba(255, 255, 255, ${(0.16 * borderStrength).toFixed(3)})`
    );
    root.style.setProperty("--yao-hover", "rgba(255, 255, 255, 0.055)");
  }

  // Radii (Retro pixel mode forces crisp 2px corners)
  const rFactor = settings.retroPixelMode ? 0 : 1;
  root.style.setProperty(
    "--yao-radius",
    `${settings.retroPixelMode ? 2 : settings.cornerRadius * rFactor}px`
  );
  root.style.setProperty(
    "--yao-card-radius",
    `${settings.retroPixelMode ? 2 : settings.cardRadius * rFactor}px`
  );
  root.style.setProperty(
    "--yao-btn-radius",
    `${settings.retroPixelMode ? 2 : settings.buttonRadius * rFactor}px`
  );
  root.style.setProperty(
    "--yao-ctrl-radius",
    `${settings.retroPixelMode ? 2 : settings.controlRadius}px`
  );

  // Material & Blur
  root.style.setProperty("--yao-blur", `${effectiveBlur}px`);

  // Density & Layout
  const rowPadY =
    effectiveDensity === "compact"
      ? "6px"
      : effectiveDensity === "spacious"
      ? "13px"
      : "9px";
  const pagePad =
    effectiveDensity === "compact"
      ? "16px"
      : effectiveDensity === "spacious"
      ? "28px"
      : "22px";
  const cardGap =
    effectiveDensity === "compact"
      ? "10px"
      : effectiveDensity === "spacious"
      ? "18px"
      : "14px";
  const playerHeight =
    settings.playerBarDensity === "compact"
      ? "68px"
      : settings.playerBarDensity === "spacious"
      ? "92px"
      : "80px";

  root.style.setProperty("--yao-row-py", rowPadY);
  root.style.setProperty("--yao-page-pad", pagePad);
  root.style.setProperty("--yao-gap", cardGap);
  root.style.setProperty("--yao-player-h", playerHeight);
  root.style.setProperty(
    "--yao-sidebar-w",
    settings.compactSidebar ? "74px" : `${settings.sidebarWidth}px`
  );

  // Motion
  root.style.setProperty("--yao-anim-fast", `${fastMs}ms`);
  root.style.setProperty("--yao-anim-std", `${stdMs}ms`);
  root.style.setProperty("--yao-anim-panel", `${panelMs}ms`);

  // Data attributes for targeted CSS gates
  root.dataset.themeMode = isLight ? "light" : "dark";
  root.dataset.ambientGlow = settings.reduceBackgroundEffects ? "off" : "on";
  root.dataset.glassBlur = effectiveBlur > 0 ? "on" : "off";
  root.dataset.liquidGlass = effectiveLiquidGlass ? "on" : "off";
  root.dataset.borderless = settings.borderlessMode ? "on" : "off";
  root.dataset.retroPixel = settings.retroPixelMode ? "on" : "off";
  root.dataset.density = effectiveDensity;
}

export function useThemeEngine(settings: YaoAppearanceSettings): void {
  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const update = () => {
      applyAppearanceToDocument(settings, Boolean(mq?.matches));
    };
    update();
    mq?.addEventListener?.("change", update);
    return () => {
      mq?.removeEventListener?.("change", update);
    };
  }, [settings]);
}
