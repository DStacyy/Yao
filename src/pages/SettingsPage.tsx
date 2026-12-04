import React, { useEffect, useMemo, useState } from "react";
import {
  Palette,
  Sliders,
  Zap,
  HardDrive,
  Music2,
  RotateCcw,
  Trash2,
  Sparkles,
  Layout,
  Gauge,
} from "lucide-react";
import {
  COLOR_PALETTES,
  isLightHexColor,
  THEME_PRESETS,
} from "../constants/themes";
import { useYao } from "../context/YaoContext";
import { detectAudioFormatSupport } from "../services/audioEngine";
import {
  clearCachedArtwork,
  getStorageSummary,
} from "../services/tauriBridge";
import {
  AnimationLevel,
  StorageSummary,
  ThemePresetId,
  UIDensity,
  VisualizerStyle,
} from "../types/music";
import { formatBytes } from "../utils/formatters";

export const SettingsPage: React.FC = () => {
  const {
    settings,
    updateSettings,
    applyThemePreset,
    resetStoreData,
    pushToast,
  } = useYao();

  const [storageInfo, setStorageInfo] = useState<StorageSummary | null>(null);
  const [confirmResetAll, setConfirmResetAll] = useState(false);

  const formatSupport = useMemo(() => detectAudioFormatSupport(), []);

  const refreshStorage = async () => {
    try {
      const info = await getStorageSummary();
      setStorageInfo(info);
    } catch {
      // Ignore in test environments
    }
  };

  useEffect(() => {
    void refreshStorage();
  }, [settings]);

  const handleClearArtworkCache = async () => {
    const freed = await clearCachedArtwork();
    await refreshStorage();
    pushToast(
      `Cleared ${formatBytes(freed)} of cached album artwork.`,
      "success"
    );
  };

  return (
    <div className="yao-page">
      <div className="yao-page-header-row">
        <div>
          <h1 className="yao-page-title">Settings & Customization</h1>
          <p className="yao-page-subtitle">
            Tailor Yao&apos;s visual language, layout density, motion, and
            hardware efficiency
          </p>
        </div>

        <button
          type="button"
          className="yao-btn yao-btn-subtle"
          onClick={() => void resetStoreData("settings")}
        >
          <RotateCcw size={14} /> Reset Appearance
        </button>
      </div>

      {/* 1. Theme Presets */}
      <section className="yao-settings-card">
        <div className="yao-settings-head">
          <Sparkles size={17} />
          <div>
            <h2>Theme Presets</h2>
            <p>Start from a curated foundation, then fine-tune any token below</p>
          </div>
        </div>

        <div className="yao-preset-grid">
          {(Object.keys(THEME_PRESETS) as ThemePresetId[]).map((pid) => {
            const p = THEME_PRESETS[pid];
            const active = settings.preset === pid && !settings.retroPixelMode;
            return (
              <button
                key={pid}
                type="button"
                className={`yao-preset-card ${active ? "is-active" : ""}`}
                onClick={() => applyThemePreset(pid)}
              >
                <div className="yao-preset-swatches">
                  <span
                    style={{
                      background: p.patch.backgroundColor || "#0B0E17",
                    }}
                  />
                  <span
                    style={{
                      background: p.patch.surfaceColor || "#141927",
                    }}
                  />
                  <span
                    style={{
                      background: p.patch.accentColor || "#5B8CFF",
                    }}
                  />
                </div>
                <div className="yao-preset-name">{p.label}</div>
                <div className="yao-preset-desc">{p.subtitle}</div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 2. Color & Contrast */}
      <section className="yao-settings-card">
        <div className="yao-settings-head">
          <Palette size={17} />
          <div>
            <h2>
              Color & Contrast{" "}
              <span className="yao-mode-pill">
                {isLightHexColor(settings.backgroundColor)
                  ? "Light Mode Palettes"
                  : "Dark Mode Palettes"}
              </span>
            </h2>
            <p>
              Palettes adapt automatically to your active Light or Dark mode
              without resetting brightness
            </p>
          </div>
        </div>

        <div className="yao-palette-row">
          {COLOR_PALETTES.map((pal) => {
            const lightActive = isLightHexColor(settings.backgroundColor);
            const tone = lightActive ? pal.light : pal.dark;
            const displayName = lightActive ? pal.lightName : pal.darkName;
            const isSelected =
              settings.accentColor.toLowerCase() ===
                tone.accent.toLowerCase() &&
              settings.backgroundColor.toLowerCase() === tone.bg.toLowerCase();
            return (
              <button
                key={pal.id}
                type="button"
                className={`yao-palette-chip ${
                  isSelected ? "is-selected-chip" : ""
                }`}
                onClick={() =>
                  updateSettings({
                    accentColor: tone.accent,
                    backgroundColor: tone.bg,
                    surfaceColor: tone.surface,
                  })
                }
              >
                <span
                  className="yao-palette-dot"
                  style={{ backgroundColor: tone.accent }}
                />
                <span>{displayName}</span>
              </button>
            );
          })}
        </div>

        <div className="yao-settings-grid-2">
          <label className="yao-field-row">
            <span>Accent Color</span>
            <div className="yao-color-picker-wrap">
              <input
                type="color"
                value={settings.accentColor}
                onChange={(e) =>
                  updateSettings({ accentColor: e.target.value })
                }
              />
              <code>{settings.accentColor}</code>
            </div>
          </label>

          <label className="yao-field-row">
            <span>Background Color</span>
            <div className="yao-color-picker-wrap">
              <input
                type="color"
                value={settings.backgroundColor}
                onChange={(e) =>
                  updateSettings({ backgroundColor: e.target.value })
                }
              />
              <code>{settings.backgroundColor}</code>
            </div>
          </label>

          <label className="yao-field-row">
            <span>Surface Color</span>
            <div className="yao-color-picker-wrap">
              <input
                type="color"
                value={settings.surfaceColor}
                onChange={(e) =>
                  updateSettings({ surfaceColor: e.target.value })
                }
              />
              <code>{settings.surfaceColor}</code>
            </div>
          </label>

          <label className="yao-field-row">
            <span>Text Contrast</span>
            <select
              value={settings.textContrast}
              onChange={(e) =>
                updateSettings({
                  textContrast: e.target.value as "normal" | "high",
                })
              }
              className="yao-select-sm"
            >
              <option value="normal">Balanced Contrast</option>
              <option value="high">High Accessibility Contrast</option>
            </select>
          </label>
        </div>
      </section>

      {/* 3. Material & Shape */}
      <section className="yao-settings-card">
        <div className="yao-settings-head">
          <Sliders size={17} />
          <div>
            <h2>Material, Glass & Shape</h2>
            <p>Control translucency, blur depth, corner geometry, and spacing</p>
          </div>
        </div>

        <div className="yao-settings-grid-2">
          <label className="yao-toggle-row yao-liquid-highlight-row">
            <span>
              <Sparkles size={13} /> Liquid Glass Ultra (iOS Style — Higher GPU)
            </span>
            <input
              type="checkbox"
              checked={settings.liquidGlass}
              onChange={(e) => {
                const next = e.target.checked;
                updateSettings({
                  liquidGlass: next,
                  glassmorphism: next ? true : settings.glassmorphism,
                  transparency: next ? true : settings.transparency,
                  solidSurfaceMode: next ? false : settings.solidSurfaceMode,
                  disableTransparency: next
                    ? false
                    : settings.disableTransparency,
                  disableBackdropBlur: next
                    ? false
                    : settings.disableBackdropBlur,
                  blurIntensity:
                    next && settings.blurIntensity < 26
                      ? 30
                      : settings.blurIntensity,
                  surfaceOpacity:
                    next && settings.surfaceOpacity > 0.72
                      ? isLightHexColor(settings.backgroundColor)
                        ? 0.68
                        : 0.54
                      : settings.surfaceOpacity,
                });
              }}
            />
          </label>

          <label className="yao-toggle-row">
            <span>Glassmorphism Surfaces</span>
            <input
              type="checkbox"
              checked={settings.glassmorphism}
              onChange={(e) =>
                updateSettings({ glassmorphism: e.target.checked })
              }
            />
          </label>

          <label className="yao-toggle-row">
            <span>Surface Transparency</span>
            <input
              type="checkbox"
              checked={settings.transparency}
              onChange={(e) =>
                updateSettings({ transparency: e.target.checked })
              }
            />
          </label>

          <label className="yao-toggle-row">
            <span>Solid Opaque Surface Mode</span>
            <input
              type="checkbox"
              checked={settings.solidSurfaceMode}
              onChange={(e) =>
                updateSettings({ solidSurfaceMode: e.target.checked })
              }
            />
          </label>

          <label className="yao-toggle-row">
            <span>Frameless / Borderless Islands</span>
            <input
              type="checkbox"
              checked={Boolean(settings.borderlessMode)}
              onChange={(e) => {
                const next = e.target.checked;
                updateSettings({
                  borderlessMode: next,
                  liquidGlass: next ? false : settings.liquidGlass,
                  borderOpacity: next
                    ? 0
                    : settings.borderOpacity === 0
                    ? 0.42
                    : settings.borderOpacity,
                });
              }}
            />
          </label>

          <label className="yao-field-row">
            <span>UI Spacing Density</span>
            <select
              value={settings.density}
              onChange={(e) =>
                updateSettings({ density: e.target.value as UIDensity })
              }
              className="yao-select-sm"
            >
              <option value="compact">Compact</option>
              <option value="standard">Standard</option>
              <option value="spacious">Spacious</option>
            </select>
          </label>

          <label className="yao-slider-field">
            <div className="yao-slider-head">
              <span>Backdrop Blur Intensity</span>
              <strong>{settings.blurIntensity}px</strong>
            </div>
            <input
              type="range"
              min={0}
              max={38}
              value={settings.blurIntensity}
              onChange={(e) =>
                updateSettings({ blurIntensity: Number(e.target.value) })
              }
            />
          </label>

          <label className="yao-slider-field">
            <div className="yao-slider-head">
              <span>Surface Opacity</span>
              <strong>{Math.round(settings.surfaceOpacity * 100)}%</strong>
            </div>
            <input
              type="range"
              min={0.42}
              max={1}
              step={0.02}
              value={settings.surfaceOpacity}
              onChange={(e) =>
                updateSettings({ surfaceOpacity: Number(e.target.value) })
              }
            />
          </label>

          <label className="yao-slider-field">
            <div className="yao-slider-head">
              <span>Border & Slider Outline Opacity</span>
              <strong>
                {settings.borderlessMode
                  ? "0% (Borderless)"
                  : `${Math.round((settings.borderOpacity ?? 0.42) * 100)}%`}
              </strong>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={
                settings.borderlessMode ? 0 : settings.borderOpacity ?? 0.42
              }
              onChange={(e) => {
                const val = Number(e.target.value);
                updateSettings({
                  borderOpacity: val,
                  borderlessMode: val === 0 ? settings.borderlessMode : false,
                });
              }}
            />
          </label>

          <label className="yao-slider-field">
            <div className="yao-slider-head">
              <span>Global Corner Radius</span>
              <strong>{settings.cornerRadius}px</strong>
            </div>
            <input
              type="range"
              min={0}
              max={24}
              value={settings.cornerRadius}
              onChange={(e) =>
                updateSettings({ cornerRadius: Number(e.target.value) })
              }
            />
          </label>

          <label className="yao-slider-field">
            <div className="yao-slider-head">
              <span>Card Radius</span>
              <strong>{settings.cardRadius}px</strong>
            </div>
            <input
              type="range"
              min={0}
              max={26}
              value={settings.cardRadius}
              onChange={(e) =>
                updateSettings({ cardRadius: Number(e.target.value) })
              }
            />
          </label>

          <label className="yao-slider-field">
            <div className="yao-slider-head">
              <span>Button Radius</span>
              <strong>{settings.buttonRadius}px</strong>
            </div>
            <input
              type="range"
              min={0}
              max={22}
              value={settings.buttonRadius}
              onChange={(e) =>
                updateSettings({ buttonRadius: Number(e.target.value) })
              }
            />
          </label>

          <label className="yao-slider-field">
            <div className="yao-slider-head">
              <span>Control / Pill Radius</span>
              <strong>
                {settings.controlRadius >= 100
                  ? "Pill"
                  : `${settings.controlRadius}px`}
              </strong>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.min(100, settings.controlRadius)}
              onChange={(e) => {
                const v = Number(e.target.value);
                updateSettings({ controlRadius: v >= 96 ? 999 : v });
              }}
            />
          </label>
        </div>
      </section>

      {/* 4. Layout & Motion */}
      <section className="yao-settings-card">
        <div className="yao-settings-head">
          <Layout size={17} />
          <div>
            <h2>Layout, Visualizer & Motion</h2>
            <p>Configure panels, sidebar width, spectrum style, and transitions</p>
          </div>
        </div>

        <div className="yao-settings-grid-2">
          <label className="yao-slider-field">
            <div className="yao-slider-head">
              <span>Sidebar Width</span>
              <strong>{settings.sidebarWidth}px</strong>
            </div>
            <input
              type="range"
              min={196}
              max={300}
              value={settings.sidebarWidth}
              disabled={settings.compactSidebar}
              onChange={(e) =>
                updateSettings({ sidebarWidth: Number(e.target.value) })
              }
            />
          </label>

          <label className="yao-field-row">
            <span>Animation Intensity</span>
            <select
              value={settings.animationLevel}
              onChange={(e) =>
                updateSettings({
                  animationLevel: e.target.value as AnimationLevel,
                })
              }
              className="yao-select-sm"
            >
              <option value="full">Full Fluid Animations</option>
              <option value="reduced">Reduced Animations</option>
              <option value="minimal">Minimal Micro-transitions</option>
              <option value="none">Disable Decorative Animations</option>
            </select>
          </label>

          <label className="yao-toggle-row">
            <span>Compact Icon-Only Sidebar</span>
            <input
              type="checkbox"
              checked={settings.compactSidebar}
              onChange={(e) =>
                updateSettings({ compactSidebar: e.target.checked })
              }
            />
          </label>

          <label className="yao-toggle-row">
            <span>Show Right-Side Now Playing Panel</span>
            <input
              type="checkbox"
              checked={settings.showNowPlayingPanel}
              onChange={(e) =>
                updateSettings({ showNowPlayingPanel: e.target.checked })
              }
            />
          </label>

          <label className="yao-toggle-row">
            <span>Show Bottom Spectrum Visualizer</span>
            <input
              type="checkbox"
              checked={settings.showVisualizer}
              onChange={(e) =>
                updateSettings({ showVisualizer: e.target.checked })
              }
            />
          </label>

          <label className="yao-field-row">
            <span>Visualizer Style</span>
            <select
              value={settings.visualizerStyle}
              onChange={(e) =>
                updateSettings({
                  visualizerStyle: e.target.value as VisualizerStyle,
                })
              }
              className="yao-select-sm"
            >
              <option value="bars">Frequency Bars</option>
              <option value="wave">Smooth Waveform</option>
              <option value="dots">Symmetric Dots</option>
              <option value="off">Off</option>
            </select>
          </label>

          <label className="yao-field-row">
            <span>Player Bar Density</span>
            <select
              value={settings.playerBarDensity}
              onChange={(e) =>
                updateSettings({
                  playerBarDensity: e.target.value as UIDensity,
                })
              }
              className="yao-select-sm"
            >
              <option value="compact">Compact (68px)</option>
              <option value="standard">Standard (80px)</option>
              <option value="spacious">Spacious (92px)</option>
            </select>
          </label>

          <label className="yao-field-row">
            <span>Now Playing Artwork Size</span>
            <select
              value={settings.artworkSize}
              onChange={(e) =>
                updateSettings({
                  artworkSize: e.target.value as
                    | "compact"
                    | "standard"
                    | "spacious",
                })
              }
              className="yao-select-sm"
            >
              <option value="compact">Compact</option>
              <option value="standard">Standard</option>
              <option value="spacious">Spacious</option>
            </select>
          </label>
        </div>
      </section>

      {/* 5. Dedicated Performance Section */}
      <section className="yao-settings-card">
        <div className="yao-settings-head">
          <Gauge size={17} />
          <div>
            <h2>Performance & Hardware Efficiency</h2>
            <p>
              Every switch directly disables GPU compositing layers or active
              JavaScript animation loops
            </p>
          </div>
        </div>

        <div className="yao-settings-grid-2">
          <label className="yao-toggle-row">
            <span>Disable Surface Transparency</span>
            <input
              type="checkbox"
              checked={settings.disableTransparency}
              onChange={(e) =>
                updateSettings({ disableTransparency: e.target.checked })
              }
            />
          </label>

          <label className="yao-toggle-row">
            <span>Disable Backdrop Blur Filters</span>
            <input
              type="checkbox"
              checked={settings.disableBackdropBlur}
              onChange={(e) =>
                updateSettings({ disableBackdropBlur: e.target.checked })
              }
            />
          </label>

          <label className="yao-toggle-row">
            <span>Disable Reactive Artwork Beat Glow</span>
            <input
              type="checkbox"
              checked={settings.disableAnimatedArtwork}
              onChange={(e) =>
                updateSettings({ disableAnimatedArtwork: e.target.checked })
              }
            />
          </label>

          <label className="yao-toggle-row">
            <span>Disable Audio Visualizer Loop</span>
            <input
              type="checkbox"
              checked={settings.disableVisualizer}
              onChange={(e) =>
                updateSettings({ disableVisualizer: e.target.checked })
              }
            />
          </label>

          <label className="yao-toggle-row">
            <span>Reduce Transition Intensity</span>
            <input
              type="checkbox"
              checked={settings.reduceAnimationIntensity}
              onChange={(e) =>
                updateSettings({ reduceAnimationIntensity: e.target.checked })
              }
            />
          </label>

          <label className="yao-toggle-row">
            <span>Disable Ambient Background Glow</span>
            <input
              type="checkbox"
              checked={settings.reduceBackgroundEffects}
              onChange={(e) =>
                updateSettings({ reduceBackgroundEffects: e.target.checked })
              }
            />
          </label>

          <label className="yao-toggle-row">
            <span>Force Compact List Layouts</span>
            <input
              type="checkbox"
              checked={settings.useCompactLayouts}
              onChange={(e) =>
                updateSettings({ useCompactLayouts: e.target.checked })
              }
            />
          </label>

          <label className="yao-toggle-row">
            <span>Limit Fallback Artwork Gradients</span>
            <input
              type="checkbox"
              checked={settings.limitArtworkProcessing}
              onChange={(e) =>
                updateSettings({ limitArtworkProcessing: e.target.checked })
              }
            />
          </label>

          <label className="yao-toggle-row">
            <span>
              <Zap size={13} /> Retro Pixel Mode (7-Click Y Logo Easter Egg)
            </span>
            <input
              type="checkbox"
              checked={settings.retroPixelMode}
              onChange={(e) =>
                updateSettings({ retroPixelMode: e.target.checked })
              }
            />
          </label>
        </div>
      </section>

      {/* 6. Audio Engine Compatibility */}
      <section className="yao-settings-card">
        <div className="yao-settings-head">
          <Music2 size={17} />
          <div>
            <h2>WebView Audio Codec Diagnostics</h2>
            <p>Live local playback engine check on this system&apos;s WebView</p>
          </div>
        </div>

        <div className="yao-format-grid">
          {formatSupport.map((f) => (
            <div key={f.format} className="yao-format-card">
              <div className="yao-bold">{f.format}</div>
              <div className="yao-muted-sm">{f.extension}</div>
              <span className={`yao-support-pill is-${f.supportLevel}`}>
                {f.supportLevel === "probably"
                  ? "Supported"
                  : f.supportLevel === "maybe"
                  ? "System Dependent"
                  : "Unsupported"}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* 7. Database-less Local JSON Storage */}
      <section className="yao-settings-card">
        <div className="yao-settings-head">
          <HardDrive size={17} />
          <div>
            <h2>Local JSON Storage (No Database)</h2>
            <p>
              All data lives strictly inside local JSON files — zero SQLite,
              zero cloud servers, and your original audio files are never modified
            </p>
          </div>
        </div>

        {storageInfo && (
          <div className="yao-storage-box">
            <div className="yao-storage-path">
              <span>AppData Root:</span>
              <code>{storageInfo.appDataDir}</code>
            </div>

            <div className="yao-json-list">
              {storageInfo.jsonFiles.map((jf) => (
                <div key={jf.name} className="yao-json-pill">
                  <span>{jf.name}</span>
                  <strong>
                    {jf.exists ? formatBytes(jf.sizeBytes) : "empty"}
                  </strong>
                </div>
              ))}
              <div className="yao-json-pill">
                <span>Artwork Cache ({storageInfo.artworkCount} files)</span>
                <strong>{formatBytes(storageInfo.artworkBytes)}</strong>
              </div>
            </div>

            <div className="yao-header-btn-group">
              <button
                type="button"
                className="yao-btn yao-btn-subtle"
                onClick={() => void handleClearArtworkCache()}
              >
                Clear Artwork Cache
              </button>

              {!confirmResetAll ? (
                <button
                  type="button"
                  className="yao-btn yao-btn-danger-outline"
                  onClick={() => setConfirmResetAll(true)}
                >
                  <Trash2 size={14} /> Reset All Local Yao Data
                </button>
              ) : (
                <div className="yao-confirm-inline">
                  <span>Reset all Yao JSON stores?</span>
                  <button
                    type="button"
                    className="yao-btn yao-btn-danger"
                    onClick={() => {
                      void resetStoreData("all");
                      setConfirmResetAll(false);
                    }}
                  >
                    Confirm Reset
                  </button>
                  <button
                    type="button"
                    className="yao-btn yao-btn-ghost"
                    onClick={() => setConfirmResetAll(false)}
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
