import React, { useEffect, useRef } from "react";
import { yaoAudioEngine } from "../../services/audioEngine";
import { VisualizerStyle } from "../../types/music";

interface SpectrumVisualizerProps {
  isPlaying: boolean;
  enabled: boolean;
  styleMode: VisualizerStyle;
  accentColor: string;
  retroPixel?: boolean;
  width?: number;
  height?: number;
}

const BAR_COUNT = 24;

function restingBarValue(idx: number): number {
  return 0.085 + 0.032 * Math.sin(idx * 0.58 + 0.4);
}

/**
 * Fluid Web Audio Canvas visualizer with smooth attack/decay interpolation.
 * Rises organically when playback starts, glides softly to rest when paused,
 * and halts requestAnimationFrame completely once settled to preserve 0% idle CPU.
 */
export const SpectrumVisualizer: React.FC<SpectrumVisualizerProps> = ({
  isPlaying,
  enabled,
  styleMode,
  accentColor,
  retroPixel = false,
  width = 168,
  height = 30,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const smoothedRef = useRef<Float32Array | null>(null);
  const playBlendRef = useRef<number>(0);
  const phaseRef = useRef<number>(0);

  if (!smoothedRef.current) {
    const init = new Float32Array(BAR_COUNT);
    for (let i = 0; i < BAR_COUNT; i++) {
      init[i] = restingBarValue(i);
    }
    smoothedRef.current = init;
  }

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    if (!enabled || styleMode === "off") {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    const smoothed = smoothedRef.current!;
    const bins = new Uint8Array(32);
    let rafId = 0;

    const drawFrame = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Smoothly ramp overall play energy up on Play and down on Pause
      const targetBlend = isPlaying ? 1 : 0;
      const blendRate = isPlaying ? 0.075 : 0.085;
      playBlendRef.current += (targetBlend - playBlendRef.current) * blendRate;
      const blend = playBlendRef.current;

      phaseRef.current += 0.045 + blend * 0.065;
      const phase = phaseRef.current;

      let hasLiveAudio = false;
      let nonZeroSum = 0;
      if (isPlaying) {
        hasLiveAudio = yaoAudioEngine.readFrequencyData(bins);
        for (let i = 0; i < BAR_COUNT; i++) {
          nonZeroSum += bins[i];
        }
      }

      let maxDelta = Math.abs(targetBlend - blend);

      for (let i = 0; i < BAR_COUNT; i++) {
        const rest = restingBarValue(i);
        let activeVal = rest;
        if (isPlaying) {
          if (hasLiveAudio && nonZeroSum > 0) {
            // Slight perceptual curve so quiet & mid frequencies dance smoothly
            const norm = bins[i] / 255;
            activeVal = Math.pow(norm, 0.88);
          } else {
            activeVal =
              0.2 +
              0.24 * Math.abs(Math.sin(phase + i * 0.42)) +
              0.12 * Math.abs(Math.cos(phase * 1.5 - i * 0.25));
          }
        }

        const desired = rest * (1 - blend) + activeVal * blend;
        const current = smoothed[i];
        // Faster liquid rise on attack, gentle cushioned gravity on decay
        const coeff = desired > current ? 0.24 : 0.105;
        const next = current + (desired - current) * coeff;
        smoothed[i] = next;

        const delta = Math.abs(desired - next);
        if (delta > maxDelta) maxDelta = delta;
      }

      const gap = 3;
      const barW = Math.max(2, (canvas.width - gap * (BAR_COUNT - 1)) / BAR_COUNT);
      ctx.fillStyle = accentColor;
      ctx.strokeStyle = accentColor;

      if (retroPixel) {
        for (let i = 0; i < BAR_COUNT; i++) {
          const v = smoothed[i];
          const segments = Math.max(1, Math.round(v * 6));
          const segH = 3;
          const segGap = 2;
          const x = Math.floor(i * (barW + gap));
          for (let s = 0; s < segments; s++) {
            const y = canvas.height - (s + 1) * (segH + segGap);
            ctx.globalAlpha = (0.32 + blend * 0.48) * (s >= 4 ? 1.15 : 0.9);
            ctx.fillRect(x, y, Math.floor(barW), segH);
          }
        }
      } else if (styleMode === "bars") {
        for (let i = 0; i < BAR_COUNT; i++) {
          const v = smoothed[i];
          const h = Math.max(2.6, v * (canvas.height - 2));
          const x = i * (barW + gap);
          const y = (canvas.height - h) / 2;
          ctx.globalAlpha = 0.28 + blend * 0.27 + v * 0.45;
          ctx.beginPath();
          ctx.roundRect(x, y, barW, h, 2);
          ctx.fill();
        }
      } else if (styleMode === "wave") {
        ctx.lineWidth = 2;
        ctx.lineJoin = "round";
        ctx.lineCap = "round";
        ctx.globalAlpha = 0.35 + blend * 0.58;
        ctx.beginPath();
        for (let i = 0; i < BAR_COUNT; i++) {
          const v = smoothed[i];
          const x = (i / (BAR_COUNT - 1)) * canvas.width;
          const amp = (v - 0.08) * (canvas.height * 0.68);
          const y = canvas.height / 2 + Math.sin(phase + i * 0.48) * amp;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      } else if (styleMode === "dots") {
        for (let i = 0; i < BAR_COUNT; i++) {
          const v = smoothed[i];
          const x = i * (barW + gap) + barW / 2;
          const offset = Math.max(0, (v - 0.07) * (canvas.height * 0.4));
          ctx.globalAlpha = 0.32 + blend * 0.33 + v * 0.35;
          ctx.beginPath();
          ctx.arc(x, canvas.height / 2 - offset, 1.9, 0, Math.PI * 2);
          ctx.fill();
          if (offset > 0.6) {
            ctx.beginPath();
            ctx.arc(x, canvas.height / 2 + offset, 1.9, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      ctx.globalAlpha = 1;

      // Keep animating while playing OR while smoothly settling to rest after pause
      if (isPlaying || maxDelta > 0.0025 || blend > 0.006) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    rafId = window.requestAnimationFrame(drawFrame);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [isPlaying, enabled, styleMode, accentColor, retroPixel]);

  if (!enabled || styleMode === "off") return null;

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      className="yao-visualizer-canvas"
      aria-hidden="true"
    />
  );
};
