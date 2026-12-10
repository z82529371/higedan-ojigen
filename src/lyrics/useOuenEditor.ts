import { useCallback, useEffect, useRef, useState } from "react";
import type { OuenActionType, ResolvedOuenPoint } from "../types";
import {
  analyzeChorusAppend,
  analyzeClapAppend,
  buildOuenPointFromForm,
  pointToFormValues,
  prepareDuplicateOuenPoint,
  type OuenLyricSyncOptions,
} from "./ouenEditor";
import { formatTimestampInput, parseTimestampInput } from "../time/format";

export const CLAP_PRESETS = [
  "👏 👏",
  "👏 👏👏",
  "👏 👏 👏 👏",
  "👏   👏   👏👏   👏",
  "👏 👏 👏 👏 👏 👏 👏 👏",
];

export interface OuenDraftRange {
  start: number;
  end: number;
  lineIndex?: number;
  text?: string;
}

export interface OuenEditorFormState {
  editingTarget: { start: number; end: number } | null;
  startStr: string;
  endStr: string;
  enabledTypes: Set<OuenActionType>;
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
}

function createInitialFormState(defaultGesture: string): OuenEditorFormState {
  return {
    editingTarget: null,
    startStr: "0:00.00",
    endStr: "0:05.00",
    enabledTypes: new Set(["chorus"]),
    chorusText: "",
    romaji: "",
    gestureValue: defaultGesture,
    gestureText: "",
    clapValue: CLAP_PRESETS[1],
    clapText: "",
    appendToLyric: true,
    appendEchoToLyric: false,
    appendClapToLyric: false,
    lyricDraft: "",
  };
}

function clearActionTextFields(prev: OuenEditorFormState): OuenEditorFormState {
  return {
    ...prev,
    chorusText: "",
    romaji: "",
    gestureText: "",
    clapText: "",
    appendEchoToLyric: false,
    appendClapToLyric: false,
  };
}

function applyPointToForm(
  prev: OuenEditorFormState,
  point: ResolvedOuenPoint,
  asEdit: boolean,
): OuenEditorFormState | null {
  const values = pointToFormValues(point);
  if (!values) return null;
  return {
    ...prev,
    editingTarget: asEdit ? { start: point.start, end: point.end } : null,
    startStr: asEdit ? formatTimestampInput(point.start) : prev.startStr,
    endStr: asEdit ? formatTimestampInput(point.end) : prev.endStr,
    enabledTypes: values.enabledTypes,
    chorusText: values.chorusText,
    romaji: values.romaji,
    gestureValue: values.gestureValue ?? prev.gestureValue,
    gestureText: values.gestureText,
    clapValue: values.clapValue ?? prev.clapValue,
    clapText: values.clapText,
    appendClapToLyric: values.appendClapToLyric,
  };
}

interface UseOuenEditorOptions {
  open: boolean;
  ouenPoints: ResolvedOuenPoint[];
  gestures: string[];
  draftRange: OuenDraftRange | null;
  onClose: () => void;
  onAddOuen: (point: ResolvedOuenPoint, options?: OuenLyricSyncOptions) => string | null;
  onUpdateOuen: (
    oldStart: number,
    oldEnd: number,
    updated: ResolvedOuenPoint,
    options?: OuenLyricSyncOptions,
  ) => string | null;
}

/**
 * Owns OuenEditorPanel's form state, draftRange auto-matching, derived chorus/clap
 * lyric-sync cues, and submission/duplication flows.
 */
export function useOuenEditor({
  open,
  ouenPoints,
  gestures,
  draftRange,
  onClose,
  onAddOuen,
  onUpdateOuen,
}: UseOuenEditorOptions) {
  const [form, setForm] = useState<OuenEditorFormState>(() =>
    createInitialFormState(gestures[0] ?? "🙌"),
  );
  const [error, setError] = useState<string | null>(null);
  const ouenPointsRef = useRef(ouenPoints);
  ouenPointsRef.current = ouenPoints;

  useEffect(() => {
    if (!draftRange) return;
    setForm((prev) => {
      const base: OuenEditorFormState = {
        ...prev,
        lyricDraft: draftRange.text ?? "",
        appendToLyric: true,
        appendEchoToLyric: false,
        appendClapToLyric: false,
      };
      const matching = ouenPointsRef.current.find(
        (p) => p.start < draftRange.end && p.end > draftRange.start,
      );
      if (matching) {
        return applyPointToForm(base, matching, true) ?? base;
      }
      return {
        ...clearActionTextFields(base),
        editingTarget: null,
        startStr: formatTimestampInput(draftRange.start),
        endStr: formatTimestampInput(draftRange.end),
        enabledTypes: new Set(["chorus"]),
      };
    });
    setError(null);
  }, [draftRange]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const updateField = useCallback(
    <K extends keyof OuenEditorFormState>(key: K, value: OuenEditorFormState[K]) => {
      setForm((prev) => ({ ...prev, [key]: value }));
      setError(null);
    },
    [],
  );

  const toggleActionType = useCallback((t: OuenActionType) => {
    setForm((prev) => {
      const next = new Set(prev.enabledTypes);
      if (next.has(t)) {
        if (next.size > 1) next.delete(t);
      } else {
        next.add(t);
      }
      return { ...prev, enabledTypes: next };
    });
    setError(null);
  }, []);

  const loadPoint = useCallback((point: ResolvedOuenPoint, asEdit: boolean) => {
    setForm((prev) => applyPointToForm(prev, point, asEdit) ?? prev);
    setError(null);
  }, []);

  const clearEditingTarget = useCallback(() => {
    setForm((prev) => ({ ...prev, editingTarget: null }));
  }, []);

  const commitPoint = useCallback(
    (point: ResolvedOuenPoint, syncOptions: OuenLyricSyncOptions) => {
      const err = form.editingTarget
        ? onUpdateOuen(form.editingTarget.start, form.editingTarget.end, point, syncOptions)
        : onAddOuen(point, syncOptions);
      if (err) {
        setError(err);
        return;
      }
      setError(null);
      setForm((prev) => ({
        ...clearActionTextFields(prev),
        editingTarget: null,
      }));
      if (draftRange) {
        onClose();
      }
    },
    [form.editingTarget, draftRange, onUpdateOuen, onAddOuen, onClose],
  );

  const submit = useCallback(() => {
    const start = parseTimestampInput(form.startStr);
    const end = parseTimestampInput(form.endStr);
    if (start === null || end === null) {
      setError("請輸入有效的開始與結束時間（例如 1:37.00 或 97）");
      return;
    }

    const built = buildOuenPointFromForm({
      start,
      end,
      enabledTypes: form.enabledTypes,
      chorusText: form.chorusText,
      romaji: form.romaji,
      gestureValue: form.gestureValue,
      gestureText: form.gestureText,
      clapValue: form.clapValue,
      clapText: form.clapText,
      appendToLyric: form.appendToLyric,
      appendEchoToLyric: form.appendEchoToLyric,
      appendClapToLyric: form.appendClapToLyric,
      lyricDraft: form.lyricDraft,
      draftRange,
    });
    if (!built.ok) {
      setError(built.error);
      return;
    }

    commitPoint(built.point, {
      editedLyric: built.editedLyric,
      appendChorus: built.appendChorus,
      appendClap: built.appendClap,
    });
  }, [form, draftRange, commitPoint]);

  const duplicate = useCallback(
    (pt: ResolvedOuenPoint) => {
      if (!draftRange) {
        loadPoint(pt, false);
        return;
      }
      const start = parseTimestampInput(form.startStr) ?? draftRange.start;
      const end = parseTimestampInput(form.endStr) ?? draftRange.end;
      const prepared = prepareDuplicateOuenPoint(pt, start, end);
      commitPoint(prepared.point, {
        appendChorus: prepared.appendChorus,
        appendClap: prepared.appendClap,
      });
    },
    [draftRange, form.startStr, form.endStr, loadPoint, commitPoint],
  );

  const activeLyricText = form.lyricDraft.trim() || draftRange?.text || "";
  const chorusAnalysis = form.enabledTypes.has("chorus")
    ? analyzeChorusAppend(form.chorusText, activeLyricText)
    : { missing: [], echoable: [] };
  const clapAnalysis = form.enabledTypes.has("clap")
    ? analyzeClapAppend(form.clapValue, form.clapText, activeLyricText)
    : { eligible: false, wrapped: "" };

  return {
    form,
    error,
    setError,
    updateField,
    toggleActionType,
    loadPoint,
    clearEditingTarget,
    submit,
    duplicate,
    chorusAnalysis,
    clapAnalysis,
  };
}
