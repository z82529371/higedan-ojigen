import { useCallback, useEffect, useRef, useState } from "react";
import type { buildOuenRows } from "./projection";
import {
  createSpringScrollController,
  isElementInVisibleLyricsArea,
  readClampedVisibleCenterScrollTop,
  type SpringScrollController,
} from "./smoothScroll";

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

interface UseLyricsAutoScrollOptions {
  rows: readonly ReturnType<typeof buildOuenRows>[number][];
  currentIndex: number | null;
  currentTime: number;
  isPlaying: boolean;
  followSignal: number;
  onSeek: (time: number) => void;
}

/**
 * Coordinates lyric auto-scrolling, user-scroll pause detection, and
 * "jump to active line" visibility behind a single interface.
 */
export function useLyricsAutoScroll({
  rows,
  currentIndex,
  currentTime,
  isPlaying,
  followSignal,
  onSeek,
}: UseLyricsAutoScrollOptions) {
  const rowRefs = useRef<(HTMLDivElement | null)[]>([]);
  const programmaticScrollUntilRef = useRef(0);
  const lastProgrammaticScrollYRef = useRef(0);
  const springScrollRef = useRef<SpringScrollController | null>(null);
  const prevFollowSignalRef = useRef(followSignal);
  const pendingTimeFallbackRef = useRef(false);
  const currentTimeRef = useRef(currentTime);
  currentTimeRef.current = currentTime;
  const [autoScrollPaused, setAutoScrollPaused] = useState(false);
  const [activeRowVisible, setActiveRowVisible] = useState(true);

  if (springScrollRef.current === null) {
    springScrollRef.current = createSpringScrollController({
      onFrame: () => {
        programmaticScrollUntilRef.current = Date.now() + 250;
        lastProgrammaticScrollYRef.current = window.scrollY;
      },
      onComplete: () => {
        programmaticScrollUntilRef.current = Date.now() + 250;
        lastProgrammaticScrollYRef.current = window.scrollY;
      },
    });
  }

  const findScrollRowIndex = useCallback(
    (lineIndex: number | null, allowTimeFallback: boolean): number => {
      if (lineIndex !== null) {
        return rows.findIndex((r) => r.kind === "line" && r.lineIndex === lineIndex);
      }
      if (!allowTimeFallback) return -1;
      const t = currentTimeRef.current;
      const standaloneIdx = rows.findIndex(
        (r) =>
          r.kind === "standalone" &&
          t >= Math.max(0, r.point.start - 3) &&
          t < r.point.end,
      );
      if (standaloneIdx >= 0) return standaloneIdx;
      return rows.findIndex((r) => (r.kind === "line" ? r.line.start : r.time) >= t);
    },
    [rows],
  );

  const scrollToRow = useCallback(
    (lineIndex: number | null, allowTimeFallback: boolean) => {
      const idx = findScrollRowIndex(lineIndex, allowTimeFallback);
      if (idx < 0) return;
      const el = rowRefs.current[idx];
      if (!el) return;

      if (prefersReducedMotion()) {
        springScrollRef.current?.cancel();
        programmaticScrollUntilRef.current = Date.now() + 250;
        el.scrollIntoView({ block: "center", behavior: "auto" });
        lastProgrammaticScrollYRef.current = window.scrollY;
        return;
      }

      const targetTop = readClampedVisibleCenterScrollTop(el);
      springScrollRef.current?.scrollTo(targetTop);
    },
    [findScrollRowIndex],
  );

  useEffect(() => () => springScrollRef.current?.cancel(), []);

  useEffect(() => {
    const followTriggered = followSignal !== prevFollowSignalRef.current;
    prevFollowSignalRef.current = followSignal;
    if (followTriggered && autoScrollPaused) {
      pendingTimeFallbackRef.current = true;
      setAutoScrollPaused(false);
      return;
    }
    if (autoScrollPaused && !followTriggered) return;
    const allowTimeFallback = followTriggered || pendingTimeFallbackRef.current;
    pendingTimeFallbackRef.current = false;
    scrollToRow(currentIndex, allowTimeFallback);
  }, [currentIndex, followSignal, autoScrollPaused, scrollToRow]);

  useEffect(() => {
    if (!isPlaying || currentIndex === null) return;

    const pauseOnUserScroll = () => {
      springScrollRef.current?.cancel();
      programmaticScrollUntilRef.current = 0;
      setAutoScrollPaused(true);
    };
    const handleScroll = () => {
      if (springScrollRef.current?.isAnimating()) return;
      if (Date.now() <= programmaticScrollUntilRef.current) return;
      if (Math.abs(window.scrollY - lastProgrammaticScrollYRef.current) < 3) return;
      setAutoScrollPaused(true);
    };

    window.addEventListener("wheel", pauseOnUserScroll, { passive: true });
    window.addEventListener("touchmove", pauseOnUserScroll, { passive: true });
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      window.removeEventListener("wheel", pauseOnUserScroll);
      window.removeEventListener("touchmove", pauseOnUserScroll);
      window.removeEventListener("scroll", handleScroll);
    };
  }, [isPlaying, currentIndex]);

  useEffect(() => {
    if (!autoScrollPaused || currentIndex === null) {
      setActiveRowVisible(true);
      return;
    }

    const updateVisibility = () => {
      const idx = findScrollRowIndex(currentIndex, false);
      const el = idx >= 0 ? rowRefs.current[idx] : null;
      setActiveRowVisible(el ? isElementInVisibleLyricsArea(el) : false);
    };

    updateVisibility();
    window.addEventListener("scroll", updateVisibility, { passive: true });
    window.addEventListener("resize", updateVisibility, { passive: true });
    return () => {
      window.removeEventListener("scroll", updateVisibility);
      window.removeEventListener("resize", updateVisibility);
    };
  }, [autoScrollPaused, currentIndex, findScrollRowIndex]);

  const jumpToActive = useCallback(() => {
    setAutoScrollPaused(false);
  }, []);

  const seekAndFollow = useCallback(
    (time: number) => {
      setAutoScrollPaused(false);
      onSeek(time);
    },
    [onSeek],
  );

  return {
    rowRefs,
    showJumpToActive: autoScrollPaused && currentIndex !== null && !activeRowVisible,
    jumpToActive,
    seekAndFollow,
  };
}
