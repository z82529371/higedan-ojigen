import type { ResolvedOuenPoint } from "../types";

export const OUEN_LEAD_IN_SECONDS = 3;

export interface OuenLoopBounds {
  start: number;
  end: number;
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
  points: readonly ResolvedOuenPoint[],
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
  points: readonly ResolvedOuenPoint[],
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
  points: readonly ResolvedOuenPoint[],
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
