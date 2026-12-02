import { FormatSupportInfo, Track } from "../types/music";
import { toAssetUrl } from "./tauriBridge";

export interface AudioEngineSnapshot {
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  isBuffering: boolean;
  error: string | null;
}

type SnapshotListener = (snap: AudioEngineSnapshot) => void;
type EndedListener = () => void;
type DurationResolvedListener = (trackPath: string, durationSec: number) => void;

/**
 * Persistent singleton Audio Controller that lives outside React components.
 * Navigating between pages never recreates or interrupts playback.
 */
class YaoAudioEngine {
  private audio: HTMLAudioElement | null = null;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private freqBuffer: Uint8Array | null = null;
  private webAudioConnected = false;

  private currentTrackPath: string | null = null;
  private retriedWithoutCors = false;

  private snapshot: AudioEngineSnapshot = {
    isPlaying: false,
    currentTime: 0,
    duration: 0,
    isBuffering: false,
    error: null,
  };

  private listeners = new Set<SnapshotListener>();
  private endedListeners = new Set<EndedListener>();
  private durationListeners = new Set<DurationResolvedListener>();

  private ensureAudio(): HTMLAudioElement {
    if (this.audio) return this.audio;
    const el = new Audio();
    el.preload = "metadata";
    el.crossOrigin = "anonymous";

    el.addEventListener("play", () => {
      this.updateSnapshot({ isPlaying: true, error: null });
    });

    el.addEventListener("pause", () => {
      this.updateSnapshot({ isPlaying: false });
    });

    el.addEventListener("waiting", () => {
      this.updateSnapshot({ isBuffering: true });
    });

    el.addEventListener("playing", () => {
      this.updateSnapshot({ isPlaying: true, isBuffering: false, error: null });
    });

    el.addEventListener("canplay", () => {
      this.updateSnapshot({ isBuffering: false });
    });

    el.addEventListener("loadedmetadata", () => {
      const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 0;
      this.updateSnapshot({ duration: dur, isBuffering: false });
      if (dur > 0 && this.currentTrackPath) {
        const p = this.currentTrackPath;
        this.durationListeners.forEach((cb) => cb(p, dur));
      }
    });

    el.addEventListener("durationchange", () => {
      const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 0;
      if (dur > 0) {
        this.updateSnapshot({ duration: dur });
      }
    });

    el.addEventListener("timeupdate", () => {
      this.updateSnapshot({ currentTime: el.currentTime || 0 });
    });

    el.addEventListener("ended", () => {
      this.updateSnapshot({ isPlaying: false });
      this.endedListeners.forEach((cb) => cb());
    });

    el.addEventListener("error", () => {
      // If anonymous CORS blocked a local scheme, seamlessly retry once without crossOrigin
      if (!this.retriedWithoutCors && el.crossOrigin === "anonymous" && el.src) {
        this.retriedWithoutCors = true;
        const savedSrc = el.src;
        el.removeAttribute("crossorigin");
        el.src = savedSrc;
        el.load();
        void el.play().catch(() => {});
        return;
      }

      const code = el.error?.code;
      let msg = "Unable to play this audio file.";
      if (code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED) {
        msg = "Audio format or codec is not supported by the system WebView, or file is missing.";
      } else if (code === MediaError.MEDIA_ERR_DECODE) {
        msg = "Audio stream appears corrupted or could not be decoded.";
      } else if (code === MediaError.MEDIA_ERR_NETWORK) {
        msg = "Local audio file could not be accessed on disk.";
      }
      this.updateSnapshot({ isPlaying: false, isBuffering: false, error: msg });
    });

    this.audio = el;
    return el;
  }

  private ensureAnalyser(): AnalyserNode | null {
    if (typeof window === "undefined") return null;
    const el = this.ensureAudio();
    // Only attach MediaElementSource when crossOrigin didn't have to be stripped
    if (this.retriedWithoutCors) return null;

    if (!this.audioCtx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!Ctx) return null;
      try {
        this.audioCtx = new Ctx();
      } catch {
        return null;
      }
    }

    if (!this.webAudioConnected && this.audioCtx) {
      try {
        this.analyser = this.audioCtx.createAnalyser();
        this.analyser.fftSize = 128;
        this.analyser.smoothingTimeConstant = 0.83;
        this.sourceNode = this.audioCtx.createMediaElementSource(el);
        this.sourceNode.connect(this.analyser);
        this.analyser.connect(this.audioCtx.destination);
        this.freqBuffer = new Uint8Array(this.analyser.frequencyBinCount);
        this.webAudioConnected = true;
      } catch {
        // Fallback smoothly: audio continues playing through standard output
        return null;
      }
    }

    if (this.audioCtx && this.audioCtx.state === "suspended") {
      void this.audioCtx.resume().catch(() => {});
    }

    return this.analyser;
  }

  private updateSnapshot(patch: Partial<AudioEngineSnapshot>) {
    this.snapshot = { ...this.snapshot, ...patch };
    this.listeners.forEach((cb) => cb(this.snapshot));
  }

  public getSnapshot(): AudioEngineSnapshot {
    return this.snapshot;
  }

  public subscribe(cb: SnapshotListener): () => void {
    this.listeners.add(cb);
    cb(this.snapshot);
    return () => {
      this.listeners.delete(cb);
    };
  }

  public onEnded(cb: EndedListener): () => void {
    this.endedListeners.add(cb);
    return () => {
      this.endedListeners.delete(cb);
    };
  }

  public onDurationResolved(cb: DurationResolvedListener): () => void {
    this.durationListeners.add(cb);
    return () => {
      this.durationListeners.delete(cb);
    };
  }

  public async loadTrack(
    track: Track,
    autoPlay = true,
    startPositionSec = 0
  ): Promise<void> {
    const el = this.ensureAudio();
    const resolvedUrl = track.browserBlobUrl || toAssetUrl(track.path);
    if (!resolvedUrl) {
      this.updateSnapshot({
        isPlaying: false,
        error: "Invalid audio path.",
      });
      return;
    }

    this.currentTrackPath = track.path;
    this.retriedWithoutCors = false;
    if (!this.webAudioConnected) {
      el.crossOrigin = "anonymous";
    }

    el.pause();
    el.src = resolvedUrl;
    el.load();

    this.updateSnapshot({
      currentTime: startPositionSec > 0 ? startPositionSec : 0,
      duration: track.durationSec > 0 ? track.durationSec : 0,
      isBuffering: true,
      error: null,
    });

    if (startPositionSec > 0) {
      const applyStart = () => {
        if (el.duration > startPositionSec) {
          el.currentTime = startPositionSec;
        }
        el.removeEventListener("loadedmetadata", applyStart);
      };
      el.addEventListener("loadedmetadata", applyStart);
    }

    if (autoPlay) {
      this.ensureAnalyser();
      try {
        await el.play();
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Playback could not be started.";
        if (!message.toLowerCase().includes("interrupted")) {
          this.updateSnapshot({ isPlaying: false, isBuffering: false, error: message });
        }
      }
    } else {
      this.updateSnapshot({ isPlaying: false, isBuffering: false });
    }
  }

  public async play(): Promise<void> {
    const el = this.ensureAudio();
    if (!el.src) return;
    this.ensureAnalyser();
    try {
      await el.play();
    } catch {
      // Handled by audio error event if unsupported
    }
  }

  public pause(): void {
    if (!this.audio) return;
    this.audio.pause();
  }

  public async togglePlay(): Promise<void> {
    if (this.snapshot.isPlaying) {
      this.pause();
    } else {
      await this.play();
    }
  }

  public seek(timeSec: number): void {
    const el = this.ensureAudio();
    if (!Number.isFinite(timeSec)) return;
    const max =
      Number.isFinite(el.duration) && el.duration > 0
        ? el.duration
        : this.snapshot.duration;
    const clamped = Math.max(0, max > 0 ? Math.min(timeSec, max) : timeSec);
    try {
      el.currentTime = clamped;
      this.updateSnapshot({ currentTime: clamped });
    } catch {
      // Ignore seek before metadata ready
    }
  }

  public setVolume(volume: number, muted: boolean): void {
    const el = this.ensureAudio();
    const clamped = Math.max(0, Math.min(1, volume));
    el.volume = clamped;
    el.muted = muted;
  }

  /**
   * Reads live frequency bins [0..255] when playing and Web Audio analyser is active.
   * Returns false if paused or unavailable so visualizers do zero unnecessary work.
   */
  public readFrequencyData(target: Uint8Array): boolean {
    if (!this.snapshot.isPlaying) return false;
    const analyser = this.analyser || this.ensureAnalyser();
    if (!analyser || !this.freqBuffer) return false;
    analyser.getByteFrequencyData(this.freqBuffer as Uint8Array<ArrayBuffer>);
    const len = Math.min(target.length, this.freqBuffer.length);
    for (let i = 0; i < len; i++) {
      target[i] = this.freqBuffer[i];
    }
    return true;
  }

  /** Returns normalized bass energy [0..1] for subtle reactive album artwork glow */
  public readBassEnergy(): number {
    if (!this.snapshot.isPlaying || !this.analyser || !this.freqBuffer) return 0;
    this.analyser.getByteFrequencyData(this.freqBuffer as Uint8Array<ArrayBuffer>);
    let sum = 0;
    const bins = Math.min(8, this.freqBuffer.length);
    for (let i = 0; i < bins; i++) {
      sum += this.freqBuffer[i];
    }
    return Math.min(1, sum / (bins * 255));
  }
}

export const yaoAudioEngine = new YaoAudioEngine();

export function detectAudioFormatSupport(): FormatSupportInfo[] {
  if (typeof document === "undefined") return [];
  const probe = document.createElement("audio");
  const candidates: Array<{ format: string; extension: string; mimes: string[] }> = [
    { format: "MP3", extension: ".mp3", mimes: ["audio/mpeg", "audio/mp3"] },
    { format: "WAV", extension: ".wav", mimes: ["audio/wav", "audio/wave"] },
    { format: "FLAC", extension: ".flac", mimes: ["audio/flac", "audio/x-flac"] },
    {
      format: "M4A / AAC",
      extension: ".m4a / .aac",
      mimes: ['audio/mp4; codecs="mp4a.40.2"', "audio/aac", "audio/x-m4a"],
    },
    {
      format: "OGG Vorbis",
      extension: ".ogg",
      mimes: ['audio/ogg; codecs="vorbis"', "audio/ogg"],
    },
    {
      format: "Opus",
      extension: ".opus",
      mimes: ['audio/ogg; codecs="opus"', "audio/webm; codecs=opus"],
    },
  ];

  return candidates.map((c) => {
    let best: "probably" | "maybe" | "unsupported" = "unsupported";
    let matchedMime = c.mimes[0];
    for (const m of c.mimes) {
      const res = probe.canPlayType(m);
      if (res === "probably") {
        best = "probably";
        matchedMime = m;
        break;
      } else if (res === "maybe" && best === "unsupported") {
        best = "maybe";
        matchedMime = m;
      }
    }
    return {
      format: c.format,
      extension: c.extension,
      mime: matchedMime,
      supportLevel: best,
    };
  });
}
