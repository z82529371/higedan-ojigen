import { useEffect, useState } from "react";
import type { ResolvedOuenPoint } from "../types";
import type { OuenLyricSyncOptions } from "../lyrics/ouenEditor";
import { CLAP_PRESETS, useOuenEditor, type OuenDraftRange } from "../lyrics/useOuenEditor";
import { ACTION_LABEL, actionLabel } from "../lyrics/projection";
import { formatTimestampInput, parseTimestampInput } from "../time/format";

interface OuenEditorPanelProps {
  open: boolean;
  ouenPoints: ResolvedOuenPoint[];
  gestures: string[];
  currentTime: number;
  draftRange: OuenDraftRange | null;
  onClose: () => void;
  onAddOuen: (point: ResolvedOuenPoint, options?: OuenLyricSyncOptions) => string | null;
  onRemoveOuen: (start: number, end: number) => void;
  onUpdateOuen: (
    oldStart: number,
    oldEnd: number,
    updated: ResolvedOuenPoint,
    options?: OuenLyricSyncOptions,
  ) => string | null;
  onUpdateOuenTime: (oldStart: number, oldEnd: number, newStart: number, newEnd: number) => string | null;
  onUpdateLyricText?: (lineIndex: number, newText: string) => void;
  onSeek: (time: number) => void;
}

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
  const {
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
  } = useOuenEditor({
    open,
    ouenPoints,
    gestures,
    draftRange,
    onClose,
    onAddOuen,
    onUpdateOuen,
  });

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
                  value={form.lyricDraft}
                  onChange={(e) => updateField("lyricDraft", e.target.value)}
                  aria-label="目標歌詞文字"
                />
                {form.lyricDraft.trim() && form.lyricDraft.trim() !== draftRange.text && (
                  <button
                    type="button"
                    className="dev-btn dev-btn-stamp"
                    onClick={() => onUpdateLyricText(draftRange.lineIndex!, form.lyricDraft)}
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
          <form
            className="ouen-editor-form"
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <div className="ouen-editor-row">
              <label className="ouen-field">
                <span>開始 (分:秒)</span>
                <div className="ouen-input-group">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={form.startStr}
                    onChange={(e) => updateField("startStr", e.target.value)}
                    placeholder="0:00.00"
                  />
                  <button
                    type="button"
                    className="dev-btn dev-btn-stamp"
                    onClick={() => updateField("startStr", formatTimestampInput(currentTime))}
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
                    value={form.endStr}
                    onChange={(e) => updateField("endStr", e.target.value)}
                    placeholder="0:05.00"
                  />
                  <button
                    type="button"
                    className="dev-btn dev-btn-stamp"
                    onClick={() => updateField("endStr", formatTimestampInput(currentTime))}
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
                  className={`dev-btn${form.enabledTypes.has(t) ? " active" : ""}`}
                  onClick={() => toggleActionType(t)}
                  title="可複選多種應援類型（例如 合唱 + 手勢）"
                >
                  {form.enabledTypes.has(t) ? `✓ ${ACTION_LABEL[t]}` : ACTION_LABEL[t]}
                </button>
              ))}
            </div>

            {form.enabledTypes.has("chorus") && (
              <div className="ouen-action-block">
                <div className="ouen-editor-inputs-grid">
                  <label className="ouen-field">
                    <span>合唱內容（留空＝整句）</span>
                    <input
                      type="text"
                      className="ouen-text-input"
                      value={form.chorusText}
                      onChange={(e) => updateField("chorusText", e.target.value)}
                      placeholder="例如 (消えない)、(消さない)"
                    />
                  </label>
                  <label className="ouen-field">
                    <span>羅馬拼音（選填）</span>
                    <input
                      type="text"
                      className="ouen-text-input"
                      value={form.romaji}
                      onChange={(e) => updateField("romaji", e.target.value)}
                      placeholder="例如 Sokkenai kurai de..."
                    />
                  </label>
                </div>
              </div>
            )}

            {form.enabledTypes.has("gesture") && (
              <div className="ouen-action-block">
                <div className="ouen-preset-row">
                  {gestures.map((g) => (
                    <button
                      key={g}
                      type="button"
                      className="dev-btn"
                      onClick={() =>
                        updateField("gestureValue", form.gestureValue ? `${form.gestureValue} ${g}` : g)
                      }
                    >
                      {g}
                    </button>
                  ))}
                  <input
                    type="text"
                    className="ouen-text-input"
                    value={form.gestureValue}
                    onChange={(e) => updateField("gestureValue", e.target.value)}
                    placeholder="手勢（以空白分隔）"
                  />
                  <button type="button" className="dev-btn" onClick={() => updateField("gestureValue", "")}>
                    清空
                  </button>
                </div>
                <label className="ouen-field">
                  <span>手勢對應歌詞片段（選填，例如：もう一度）</span>
                  <input
                    type="text"
                    className="ouen-text-input"
                    value={form.gestureText}
                    onChange={(e) => updateField("gestureText", e.target.value)}
                    placeholder="留空則顯示在整句上方，填字則浮在該詞上方"
                  />
                </label>
              </div>
            )}

            {form.enabledTypes.has("clap") && (
              <div className="ouen-action-block">
                <div className="ouen-preset-row">
                  {CLAP_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      className={`dev-btn${form.clapValue === preset ? " active" : ""}`}
                      onClick={() => updateField("clapValue", preset)}
                    >
                      {preset}
                    </button>
                  ))}
                  <button
                    type="button"
                    className="dev-btn"
                    onClick={() => updateField("clapValue", `${form.clapValue}👏`)}
                    title="連加一下拍手（不空格）"
                  >
                    + 👏
                  </button>
                  <button
                    type="button"
                    className="dev-btn"
                    onClick={() =>
                      updateField(
                        "clapValue",
                        form.clapValue && !form.clapValue.endsWith(" ")
                          ? `${form.clapValue} `
                          : form.clapValue,
                      )
                    }
                    title="加入節拍空格區分"
                  >
                    + 空格
                  </button>
                  <input
                    type="text"
                    className="ouen-text-input"
                    value={form.clapValue}
                    onChange={(e) => updateField("clapValue", e.target.value)}
                    placeholder="自訂拍手樣式（例如 👏 👏 👏 或文字）"
                  />
                  <button type="button" className="dev-btn" onClick={() => updateField("clapValue", "")}>
                    清空
                  </button>
                </div>
                <label className="ouen-field">
                  <span>拍手對應歌詞片段（選填）</span>
                  <input
                    type="text"
                    className="ouen-text-input"
                    value={form.clapText}
                    onChange={(e) => updateField("clapText", e.target.value)}
                    placeholder="留空則顯示在整句上方"
                  />
                </label>
              </div>
            )}

            <div className="ouen-editor-actions-row">
              <button type="submit" className="dev-btn dev-btn-stamp">
                {form.editingTarget ? "儲存修改" : "+ 新增應援點"}
              </button>
              {form.editingTarget && (
                <button
                  type="button"
                  className="dev-btn"
                  onClick={() => {
                    clearEditingTarget();
                    setError(null);
                  }}
                >
                  取消編輯
                </button>
              )}
            </div>

            {form.enabledTypes.has("chorus") && chorusAnalysis.missing.length > 0 && (
              <label className="ouen-append-check">
                <input
                  type="checkbox"
                  checked={form.appendToLyric}
                  onChange={(e) => updateField("appendToLyric", e.target.checked)}
                />
                <span>自動將「{form.chorusText.trim()}」插入對應歌詞後方跟唱</span>
              </label>
            )}

            {form.enabledTypes.has("chorus") &&
              chorusAnalysis.missing.length === 0 &&
              chorusAnalysis.echoable.length > 0 && (
                <label className="ouen-append-check">
                  <input
                    type="checkbox"
                    checked={form.appendEchoToLyric}
                    onChange={(e) => updateField("appendEchoToLyric", e.target.checked)}
                  />
                  <span>
                    將「{chorusAnalysis.echoable.map((p) => `(${p})`).join("、")}」加在歌詞後方跟唱
                  </span>
                </label>
              )}

            {form.enabledTypes.has("clap") && clapAnalysis.eligible && (
              <label className="ouen-append-check">
                <input
                  type="checkbox"
                  checked={form.appendClapToLyric}
                  onChange={(e) => updateField("appendClapToLyric", e.target.checked)}
                />
                <span>將「{clapAnalysis.wrapped}」加在歌詞後方</span>
              </label>
            )}

            {error && <div className="ouen-editor-error">{error}</div>}
          </form>

          {ouenPoints.length > 0 && (
            <ul className="ouen-points-list">
              {ouenPoints.map((p) => (
                <OuenPointRow
                  key={`${p.start}-${p.end}`}
                  point={p}
                  isEditing={
                    form.editingTarget !== null &&
                    form.editingTarget.start === p.start &&
                    form.editingTarget.end === p.end
                  }
                  hasDraftTarget={draftRange !== null}
                  onSeek={onSeek}
                  onEdit={(pt) => loadPoint(pt, true)}
                  onDuplicate={duplicate}
                  onRemove={(start, end) => {
                    if (
                      form.editingTarget &&
                      form.editingTarget.start === start &&
                      form.editingTarget.end === end
                    ) {
                      clearEditingTarget();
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
