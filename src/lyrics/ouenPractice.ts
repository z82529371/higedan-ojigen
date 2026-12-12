import { useCallback, useEffect, useMemo, useState } from "react";
import type { ResolvedOuenPoint } from "../types";

export const OUEN_LEAD_IN_SECONDS = 3;

export interface OuenLoopBounds {
  start: number;
  end: number;
}

export type OuenPracticeSegment = OuenLoopBounds;

/**
 * Merges consecutive ouen points whose gap is under `maxGapSeconds` (default 3s lead-in)
 * into a single continuous practice segment regardless of action type.
 */
export function groupOuenPracticeSegments(
  points: readonly OuenPracticeSegment[],
  maxGapSeconds = OUEN_LEAD_IN_SECONDS,
): OuenPracticeSegment[] {
  if (points.length === 0) return [];
  const sorted = [...points].sort((a, b) => a.start - b.start);
  const segments: OuenPracticeSegment[] = [{ start: sorted[0].start, end: sorted[0].end }];
  for (let i = 1; i < sorted.length; i++) {
    const prev = segments[segments.length - 1];
    const curr = sorted[i];
    if (curr.start - prev.end < maxGapSeconds) {
      prev.end = Math.max(prev.end, curr.end);
    } else {
      segments.push({ start: curr.start, end: curr.end });
    }
  }
  return segments;
}

/**
 * Returns the loop interval for a single ouen point, including the pre-entry lead-in.
 */
export function getOuenLoopBounds(
  point: Pick<ResolvedOuenPoint, "start" | "end">,
  leadInSeconds = OUEN_LEAD_IN_SECONDS,
): OuenLoopBounds {
  return {
    start: Math.max(0, point.start - leadInSeconds),
    end: point.end,
  };
}

/**
 * Finds the index of the ouen point currently active or in its 3s lead-in window,
 * falling back to the nearest upcoming point (or last point if past all).
 */
export function findTargetOuenIndex(
  points: readonly OuenPracticeSegment[],
  currentTime: number,
  leadInSeconds = OUEN_LEAD_IN_SECONDS,
): number | null {
  if (points.length === 0) return null;

  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (currentTime >= Math.max(0, p.start - leadInSeconds) && currentTime < p.end) {
      return i;
    }
  }

  for (let i = 0; i < points.length; i++) {
    if (points[i].start > currentTime) {
      return i;
    }
  }

  return points.length - 1;
}

/**
 * Returns the seek target (start - leadIn) for jumping to the previous ouen point.
 * If currently inside or just past a point's lead-in, jumps to the one before it;
 * if well into an active point, restarts the current point first.
 */
export function findPrevOuenTarget(
  points: readonly OuenPracticeSegment[],
  currentTime: number,
  leadInSeconds = OUEN_LEAD_IN_SECONDS,
): number | null {
  if (points.length === 0) return null;

  for (let i = points.length - 1; i >= 0; i--) {
    const leadStart = Math.max(0, points[i].start - leadInSeconds);
    if (currentTime > leadStart + 1.5) {
      return leadStart;
    }
  }

  return Math.max(0, points[0].start - leadInSeconds);
}

/**
 * Returns the seek target (start - leadIn) for jumping to the next ouen point.
 */
export function findNextOuenTarget(
  points: readonly OuenPracticeSegment[],
  currentTime: number,
  leadInSeconds = OUEN_LEAD_IN_SECONDS,
): number | null {
  if (points.length === 0) return null;

  for (let i = 0; i < points.length; i++) {
    const leadStart = Math.max(0, points[i].start - leadInSeconds);
    if (leadStart > currentTime + 0.1) {
      return leadStart;
    }
  }

  return null;
}

export interface OuenLoopTransition {
  nextLoopIndex: number | null;
  seekTarget: number | null;
}

export function stepOuenLoop(
  points: readonly OuenPracticeSegment[],
  loopOuenIndex: number | null,
  isPlaying: boolean,
  currentTime: number,
): OuenLoopTransition {
  if (loopOuenIndex === null || !isPlaying) {
    return { nextLoopIndex: loopOuenIndex, seekTarget: null };
  }
  const point = points[loopOuenIndex];
  if (!point) {
    return { nextLoopIndex: null, seekTarget: null };
  }
  const bounds = getOuenLoopBounds(point);
  if (currentTime >= bounds.end) {
    return { nextLoopIndex: loopOuenIndex, seekTarget: bounds.start };
  }
  return { nextLoopIndex: loopOuenIndex, seekTarget: null };
}

export function toggleOuenLoop(
  points: readonly OuenPracticeSegment[],
  loopOuenIndex: number | null,
  currentTime: number,
): OuenLoopTransition {
  if (loopOuenIndex !== null) {
    return { nextLoopIndex: null, seekTarget: null };
  }
  const idx = findTargetOuenIndex(points, currentTime);
  if (idx === null) {
    return { nextLoopIndex: null, seekTarget: null };
  }
  const bounds = getOuenLoopBounds(points[idx]);
  const seekTarget = currentTime < bounds.start || currentTime >= bounds.end ? bounds.start : null;
  return { nextLoopIndex: idx, seekTarget };
}

export function getActiveOuenNumber(
  points: readonly OuenPracticeSegment[],
  loopOuenIndex: number | null,
  currentTime: number,
): number | null {
  if (loopOuenIndex !== null && points[loopOuenIndex]) {
    return loopOuenIndex + 1;
  }
  const idx = findTargetOuenIndex(points, currentTime);
  return idx !== null ? idx + 1 : null;
}

export function useOuenPracticeLoop(
  ouenPoints: readonly ResolvedOuenPoint[],
  currentTime: number,
  isPlaying: boolean,
  seekTo: (time: number) => void,
  onJump?: () => void,
) {
  const [loopOuenIndex, setLoopOuenIndex] = useState<number | null>(null);
  const segments = useMemo(() => groupOuenPracticeSegments(ouenPoints), [ouenPoints]);

  useEffect(() => {
    const transition = stepOuenLoop(segments, loopOuenIndex, isPlaying, currentTime);
    if (transition.nextLoopIndex !== loopOuenIndex) {
      setLoopOuenIndex(transition.nextLoopIndex);
    }
    if (transition.seekTarget !== null) {
      seekTo(transition.seekTarget);
    }
  }, [loopOuenIndex, isPlaying, currentTime, segments, seekTo]);

  const prevOuen = useCallback(() => {
    const target = findPrevOuenTarget(segments, currentTime);
    if (target !== null) {
      setLoopOuenIndex(null);
      seekTo(target);
      onJump?.();
    }
  }, [segments, currentTime, seekTo, onJump]);

  const nextOuen = useCallback(() => {
    const target = findNextOuenTarget(segments, currentTime);
    if (target !== null) {
      setLoopOuenIndex(null);
      seekTo(target);
      onJump?.();
    }
  }, [segments, currentTime, seekTo, onJump]);

  const toggleLoopOuen = useCallback(() => {
    const transition = toggleOuenLoop(segments, loopOuenIndex, currentTime);
    setLoopOuenIndex(transition.nextLoopIndex);
    if (transition.seekTarget !== null) {
      seekTo(transition.seekTarget);
      onJump?.();
    }
  }, [loopOuenIndex, segments, currentTime, seekTo, onJump]);

  const activeOuenNumber = useMemo(
    () => getActiveOuenNumber(segments, loopOuenIndex, currentTime),
    [segments, loopOuenIndex, currentTime],
  );

  return {
    isLoopingOuen: loopOuenIndex !== null,
    activeOuenNumber,
    ouenCount: segments.length,
    prevOuen,
    nextOuen,
    toggleLoopOuen,
  };
}
