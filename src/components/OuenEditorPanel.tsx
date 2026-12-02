import { useEffect, useState } from "react";
import type { OuenAction, OuenActionType, ResolvedOuenPoint } from "../types";
import { ACTION_LABEL, actionLabel } from "../lyrics/projection";
import { formatTimestampInput, parseTimestampInput } from "../time/format";

interface OuenEditorPanelProps {
  open: boolean;
  ouenPoints: ResolvedOuenPoint[];
  gestures: string[];
  currentTime: number;
  draftRange: { start: number; end: number; lineIndex?: number; text?: string } | null;
  onClose: () => void;
  onAddOuen: (
    point: ResolvedOuenPoint,
    appendToLyric?: boolean,
    editedLyric?: { lineIndex: number; text: string },
    appendClapToLyric?: boolean,
  ) => string | null;
  onRemoveOuen: (start: number, end: number) => void;
  onUpdateOuen: (
    oldStart: number,
    oldEnd: number,
    updated: ResolvedOuenPoint,
    editedLyric?: { lineIndex: number; text: string },
    appendToLyric?: boolean,
    appendClapToLyric?: boolean,
  ) => string | null;
  onUpdateOuenTime: (oldStart: number, oldEnd: number, newStart: number, newEnd: number) => string | null;
  onUpdateLyricText?: (lineIndex: number, newText: string) => void;
  onSeek: (time: number) => void;
}

const CLAP_PRESETS = ["👏 👏", "👏 👏👏", "👏 👏 👏 👏", "👏 👏 👏 👏 👏 👏 👏 👏"];

function OuenPointRow({
  point,
  isEditing,
  hasDraftTarget,
  onSeek,
  onEdit,
  onDuplicate,
  onRemove,
  onUpdateTime,
  onError,
}: {
  point: ResolvedOuenPoint;
  isEditing: boolean;
  hasDraftTarget: boolean;
  onSeek: (time: number) => void;
  onEdit: (point: ResolvedOuenPoint) => void;
  onDuplicate: (point: ResolvedOuenPoint) => void;
  onRemove: (start: number, end: number) => void;
  onUpdateTime: (oldStart: number, oldEnd: number, newStart: number, newEnd: number) => string | null;
  onError: (msg: string | null) => void;
}) {
  const [startStr, setStartStr] = useState(() => formatTimestampInput(point.start));
  const [endStr, setEndStr] = useState(() => formatTimestampInput(point.end));

  useEffect(() => {
    setStartStr(formatTimestampInput(point.start));
    setEndStr(formatTimestampInput(point.end));
  }, [point.start, point.end]);

  const parsedStart = parseTimestampInput(startStr);
  const parsedEnd = parseTimestampInput(endStr);
  const isDirty =
    parsedStart !== null &&
    parsedEnd !== null &&
    (Math.abs(parsedStart - point.start) > 0.001 || Math.abs(parsedEnd - point.end) > 0.001);

  const commit = () => {
    if (parsedStart === null || parsedEnd === null) {
      onError("請輸入有效的時間格式（例如 1:37.00 或 97）");
      setStartStr(formatTimestampInput(point.start));
      setEndStr(formatTimestampInput(point.end));
      return;
    }
    if (!isDirty) return;
    const err = onUpdateTime(point.start, point.end, parsedStart, parsedEnd);
    if (err) {
      onError(err);
      setStartStr(formatTimestampInput(point.start));
      setEndStr(formatTimestampInput(point.end));
    } else {
      onError(null);
    }
  };

  return (
    <li className="ouen-point-row">
      <button type="button" className="dev-btn" onClick={() => onSeek(point.start)} title="跳轉到此時間點">
        ▶
      </button>
      <div className="ouen-point-time-inputs">
        <input
          type="text"
          inputMode="decimal"
          className="ouen-point-time-input"
          value={startStr}
          onChange={(e) => setStartStr(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commit();
            }
          }}
          aria-label="應援開始時間（分:秒）"
        />
        <span className="ouen-point-dash">–</span>
        <input
          type="text"
          inputMode="decimal"
          className="ouen-point-time-input"
          value={endStr}
          onChange={(e) => setEndStr(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commit();
            }
          }}
          aria-label="應援結束時間（分:秒）"
        />
        {isDirty && (
          <button type="button" className="dev-btn dev-btn-stamp" onMouseDown={(e) => e.preventDefault()} onClick={commit}>
            套用
          </button>
        )}
      </div>
      <span className="ouen-point-summary">
        {point.actions
          .map((a) => {
            const label = actionLabel(a);
            const extra = a.type === "chorus" && !label && a.romaji ? a.romaji : label;
            return `${ACTION_LABEL[a.type]}${extra ? ` ${extra}` : ""}`;
          })
          .join(" / ")}
      </span>
      <button
        type="button"
        className={`dev-btn${isEditing ? " active" : ""}`}
        onClick={() => onEdit(point)}
        title="修改此應援的類型、樣式與內容"
      >
        編輯
      </button>
      <button
        type="button"
        className="dev-btn"
        onClick={() => onDuplicate(point)}
        title={hasDraftTarget ? "直接複製此應援內容並套用到這句歌詞" : "複製此應援內容到上方表單"}
      >
        {hasDraftTarget ? "複製套用" : "複製"}
      </button>
      <button
        type="button"
        className="dev-btn ouen-delete-btn"
        onClick={() => onRemove(point.start, point.end)}
      >
        刪除
      </button>
    </li>
  );
}

function isWrappedEcho(text: string): boolean {
  return /^[(\uFF08].*[)\uFF09]$/.test(text);
}

function wrapEcho(text: string): string {
  return isWrappedEcho(text) ? text : `(${text})`;
}

function analyzeChorusAppend(chorusText: string, activeLyricText: string) {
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
      !/^[(\uFF08].*[)\uFF09]$/.test(p) &&
      !activeLyricText.includes(`(${p})`),
  );
  return { missing: [] as string[], echoable };
}

export function OuenEditorPanel({
  open,
  ouenPoints,
  gestures,
  currentTime,
  draftRange,
  onClose,
  onAddOuen,
  onRemoveOuen,
  onUpdateOuen,
  onUpdateOuenTime,
  onUpdateLyricText,
  onSeek,
}: OuenEditorPanelProps) {
  const [editingTarget, setEditingTarget] = useState<{ start: number; end: number } | null>(null);
  const [startStr, setStartStr] = useState("0:00.00");
  const [endStr, setEndStr] = useState("0:05.00");
  const [enabledTypes, setEnabledTypes] = useState<Set<OuenActionType>>(() => new Set(["chorus"]));
  const [chorusText, setChorusText] = useState("");
  const [romaji, setRomaji] = useState("");
  const [gestureValue, setGestureValue] = useState(gestures[0] ?? "🙌");
  const [gestureText, setGestureText] = useState("");
  const [clapValue, setClapValue] = useState(CLAP_PRESETS[1]);
  const [clapText, setClapText] = useState("");
  const [appendToLyric, setAppendToLyric] = useState(true);
  const [appendEchoToLyric, setAppendEchoToLyric] = useState(false);
  const [appendClapToLyric, setAppendClapToLyric] = useState(false);
  const [lyricDraft, setLyricDraft] = useState("");
  const [error, setError] = useState<string | null>(null);

  const resetFormFields = () => {
    setChorusText("");
    setRomaji("");
    setGestureText("");
    setClapText("");
    setAppendEchoToLyric(false);
    setAppendClapToLyric(false);
  };

  useEffect(() => {
    if (draftRange) {
      setLyricDraft(draftRange.text ?? "");
      setAppendToLyric(true);
      setAppendEchoToLyric(false);
      setAppendClapToLyric(false);
      const matching = ouenPoints.find(
        (p) => p.start < draftRange.end && p.end > draftRange.start,
      );
      if (matching) {
        loadPointToForm(matching, true);
      } else {
        setEditingTarget(null);
        setStartStr(formatTimestampInput(draftRange.start));
        setEndStr(formatTimestampInput(draftRange.end));
        setEnabledTypes(new Set(["chorus"]));
        resetFormFields();
        setError(null);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  const toggleActionType = (t: OuenActionType) => {
    setEnabledTypes((prev) => {
      const next = new Set(prev);
      if (next.has(t)) {
        if (next.size > 1) next.delete(t);
      } else {
        next.add(t);
      }
      return next;
    });
    setError(null);
  };

  const loadPointToForm = (point: ResolvedOuenPoint, asEdit: boolean) => {
    if (point.actions.length === 0) return;
    if (asEdit) {
      setEditingTarget({ start: point.start, end: point.end });
      setStartStr(formatTimestampInput(point.start));
      setEndStr(formatTimestampInput(point.end));
    } else {
      setEditingTarget(null);
    }

    const types = new Set(point.actions.map((a) => a.type));
    setEnabledTypes(types);

    const chorusActions = point.actions.filter(
      (a): a is Extract<OuenAction, { type: "chorus" }> => a.type === "chorus",
    );
    const chorusTexts = chorusActions.filter((a) => Boolean(a.text)).map((a) => a.text!);
    const chorusRomajis = chorusActions.filter((a) => Boolean(a.romaji)).map((a) => a.romaji!);
    setChorusText(chorusTexts.join("、"));
    setRomaji(chorusRomajis.join("、"));

    const gestureAction = point.actions.find(
      (a): a is Extract<OuenAction, { type: "gesture" }> => a.type === "gesture",
    );
    if (gestureAction) {
      setGestureValue(gestureAction.gesture);
      setGestureText(gestureAction.text ?? "");
    } else {
      setGestureText("");
    }

    const clapAction = point.actions.find(
      (a): a is Extract<OuenAction, { type: "clap" }> => a.type === "clap",
    );
    if (clapAction) {
      setClapValue(clapAction.pattern);
      setClapText(clapAction.text ?? "");
      setAppendClapToLyric(Boolean(clapAction.text && isWrappedEcho(clapAction.text)));
    } else {
      setClapText("");
      setAppendClapToLyric(false);
    }

    setError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const start = parseTimestampInput(startStr);
    const end = parseTimestampInput(endStr);
    if (start === null || end === null) {
      setError("請輸入有效的開始與結束時間（例如 1:37.00 或 97）");
      return;
    }

    const trimmedChorus = chorusText.trim();
    const actions: OuenAction[] = [];

    if (enabledTypes.has("chorus")) {
      const chorusParts = trimmedChorus
        ? trimmedChorus
            .split("、")
            .map((p) => p.trim())
            .filter(Boolean)
        : [];
      if (chorusParts.length > 1) {
        const romajiParts = romaji.trim()
          ? romaji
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
          ...(romaji.trim() ? { romaji: romaji.trim() } : {}),
        });
      }
    }

    if (enabledTypes.has("gesture")) {
      const g = gestureValue.trim();
      if (!g) {
        setError("請選擇或輸入手勢");
        return;
      }
      const gText = gestureText.trim();
      actions.push({
        type: "gesture",
        gesture: g,
        ...(gText ? { text: gText } : {}),
      });
    }

    if (enabledTypes.has("clap")) {
      const p = clapValue.trim();
      if (!p) {
        setError("請輸入拍手樣式");
        return;
      }
      const cText = clapText.trim();
      actions.push({
        type: "clap",
        pattern: p,
        ...(cText ? { text: cText } : {}),
      });
    }

    const activeLyricText = lyricDraft.trim() || draftRange?.text || "";
    const { missing: missingChorusParts, echoable: echoableParts } = enabledTypes.has("chorus")
      ? analyzeChorusAppend(trimmedChorus, activeLyricText)
      : { missing: [], echoable: [] };
    const shouldAppendEcho = echoableParts.length > 0 && appendEchoToLyric;
    const shouldAppend = (appendToLyric && missingChorusParts.length > 0) || shouldAppendEcho;

    const trimmedClap = clapValue.trim();
    const wrappedClap = trimmedClap ? wrapEcho(trimmedClap) : "";
    const trimmedClapText = clapText.trim();
    const shouldAppendClap =
      enabledTypes.has("clap") &&
      Boolean(wrappedClap) &&
      Boolean(activeLyricText) &&
      (!trimmedClapText || trimmedClapText === wrappedClap || isWrappedEcho(trimmedClapText)) &&
      !activeLyricText.includes(wrappedClap) &&
      appendClapToLyric;

    const finalActions = actions.map((a) => {
      if (shouldAppendEcho && a.type === "chorus" && a.text && echoableParts.includes(a.text)) {
        return { ...a, text: wrapEcho(a.text) };
      }
      if (shouldAppendClap && a.type === "clap") {
        return { ...a, text: wrappedClap };
      }
      return a;
    });

    const editedLyric =
      draftRange?.lineIndex !== undefined &&
      lyricDraft.trim() &&
      lyricDraft.trim() !== draftRange.text
        ? { lineIndex: draftRange.lineIndex, text: lyricDraft.trim() }
        : undefined;

    const err = editingTarget
      ? onUpdateOuen(
          editingTarget.start,
          editingTarget.end,
          { start, end, actions: finalActions },
          editedLyric,
          shouldAppend,
          shouldAppendClap,
        )
      : onAddOuen({ start, end, actions: finalActions }, shouldAppend, editedLyric, shouldAppendClap);
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    resetFormFields();
    if (editingTarget) {
      setEditingTarget(null);
      if (draftRange) onClose();
    } else if (draftRange) {
      onClose();
    }
  };

  const handleDuplicate = (pt: ResolvedOuenPoint) => {
    if (!draftRange) {
      loadPointToForm(pt, false);
      return;
    }
    const start = parseTimestampInput(startStr) ?? draftRange.start;
    const end = parseTimestampInput(endStr) ?? draftRange.end;
    const clonedActions = pt.actions.map((a) => ({ ...a }));
    const hasWrappedChorus = clonedActions.some(
      (a) => a.type === "chorus" && Boolean(a.text) && isWrappedEcho(a.text!),
    );
    const hasWrappedClap = clonedActions.some(
      (a) => a.type === "clap" && Boolean(a.text) && isWrappedEcho(a.text!),
    );
    const err = editingTarget
      ? onUpdateOuen(
          editingTarget.start,
          editingTarget.end,
          { start, end, actions: clonedActions },
          undefined,
          hasWrappedChorus,
          hasWrappedClap,
        )
      : onAddOuen({ start, end, actions: clonedActions }, hasWrappedChorus, undefined, hasWrappedClap);
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    setEditingTarget(null);
    resetFormFields();
    onClose();
  };

  if (!open) return null;

  return (
    <div className="ouen-modal-backdrop" onClick={onClose}>
      <section
        className="ouen-editor-panel ouen-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="應援點編輯"
      >
        <div className="ouen-modal-header">
          <div className="ouen-modal-header-main">
            <h2>應援點編輯（目前 {ouenPoints.length} 個）</h2>
            {draftRange?.lineIndex !== undefined && onUpdateLyricText ? (
              <div className="ouen-modal-lyric-edit">
                <input
                  type="text"
                  className="ouen-text-input"
                  value={lyricDraft}
                  onChange={(e) => setLyricDraft(e.target.value)}
                  aria-label="目標歌詞文字"
                />
                {lyricDraft.trim() && lyricDraft.trim() !== draftRange.text && (
                  <button
                    type="button"
                    className="dev-btn dev-btn-stamp"
                    onClick={() => onUpdateLyricText(draftRange.lineIndex!, lyricDraft)}
                  >
                    儲存歌詞
                  </button>
                )}
              </div>
            ) : (
              draftRange?.text && <p className="ouen-modal-target">目標歌詞：{draftRange.text}</p>
            )}
          </div>
          <button type="button" className="setlist-drawer-close" onClick={onClose} aria-label="關閉應援編輯">
            ×
          </button>
        </div>

        <div className="ouen-editor-body">
          <form className="ouen-editor-form" onSubmit={handleSubmit}>
            <div className="ouen-editor-row">
              <label className="ouen-field">
                <span>開始 (分:秒)</span>
                <div className="ouen-input-group">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={startStr}
                    onChange={(e) => setStartStr(e.target.value)}
                    placeholder="0:00.00"
                  />
                  <button
                    type="button"
                    className="dev-btn dev-btn-stamp"
                    onClick={() => setStartStr(formatTimestampInput(currentTime))}
                  >
                    目前
                  </button>
                </div>
              </label>

              <label className="ouen-field">
                <span>結束 (分:秒)</span>
                <div className="ouen-input-group">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={endStr}
                    onChange={(e) => setEndStr(e.target.value)}
                    placeholder="0:05.00"
                  />
                  <button
                    type="button"
                    className="dev-btn dev-btn-stamp"
                    onClick={() => setEndStr(formatTimestampInput(currentTime))}
                  >
                    目前
                  </button>
                </div>
              </label>
            </div>

            <div className="ouen-type-tabs">
              {(["chorus", "gesture", "clap"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  className={`dev-btn${enabledTypes.has(t) ? " active" : ""}`}
                  onClick={() => toggleActionType(t)}
                  title="可複選多種應援類型（例如 合唱 + 手勢）"
                >
                  {enabledTypes.has(t) ? `✓ ${ACTION_LABEL[t]}` : ACTION_LABEL[t]}
                </button>
              ))}
            </div>

            {enabledTypes.has("chorus") && (
              <div className="ouen-action-block">
                <div className="ouen-editor-inputs-grid">
                  <label className="ouen-field">
                    <span>合唱內容（留空＝整句）</span>
                    <input
                      type="text"
                      className="ouen-text-input"
                      value={chorusText}
                      onChange={(e) => setChorusText(e.target.value)}
                      placeholder="例如 (消えない)、(消さない)"
                    />
                  </label>
                  <label className="ouen-field">
                    <span>羅馬拼音（選填）</span>
                    <input
                      type="text"
                      className="ouen-text-input"
                      value={romaji}
                      onChange={(e) => setRomaji(e.target.value)}
                      placeholder="例如 Sokkenai kurai de..."
                    />
                  </label>
                </div>
              </div>
            )}

            {enabledTypes.has("gesture") && (
              <div className="ouen-action-block">
                <div className="ouen-preset-row">
                  {gestures.map((g) => (
                    <button
                      key={g}
                      type="button"
                      className="dev-btn"
                      onClick={() => setGestureValue((prev) => (prev ? `${prev} ${g}` : g))}
                    >
                      {g}
                    </button>
                  ))}
                  <input
                    type="text"
                    className="ouen-text-input"
                    value={gestureValue}
                    onChange={(e) => setGestureValue(e.target.value)}
                    placeholder="手勢（以空白分隔）"
                  />
                  <button type="button" className="dev-btn" onClick={() => setGestureValue("")}>
                    清空
                  </button>
                </div>
                <label className="ouen-field">
                  <span>手勢對應歌詞片段（選填，例如：もう一度）</span>
                  <input
                    type="text"
                    className="ouen-text-input"
                    value={gestureText}
                    onChange={(e) => setGestureText(e.target.value)}
                    placeholder="留空則顯示在整句上方，填字則浮在該詞上方"
                  />
                </label>
              </div>
            )}

            {enabledTypes.has("clap") && (
              <div className="ouen-action-block">
                <div className="ouen-preset-row">
                  {CLAP_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      className={`dev-btn${clapValue === preset ? " active" : ""}`}
                      onClick={() => setClapValue(preset)}
                    >
                      {preset}
                    </button>
                  ))}
                  <button
                    type="button"
                    className="dev-btn"
                    onClick={() => setClapValue((prev) => `${prev}👏`)}
                    title="連加一下拍手（不空格）"
                  >
                    + 👏
                  </button>
                  <button
                    type="button"
                    className="dev-btn"
                    onClick={() => setClapValue((prev) => (prev && !prev.endsWith(" ") ? `${prev} ` : prev))}
                    title="加入節拍空格區分"
                  >
                    + 空格
                  </button>
                  <input
                    type="text"
                    className="ouen-text-input"
                    value={clapValue}
                    onChange={(e) => setClapValue(e.target.value)}
                    placeholder="自訂拍手樣式（例如 👏 👏 👏 或文字）"
                  />
                  <button type="button" className="dev-btn" onClick={() => setClapValue("")}>
                    清空
                  </button>
                </div>
                <label className="ouen-field">
                  <span>拍手對應歌詞片段（選填）</span>
                  <input
                    type="text"
                    className="ouen-text-input"
                    value={clapText}
                    onChange={(e) => setClapText(e.target.value)}
                    placeholder="留空則顯示在整句上方"
                  />
                </label>
              </div>
            )}

            <div className="ouen-editor-actions-row">
              <button type="submit" className="dev-btn dev-btn-stamp">
                {editingTarget ? "儲存修改" : "+ 新增應援點"}
              </button>
              {editingTarget && (
                <button
                  type="button"
                  className="dev-btn"
                  onClick={() => {
                    setEditingTarget(null);
                    resetFormFields();
                    setError(null);
                  }}
                >
                  取消編輯
                </button>
              )}
            </div>

            {enabledTypes.has("chorus") && (() => {
              const activeText = lyricDraft.trim() || draftRange?.text || "";
              const { missing, echoable } = analyzeChorusAppend(chorusText, activeText);
              if (missing.length > 0) {
                return (
                  <label className="ouen-append-check">
                    <input
                      type="checkbox"
                      checked={appendToLyric}
                      onChange={(e) => setAppendToLyric(e.target.checked)}
                    />
                    <span>自動將「{chorusText.trim()}」插入對應歌詞後方跟唱</span>
                  </label>
                );
              }
              if (echoable.length > 0) {
                return (
                  <label className="ouen-append-check">
                    <input
                      type="checkbox"
                      checked={appendEchoToLyric}
                      onChange={(e) => setAppendEchoToLyric(e.target.checked)}
                    />
                    <span>將「{echoable.map((p) => `(${p})`).join("、")}」加在歌詞後方跟唱</span>
                  </label>
                );
              }
              return null;
            })()}

            {enabledTypes.has("clap") && (() => {
              const activeText = lyricDraft.trim() || draftRange?.text || "";
              const p = clapValue.trim();
              if (!activeText || !p) return null;
              const wrapped = wrapEcho(p);
              const trimmedClapText = clapText.trim();
              if ((trimmedClapText && trimmedClapText !== wrapped && !isWrappedEcho(trimmedClapText)) || activeText.includes(wrapped)) {
                return null;
              }
              return (
                <label className="ouen-append-check">
                  <input
                    type="checkbox"
                    checked={appendClapToLyric}
                    onChange={(e) => setAppendClapToLyric(e.target.checked)}
                  />
                  <span>將「{wrapped}」加在歌詞後方</span>
                </label>
              );
            })()}

            {error && <div className="ouen-editor-error">{error}</div>}
          </form>

          {ouenPoints.length > 0 && (
            <ul className="ouen-points-list">
              {ouenPoints.map((p) => (
                <OuenPointRow
                  key={`${p.start}-${p.end}`}
                  point={p}
                  isEditing={
                    editingTarget !== null && editingTarget.start === p.start && editingTarget.end === p.end
                  }
                  hasDraftTarget={draftRange !== null}
                  onSeek={onSeek}
                  onEdit={(pt) => loadPointToForm(pt, true)}
                  onDuplicate={handleDuplicate}
                  onRemove={(start, end) => {
                    if (editingTarget && editingTarget.start === start && editingTarget.end === end) {
                      setEditingTarget(null);
                    }
                    onRemoveOuen(start, end);
                  }}
                  onUpdateTime={onUpdateOuenTime}
                  onError={setError}
                />
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
