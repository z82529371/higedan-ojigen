import type { ResolvedOuenPoint } from "../types";
import type { AlignmentState } from "./alignment";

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

export function insertChorusEchoes(lyricText: string, chorusParts: readonly string[]): string {
  let result = lyricText;
  for (const part of chorusParts) {
    if (!part || result.includes(part)) continue;
    const inner = part.replace(/^[(\uFF08]\s*|\s*[)\uFF09]$/g, "").trim();
    if (inner && result.includes(inner)) {
      result = result.split(inner).join(`${inner} ${part}`);
    } else {
      result = `${result} ${part}`;
    }
  }
  return result;
}

export function removeChorusEchoes(lyricText: string, echoParts: readonly string[]): string {
  let result = lyricText;
  for (const part of echoParts) {
    if (!part || !result.includes(part)) continue;
    const escaped = part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    result = result
      .replace(new RegExp(`\\s*${escaped}`, "g"), "")
      .replace(/\s{2,}/g, " ")
      .trim();
  }
  return result;
}

export function extractEchoParts(point: ResolvedOuenPoint): string[] {
  return point.actions
    .map((a) => a.text)
    .filter((t): t is string => typeof t === "string" && /^[(\uFF08].*[)\uFF09]$/.test(t));
}

export function stripEchoesFromAlignment(
  alignment: AlignmentState,
  point: ResolvedOuenPoint,
  echoParts: readonly string[],
): AlignmentState {
  if (echoParts.length === 0) return alignment;
  let changed = false;
  const updatedLyrics = alignment.lyrics.map((l) => {
    if (!(l.start < point.end && l.end > point.start)) return l;
    const cleaned = removeChorusEchoes(l.text, echoParts);
    if (cleaned === l.text) return l;
    changed = true;
    return { ...l, text: cleaned };
  });
  return changed ? { ...alignment, lyrics: updatedLyrics } : alignment;
}

export function applyOuenLyricUpdates(
  alignment: AlignmentState,
  point: ResolvedOuenPoint,
  editedLyric?: { lineIndex: number; text: string },
  appendChorus?: boolean,
  appendClap?: boolean,
  oldPoint?: ResolvedOuenPoint,
): AlignmentState {
  let nextAlignment = alignment;
  if (editedLyric && editedLyric.text.trim() && alignment.lyrics[editedLyric.lineIndex]) {
    const trimmedLyric = editedLyric.text.trim();
    const updatedLyrics = alignment.lyrics.map((l, idx) =>
      idx === editedLyric.lineIndex ? { ...l, text: trimmedLyric } : l,
    );
    nextAlignment = { ...alignment, lyrics: updatedLyrics };
  }

  if (oldPoint) {
    const newTexts = new Set(point.actions.map((a) => a.text).filter((t): t is string => Boolean(t)));
    const staleEchoParts = extractEchoParts(oldPoint).filter((t) => !newTexts.has(t));
    nextAlignment = stripEchoesFromAlignment(nextAlignment, oldPoint, staleEchoParts);
  }

  const partsToAppend = [
    ...(appendChorus
      ? point.actions
          .filter((a): a is Extract<ResolvedOuenPoint["actions"][number], { type: "chorus" }> => a.type === "chorus" && Boolean(a.text))
          .map((a) => a.text!)
      : []),
    ...(appendClap
      ? point.actions
          .filter((a): a is Extract<ResolvedOuenPoint["actions"][number], { type: "clap" }> => a.type === "clap" && Boolean(a.text))
          .map((a) => a.text!)
      : []),
  ];

  if (partsToAppend.length > 0) {
    const targetIdx =
      editedLyric &&
      nextAlignment.lyrics[editedLyric.lineIndex] &&
      partsToAppend.some((p) => !nextAlignment.lyrics[editedLyric.lineIndex].text.includes(p))
        ? editedLyric.lineIndex
        : nextAlignment.lyrics.findIndex(
            (l) => l.start < point.end && l.end > point.start && partsToAppend.some((p) => !l.text.includes(p)),
          );
    if (targetIdx >= 0) {
      const updatedLyrics = nextAlignment.lyrics.map((l, idx) =>
        idx === targetIdx ? { ...l, text: insertChorusEchoes(l.text, partsToAppend) } : l,
      );
      nextAlignment = { ...nextAlignment, lyrics: updatedLyrics };
    }
  }

  return nextAlignment;
}
