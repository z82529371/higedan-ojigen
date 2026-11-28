import type { ResolvedOuenPoint } from "../types";

export type AddOuenResult =
  | { ok: true; ouenPoints: ResolvedOuenPoint[] }
  | { ok: false; error: string };

export function addOuenPoint(
  existing: readonly ResolvedOuenPoint[],
  candidate: ResolvedOuenPoint,
): AddOuenResult {
  const start = Number(candidate.start.toFixed(2));
  const end = Number(candidate.end.toFixed(2));
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start) {
    return { ok: false, error: "結束秒數必須大於開始秒數" };
  }
  if (candidate.actions.length === 0) {
    return { ok: false, error: "至少需要一個應援動作" };
  }

  const overlap = existing.find((p) => p.start < end && p.end > start);
  if (overlap) {
    return {
      ok: false,
      error: `時間與既有應援點重疊（${overlap.start.toFixed(1)}s–${overlap.end.toFixed(1)}s）`,
    };
  }

  const next = [...existing, { start, end, actions: candidate.actions }].sort((a, b) => a.start - b.start);
  return { ok: true, ouenPoints: next };
}

export function removeOuenPoint(
  existing: readonly ResolvedOuenPoint[],
  start: number,
  end: number,
): ResolvedOuenPoint[] {
  return existing.filter((p) => !(p.start === start && p.end === end));
}

export function updateOuenPoint(
  existing: readonly ResolvedOuenPoint[],
  oldStart: number,
  oldEnd: number,
  updated: ResolvedOuenPoint,
): AddOuenResult {
  const target = existing.find((p) => p.start === oldStart && p.end === oldEnd);
  if (!target) {
    return { ok: false, error: "找不到要修改的應援點" };
  }
  const others = removeOuenPoint(existing, oldStart, oldEnd);
  return addOuenPoint(others, updated);
}

export function updateOuenPointTime(
  existing: readonly ResolvedOuenPoint[],
  oldStart: number,
  oldEnd: number,
  newStart: number,
  newEnd: number,
): AddOuenResult {
  const target = existing.find((p) => p.start === oldStart && p.end === oldEnd);
  if (!target) {
    return { ok: false, error: "找不到要修改的應援點" };
  }
  return updateOuenPoint(existing, oldStart, oldEnd, {
    ...target,
    start: newStart,
    end: newEnd,
  });
}
