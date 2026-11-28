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

export function shouldHandlePlaybackShortcut(
  targetTagName: string | undefined,
  inputType?: string,
): boolean {
  if (targetTagName === "TEXTAREA") return false;
  if (targetTagName === "INPUT") {
    return inputType === "range";
  }
  return true;
}

export function useAudioPlayer(audioUrl: string) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [ended, setEnded] = useState(false);

  useEffect(() => {
    const el = new Audio(audioUrl);
    el.preload = "metadata";
    const onLoadedMetadata = () => setDuration(el.duration);
    const onEnded = () => {
      setIsPlaying(false);
      setEnded(true);
    };
    const onError = () => {
      setIsPlaying(false);
    };
    el.addEventListener("loadedmetadata", onLoadedMetadata);
    el.addEventListener("ended", onEnded);
    el.addEventListener("error", onError);
    audioRef.current = el;
    return () => {
      el.pause();
      el.removeEventListener("loadedmetadata", onLoadedMetadata);
      el.removeEventListener("ended", onEnded);
      el.removeEventListener("error", onError);
      audioRef.current = null;
    };
  }, [audioUrl]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = speed;
    }
  }, [speed]);

  useEffect(() => {
    if (!isPlaying) {
      return;
    }
    let raf = 0;
    const loop = () => {
      setCurrentTime(audioRef.current?.currentTime ?? 0);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying]);

  const seekTo = useCallback(
    (time: number) => {
      const audio = audioRef.current;
      if (!audio) return;
      const clamped = clampTime(time, duration);
      audio.currentTime = clamped;
      setCurrentTime(clamped);
      setEnded(false);
    },
    [duration],
  );

  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (ended) {
      audio.currentTime = 0;
      setEnded(false);
    }
    if (audio.paused) {
      void audio.play();
      setIsPlaying(true);
    } else {
      audio.pause();
      setIsPlaying(false);
    }
  }, [ended]);

  const seekBy = useCallback(
    (delta: number) => {
      const audio = audioRef.current;
      if (audio) {
        seekTo(audio.currentTime + delta);
      }
    },
    [seekTo],
  );

  const replay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = 0;
    setCurrentTime(0);
    setEnded(false);
    if (audio.paused) {
      void audio.play();
      setIsPlaying(true);
    }
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      const inputType = target instanceof HTMLInputElement ? target.type : undefined;
      if (!shouldHandlePlaybackShortcut(tag, inputType)) return;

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
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      const inputType = target instanceof HTMLInputElement ? target.type : undefined;
      if (!shouldHandlePlaybackShortcut(tag, inputType)) return;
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

  const getExactTime = useCallback(() => audioRef.current?.currentTime ?? currentTime, [currentTime]);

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
