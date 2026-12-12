import { useCallback, useEffect, useRef, useState } from "react";
import type { LyricLine } from "../types";

export function currentLineIndex(time: number, lyrics: readonly LyricLine[]): number | null {
  for (let i = 0; i < lyrics.length; i++) {
    const line = lyrics[i];
    if (time >= line.start && time < line.end) {
      return i;
    }
  }
  return null;
}

export function activeLineIndices(time: number, lyrics: readonly LyricLine[]): Set<number> {
  const active = new Set<number>();
  for (let i = 0; i < lyrics.length; i++) {
    const line = lyrics[i];
    if (time >= line.start && time < line.end) {
      active.add(i);
    }
  }
  return active;
}

export function clampTime(time: number, duration: number): number {
  return Math.max(0, Math.min(duration || time, time));
}

function shouldHandlePlaybackShortcut(
  targetTagName: string | undefined,
  inputType?: string,
): boolean {
  if (targetTagName === "TEXTAREA") return false;
  if (targetTagName === "INPUT") {
    return inputType === "range";
  }
  return true;
}

export function canHandleGlobalShortcut(
  e: Pick<KeyboardEvent, "metaKey" | "ctrlKey" | "altKey" | "repeat" | "target">,
  options: { allowRangeInput?: boolean; allowRepeat?: boolean } = {},
): boolean {
  if (e.metaKey || e.ctrlKey || e.altKey) return false;
  if (!options.allowRepeat && e.repeat) return false;
  const target = e.target as HTMLElement | null;
  if (!target) return true;
  if (target.isContentEditable || target.tagName === "SELECT") return false;
  const inputType = target instanceof HTMLInputElement ? target.type : undefined;
  if (options.allowRangeInput) {
    return shouldHandlePlaybackShortcut(target.tagName, inputType);
  }
  return target.tagName !== "INPUT" && target.tagName !== "TEXTAREA";
}

export interface AudioElementLike {
  preload: string;
  readonly readyState: number;
  readonly duration: number;
  readonly seeking: boolean;
  readonly paused: boolean;
  currentTime: number;
  playbackRate: number;
  play(): Promise<void>;
  pause(): void;
  addEventListener(type: string, listener: () => void): void;
  removeEventListener(type: string, listener: () => void): void;
}

export interface AudioPlaybackCallbacks {
  onTime: (time: number) => void;
  onDuration: (duration: number) => void;
  onPlayingChange: (playing: boolean) => void;
  onEndedChange: (ended: boolean) => void;
}

/**
 * Encapsulates HTMLAudioElement lifecycle, pending seeks before metadata loads,
 * and frame synchronization so seek behavior is testable without a DOM.
 */
export function createAudioPlaybackController(el: AudioElementLike, callbacks: AudioPlaybackCallbacks) {
  let pendingSeek: number | null = null;
  let knownDuration = 0;
  let ended = false;
  let disposed = false;

  el.preload = "auto";

  const finiteDuration = () => (Number.isFinite(el.duration) ? el.duration : 0);

  const applyPendingSeek = () => {
    if (pendingSeek === null || el.readyState < 1) return;
    const target = clampTime(pendingSeek, finiteDuration());
    pendingSeek = null;
    el.currentTime = target;
    callbacks.onTime(target);
  };

  const onLoadedMetadata = () => {
    knownDuration = finiteDuration();
    callbacks.onDuration(knownDuration);
    applyPendingSeek();
  };

  const onCanPlay = () => {
    applyPendingSeek();
  };

  const onSeeked = () => {
    if (pendingSeek === null) {
      callbacks.onTime(el.currentTime);
    }
  };

  const onEnded = () => {
    ended = true;
    callbacks.onPlayingChange(false);
    callbacks.onEndedChange(true);
  };

  const onError = () => {
    callbacks.onPlayingChange(false);
  };

  el.addEventListener("loadedmetadata", onLoadedMetadata);
  el.addEventListener("canplay", onCanPlay);
  el.addEventListener("seeked", onSeeked);
  el.addEventListener("ended", onEnded);
  el.addEventListener("error", onError);

  const seekTo = (time: number) => {
    const effectiveDuration = knownDuration || finiteDuration();
    const clamped = clampTime(time, effectiveDuration);
    if (el.readyState < 1) {
      pendingSeek = clamped;
    } else {
      pendingSeek = null;
      el.currentTime = clamped;
    }
    ended = false;
    callbacks.onTime(clamped);
    callbacks.onEndedChange(false);
  };

  const play = () => {
    if (ended) {
      pendingSeek = null;
      el.currentTime = 0;
      ended = false;
      callbacks.onEndedChange(false);
    }
    if (el.paused) {
      applyPendingSeek();
      el.play().catch(() => {
        if (!disposed) {
          callbacks.onPlayingChange(false);
        }
      });
      callbacks.onPlayingChange(true);
    }
  };

  const togglePlay = () => {
    if (el.paused || ended) {
      play();
    } else {
      el.pause();
      callbacks.onPlayingChange(false);
    }
  };

  const seekBy = (delta: number) => {
    const baseTime = pendingSeek ?? el.currentTime;
    seekTo(baseTime + delta);
  };

  const replay = () => {
    pendingSeek = null;
    el.currentTime = 0;
    ended = false;
    callbacks.onTime(0);
    callbacks.onEndedChange(false);
    if (el.paused) {
      el.play().catch(() => {
        if (!disposed) {
          callbacks.onPlayingChange(false);
        }
      });
      callbacks.onPlayingChange(true);
    }
  };

  const syncFrame = () => {
    if (!el.seeking && pendingSeek === null) {
      callbacks.onTime(el.currentTime);
    }
  };

  const getExactTime = (fallbackTime: number) => {
    if (pendingSeek !== null) return pendingSeek;
    if (el.seeking) return fallbackTime;
    return el.currentTime;
  };

  const dispose = () => {
    disposed = true;
    el.pause();
    el.removeEventListener("loadedmetadata", onLoadedMetadata);
    el.removeEventListener("canplay", onCanPlay);
    el.removeEventListener("seeked", onSeeked);
    el.removeEventListener("ended", onEnded);
    el.removeEventListener("error", onError);
    pendingSeek = null;
  };

  return { play, seekTo, togglePlay, seekBy, replay, syncFrame, getExactTime, dispose };
}

export interface UseAudioPlayerOptions {
  autoPlay?: boolean;
  onEnded?: () => void;
}

export function useAudioPlayer(audioUrl: string, options?: UseAudioPlayerOptions) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const controllerRef = useRef<ReturnType<typeof createAudioPlaybackController> | null>(null);
  const onEndedRef = useRef(options?.onEnded);
  onEndedRef.current = options?.onEnded;
  const autoPlay = Boolean(options?.autoPlay);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speed, setSpeed] = useState(1);

  useEffect(() => {
    const el = new Audio(audioUrl);
    const controller = createAudioPlaybackController(el, {
      onTime: setCurrentTime,
      onDuration: setDuration,
      onPlayingChange: setIsPlaying,
      onEndedChange: (ended) => {
        if (ended) onEndedRef.current?.();
      },
    });
    audioRef.current = el;
    controllerRef.current = controller;
    if (autoPlay) {
      controller.play();
    }
    return () => {
      controller.dispose();
      controllerRef.current = null;
      audioRef.current = null;
    };
  }, [audioUrl, autoPlay]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = speed;
    }
  }, [speed, audioUrl]);

  useEffect(() => {
    if (!isPlaying) {
      return;
    }
    let raf = 0;
    const loop = () => {
      controllerRef.current?.syncFrame();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying]);

  const seekTo = useCallback((time: number) => {
    controllerRef.current?.seekTo(time);
  }, []);

  const togglePlay = useCallback(() => {
    controllerRef.current?.togglePlay();
  }, []);

  const seekBy = useCallback((delta: number) => {
    controllerRef.current?.seekBy(delta);
  }, []);

  const replay = useCallback(() => {
    controllerRef.current?.replay();
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!canHandleGlobalShortcut(e, { allowRangeInput: true, allowRepeat: true })) return;

      if (e.code === "Space" || e.key === " ") {
        e.preventDefault();
        e.stopPropagation();
        if (!e.repeat) {
          togglePlay();
        }
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        seekBy(-5);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        seekBy(5);
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (!canHandleGlobalShortcut(e, { allowRangeInput: true, allowRepeat: true })) return;
      if (e.code === "Space" || e.key === " ") {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("keyup", handleKeyUp, true);
    return () => {
      window.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("keyup", handleKeyUp, true);
    };
  }, [togglePlay, seekBy]);

  const getExactTime = useCallback(
    () => controllerRef.current?.getExactTime(currentTime) ?? currentTime,
    [currentTime],
  );

  return {
    isPlaying,
    currentTime,
    duration,
    speed,
    setSpeed,
    seekTo,
    togglePlay,
    seekBy,
    replay,
    getExactTime,
  };
}
