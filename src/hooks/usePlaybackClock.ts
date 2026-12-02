import { useEffect, useState } from "react";
import { AudioEngineSnapshot, yaoAudioEngine } from "../services/audioEngine";

/**
 * Dedicated hook for components that actually render current playback time
 * (BottomPlayerBar seek slider, NowPlayingPanel progress/synced lyrics, Home Continue card).
 * Keeping this isolated prevents Library/Playlist/Album track lists from re-rendering
 * 5-10 times per second during playback.
 */
export function usePlaybackClock(): AudioEngineSnapshot {
  const [snap, setSnap] = useState<AudioEngineSnapshot>(() =>
    yaoAudioEngine.getSnapshot()
  );

  useEffect(() => {
    return yaoAudioEngine.subscribe((next) => {
      setSnap(next);
    });
  }, []);

  return snap;
}
