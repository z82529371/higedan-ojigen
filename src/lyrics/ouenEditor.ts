import type { OuenAction, OuenActionType, ResolvedOuenPoint } from "../types";
import type { AlignmentState } from "./alignment";

export type AddOuenResult =
  | { ok: true; ouenPoints: ResolvedOuenPoint[] }
  | { ok: false; error: string };

export type SongOuenUpdateResult =
  | { ok: true; ouenPoints: ResolvedOuenPoint[]; alignment: AlignmentState }
  | { ok: false; error: string };

export const ECHO_WRAP_REGEX = /^[(\uFF08].*[)\uFF09]$/;

export function isWrappedEcho(text: string): boolean {
  return ECHO_WRAP_REGEX.test(text);
}

export function wrapEcho(text: string): string {
  return isWrappedEcho(text) ? text : `(${text})`;
}

export function toggleWrappedEcho(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return text;
  return isWrappedEcho(trimmed) ? trimmed.slice(1, -1) : `(${trimmed})`;
}

export function analyzeChorusAppend(chorusText: string, activeLyricText: string) {
  const parts = chorusText
    .trim()
    .split("、")
    .map((p) => p.trim())
    .filter(Boolean);
  if (!activeLyricText || parts.length === 0) {
    return { missing: [] as string[], echoable: [] as string[] };
  }
  const missing = parts.filter((p) => !activeLyricText.includes(p));
  if (missing.length > 0) {
    return { missing, echoable: [] as string[] };
  }
  const echoable = parts.filter(
    (p) =>
      activeLyricText.includes(p) &&
      !isWrappedEcho(p) &&
      !activeLyricText.includes(`(${p})`),
  );
  return { missing: [] as string[], echoable };
}

export function validateOuenActions(
  actions: readonly OuenAction[],
  gestures?: readonly string[],
): string | null {
  if (actions.length === 0) {
    return "至少需要一個應援動作";
  }
  for (const action of actions) {
    if (action.type === "gesture") {
      if (!action.gesture.trim()) {
        return "請選擇或輸入手勢";
      }
      if (gestures) {
        const missing = action.gesture
          .split(" ")
          .filter((part) => part.length > 0)
          .find((part) => !gestures.includes(part));
        if (missing !== undefined) {
          return `手勢「${missing}」不在手勢目錄內`;
        }
      }
    } else if (action.type === "clap") {
      if (!action.pattern.trim()) {
        return "請輸入拍手樣式";
      }
    }
  }
  return null;
}

export interface OuenFormValues {
  enabledTypes: Set<OuenActionType>;
  chorusText: string;
  romaji: string;
  gestureValue?: string;
  gestureText: string;
  clapValue?: string;
  clapText: string;
  appendClapToLyric: boolean;
}

export function pointToFormValues(point: ResolvedOuenPoint): OuenFormValues | null {
  if (point.actions.length === 0) return null;
  const enabledTypes = new Set(point.actions.map((a) => a.type));
  const chorusActions = point.actions.filter(
    (a): a is Extract<OuenAction, { type: "chorus" }> => a.type === "chorus",
  );
  const chorusTexts = chorusActions.filter((a) => Boolean(a.text)).map((a) => a.text!);
  const chorusRomajis = chorusActions.filter((a) => Boolean(a.romaji)).map((a) => a.romaji!);
  const gestureAction = point.actions.find(
    (a): a is Extract<OuenAction, { type: "gesture" }> => a.type === "gesture",
  );
  const clapAction = point.actions.find(
    (a): a is Extract<OuenAction, { type: "clap" }> => a.type === "clap",
  );

  return {
    enabledTypes,
    chorusText: chorusTexts.join("、"),
    romaji: chorusRomajis.join("、"),
    gestureValue: gestureAction?.gesture,
    gestureText: gestureAction?.text ?? "",
    clapValue: clapAction?.pattern,
    clapText: clapAction?.text ?? "",
    appendClapToLyric: Boolean(clapAction?.text && isWrappedEcho(clapAction.text)),
  };
}

export interface OuenFormDraft {
  start: number;
  end: number;
  enabledTypes: ReadonlySet<OuenActionType>;
  chorusText: string;
  romaji: string;
  gestureValue: string;
  gestureText: string;
  clapValue: string;
  clapText: string;
  appendToLyric: boolean;
  appendEchoToLyric: boolean;
  appendClapToLyric: boolean;
  lyricDraft: string;
  draftRange?: { lineIndex?: number; text?: string } | null;
}

export type BuiltOuenDraftResult =
  | {
      ok: true;
      point: ResolvedOuenPoint;
      appendChorus: boolean;
      appendClap: boolean;
      editedLyric?: { lineIndex: number; text: string };
    }
  | { ok: false; error: string };

export function analyzeClapAppend(
  clapValue: string,
  clapText: string,
  activeLyricText: string,
): { eligible: boolean; wrapped: string } {
  const trimmedClap = clapValue.trim();
  const wrapped = trimmedClap ? wrapEcho(trimmedClap) : "";
  const trimmedClapText = clapText.trim();
  const eligible =
    Boolean(wrapped) &&
    Boolean(activeLyricText) &&
    (!trimmedClapText || trimmedClapText === wrapped || isWrappedEcho(trimmedClapText)) &&
    !activeLyricText.includes(wrapped);
  return { eligible, wrapped };
}

export function buildOuenPointFromForm(draft: OuenFormDraft): BuiltOuenDraftResult {
  const trimmedChorus = draft.chorusText.trim();
  const actions: OuenAction[] = [];

  if (draft.enabledTypes.has("chorus")) {
    const chorusParts = trimmedChorus
      ? trimmedChorus
          .split("、")
          .map((p) => p.trim())
          .filter(Boolean)
      : [];
    if (chorusParts.length > 1) {
      const romajiParts = draft.romaji.trim()
        ? draft.romaji
            .trim()
            .split("、")
            .map((r) => r.trim())
        : [];
      actions.push(
        ...chorusParts.map((part, idx) => ({
          type: "chorus" as const,
          text: part,
          ...(romajiParts[idx] ? { romaji: romajiParts[idx] } : {}),
        })),
      );
    } else {
      actions.push({
        type: "chorus",
        ...(trimmedChorus ? { text: trimmedChorus } : {}),
        ...(draft.romaji.trim() ? { romaji: draft.romaji.trim() } : {}),
      });
    }
  }

  if (draft.enabledTypes.has("gesture")) {
    const g = draft.gestureValue.trim();
    if (!g) {
      return { ok: false, error: "請選擇或輸入手勢" };
    }
    const gText = draft.gestureText.trim();
    actions.push({
      type: "gesture",
      gesture: g,
      ...(gText ? { text: gText } : {}),
    });
  }

  if (draft.enabledTypes.has("clap")) {
    const p = draft.clapValue.trim();
    if (!p) {
      return { ok: false, error: "請輸入拍手樣式" };
    }
    const cText = draft.clapText.trim();
    actions.push({
      type: "clap",
      pattern: p,
      ...(cText ? { text: cText } : {}),
    });
  }

  const activeLyricText = draft.lyricDraft.trim() || draft.draftRange?.text || "";
  const { missing: missingChorusParts, echoable: echoableParts } = draft.enabledTypes.has("chorus")
    ? analyzeChorusAppend(trimmedChorus, activeLyricText)
    : { missing: [], echoable: [] };
  const shouldAppendEcho = echoableParts.length > 0 && draft.appendEchoToLyric;
  const appendChorus = (draft.appendToLyric && missingChorusParts.length > 0) || shouldAppendEcho;

  const clapAnalysis = draft.enabledTypes.has("clap")
    ? analyzeClapAppend(draft.clapValue, draft.clapText, activeLyricText)
    : { eligible: false, wrapped: "" };
  const wrappedClap = clapAnalysis.wrapped;
  const appendClap = clapAnalysis.eligible && draft.appendClapToLyric;

  const finalActions = actions.map((a) => {
    if (shouldAppendEcho && a.type === "chorus" && a.text && echoableParts.includes(a.text)) {
      return { ...a, text: wrapEcho(a.text) };
    }
    if (appendClap && a.type === "clap") {
      return { ...a, text: wrappedClap };
    }
    return a;
  });

  const editedLyric =
    draft.draftRange?.lineIndex !== undefined &&
    draft.lyricDraft.trim() &&
    draft.lyricDraft.trim() !== draft.draftRange.text
      ? { lineIndex: draft.draftRange.lineIndex, text: draft.lyricDraft.trim() }
      : undefined;

  return {
    ok: true,
    point: { start: draft.start, end: draft.end, actions: finalActions },
    appendChorus,
    appendClap,
    editedLyric,
  };
}

export function prepareDuplicateOuenPoint(
  point: ResolvedOuenPoint,
  start: number,
  end: number,
): { point: ResolvedOuenPoint; appendChorus: boolean; appendClap: boolean } {
  const clonedActions = point.actions.map((a) => ({ ...a }));
  const appendChorus = clonedActions.some(
    (a) => a.type === "chorus" && Boolean(a.text) && isWrappedEcho(a.text!),
  );
  const appendClap = clonedActions.some(
    (a) => a.type === "clap" && Boolean(a.text) && isWrappedEcho(a.text!),
  );
  return {
    point: { start, end, actions: clonedActions },
    appendChorus,
    appendClap,
  };
}

export function addOuenPoint(
  existing: readonly ResolvedOuenPoint[],
  candidate: ResolvedOuenPoint,
): AddOuenResult {
  const start = Number(candidate.start.toFixed(2));
  const end = Number(candidate.end.toFixed(2));
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start) {
    return { ok: false, error: "結束秒數必須大於開始秒數" };
  }
  const actionError = validateOuenActions(candidate.actions);
  if (actionError) {
    return { ok: false, error: actionError };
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
    .filter((t): t is string => typeof t === "string" && isWrappedEcho(t));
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

export interface OuenLyricSyncOptions {
  editedLyric?: { lineIndex: number; text: string };
  appendChorus?: boolean;
  appendClap?: boolean;
}

export function addOuenWithLyrics(
  alignment: AlignmentState,
  ouenPoints: readonly ResolvedOuenPoint[],
  point: ResolvedOuenPoint,
  options?: OuenLyricSyncOptions,
): SongOuenUpdateResult {
  const res = addOuenPoint(ouenPoints, point);
  if (!res.ok) return res;
  const nextAlignment = applyOuenLyricUpdates(
    alignment,
    point,
    options?.editedLyric,
    options?.appendChorus,
    options?.appendClap,
  );
  return { ok: true, ouenPoints: res.ouenPoints, alignment: nextAlignment };
}

export function updateOuenWithLyrics(
  alignment: AlignmentState,
  ouenPoints: readonly ResolvedOuenPoint[],
  oldStart: number,
  oldEnd: number,
  updated: ResolvedOuenPoint,
  options?: OuenLyricSyncOptions,
): SongOuenUpdateResult {
  const oldPoint = ouenPoints.find((p) => p.start === oldStart && p.end === oldEnd);
  const res = updateOuenPoint(ouenPoints, oldStart, oldEnd, updated);
  if (!res.ok) return res;
  const nextAlignment = applyOuenLyricUpdates(
    alignment,
    updated,
    options?.editedLyric,
    options?.appendChorus,
    options?.appendClap,
    oldPoint,
  );
  return { ok: true, ouenPoints: res.ouenPoints, alignment: nextAlignment };
}

export function removeOuenWithLyrics(
  alignment: AlignmentState,
  ouenPoints: readonly ResolvedOuenPoint[],
  start: number,
  end: number,
): { ouenPoints: ResolvedOuenPoint[]; alignment: AlignmentState } {
  const removed = ouenPoints.find((p) => p.start === start && p.end === end);
  const nextOuenPoints = removeOuenPoint(ouenPoints, start, end);
  const nextAlignment = removed
    ? stripEchoesFromAlignment(alignment, removed, extractEchoParts(removed))
    : alignment;
  return { ouenPoints: nextOuenPoints, alignment: nextAlignment };
}
