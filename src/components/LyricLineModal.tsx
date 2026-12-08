import { useEffect, useState } from "react";
import {
  computeInsertRange,
  computeProportionalCut,
  suggestSplitText,
  type InsertLineContext,
} from "../lyrics/alignment";
import type { LyricLine } from "../types";

export type LyricLineModalState =
  | {
      mode: "split";
      lineIndex: number;
      line: LyricLine;
    }
  | {
      mode: "merge";
      lineIndex: number;
      firstLine: LyricLine;
      secondLine: LyricLine;
    }
  | ({
      mode: "insert";
    } & InsertLineContext)
  | {
      mode: "confirm-delete";
      lineIndex: number;
      line: LyricLine;
    }
  | {
      mode: "edit";
      lineIndex: number;
      line: LyricLine;
    };

interface LyricLineModalProps {
  modal: LyricLineModalState | null;
  currentTime: number;
  onClose: () => void;
  onConfirmEdit?: (lineIndex: number, newText: string) => string | null;
  onConfirmSplit: (lineIndex: number, leftText: string, rightText: string, cutTime: number) => string | null;
  onConfirmMerge: (lineIndex: number, mergedText: string) => string | null;
  onConfirmInsert: (insertIndex: number, line: LyricLine, shrinkAdjacent?: boolean) => string | null;
  onConfirmDelete: (lineIndex: number) => void;
}

export function LyricLineModal({
  modal,
  currentTime,
  onClose,
  onConfirmEdit,
  onConfirmSplit,
  onConfirmMerge,
  onConfirmInsert,
  onConfirmDelete,
}: LyricLineModalProps) {
  const [editText, setEditText] = useState("");
  const [splitText, setSplitText] = useState("");
  const [cutTimeStr, setCutTimeStr] = useState("");
  const [manualCutTime, setManualCutTime] = useState(false);
  const [mergeText, setMergeText] = useState("");

  const [insertText, setInsertText] = useState("");
  const [insertPos, setInsertPos] = useState<"before" | "after">("after");
  const [manualInsertTime, setManualInsertTime] = useState(false);
  const [startStr, setStartStr] = useState("");
  const [endStr, setEndStr] = useState("");
  const [overlap, setOverlap] = useState(false);

  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!modal) return;
    setError(null);
    if (modal.mode === "edit") {
      setEditText(modal.line.text);
    } else if (modal.mode === "split") {
      const initial = suggestSplitText(modal.line.text);
      setSplitText(initial);
      const lines = initial.split("\n");
      const cut =
        lines.length === 2
          ? computeProportionalCut(modal.line.start, modal.line.end, lines[0], lines[1])
          : Number(((modal.line.start + modal.line.end) / 2).toFixed(2));
      setCutTimeStr(cut.toFixed(2));
      setManualCutTime(false);
    } else if (modal.mode === "merge") {
      setMergeText(`${modal.firstLine.text}\u3000${modal.secondLine.text}`.trim());
    } else if (modal.mode === "insert") {
      const initialOverlap = Boolean(modal.defaultOverlap);
      setInsertText("");
      setInsertPos(modal.defaultPosition);
      setManualInsertTime(false);
      const range = computeInsertRange(modal, modal.defaultPosition, "", initialOverlap);
      setStartStr(range.start.toFixed(2));
      setEndStr(range.end.toFixed(2));
      setOverlap(initialOverlap);
    }
  }, [modal]);

  useEffect(() => {
    if (!modal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [modal, onClose]);

  if (!modal) return null;

  if (modal.mode === "edit") {
    const handleEditSubmit = (e: React.FormEvent) => {
      e.preventDefault();
      const trimmed = editText.trim();
      if (!trimmed) {
        setError("請輸入歌詞內容");
        return;
      }
      const err = onConfirmEdit?.(modal.lineIndex, trimmed) ?? null;
      if (err) {
        setError(err);
        return;
      }
      onClose();
    };

    return (
      <div className="ouen-modal-backdrop" onClick={onClose}>
        <div
          className="ouen-editor-panel ouen-modal"
          role="dialog"
          aria-modal="true"
          aria-label="編輯歌詞文字"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="ouen-modal-header">
            <div className="ouen-modal-header-main">
              <h2>✎ 編輯歌詞文字</h2>
              <span className="ouen-modal-target">
                第 {modal.lineIndex + 1} 行（{modal.line.start.toFixed(1)}s ~ {modal.line.end.toFixed(1)}s）
              </span>
            </div>
            <button type="button" className="dev-btn" onClick={onClose} aria-label="關閉">
              ✕
            </button>
          </div>

          <form onSubmit={handleEditSubmit} className="lyric-modal-body">
            <div className="lyric-modal-section">
              <span className="lyric-modal-label">歌詞文字</span>
              <input
                type="text"
                className="ouen-text-input"
                value={editText}
                onChange={(e) => {
                  setEditText(e.target.value);
                  setError(null);
                }}
                autoFocus
              />
            </div>

            {error && <div className="ouen-editor-error">{error}</div>}

            <div className="lyric-modal-footer">
              <button
                type="button"
                className="dev-btn"
                onClick={() => {
                  const trimmed = editText.trim();
                  if (!trimmed) return;
                  if (/^[(\uFF08].*[)\uFF09]$/.test(trimmed)) {
                    setEditText(trimmed.slice(1, -1));
                  } else {
                    setEditText(`(${trimmed})`);
                  }
                  setError(null);
                }}
              >
                切換括號 ()
              </button>
              <button type="button" className="dev-btn" onClick={onClose}>
                取消
              </button>
              <button type="submit" className="dev-btn dev-btn-primary" disabled={!editText.trim()}>
                確認修改
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  if (modal.mode === "confirm-delete") {
    return (
      <div className="ouen-modal-backdrop" onClick={onClose}>
        <div
          className="ouen-editor-panel ouen-modal"
          role="dialog"
          aria-modal="true"
          aria-label="確認刪除歌詞行"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="ouen-modal-header">
            <div className="ouen-modal-header-main">
              <h2>刪除歌詞行</h2>
              <span className="ouen-modal-target">
                {modal.line.start.toFixed(2)}s – {modal.line.end.toFixed(2)}s
              </span>
            </div>
            <button type="button" className="dev-btn" onClick={onClose} aria-label="關閉">
              ✕
            </button>
          </div>

          <div className="lyric-modal-body">
            <div className="lyric-modal-section">
              <span className="lyric-modal-label">確定要刪除這行歌詞嗎？</span>
              <div style={{ fontSize: "15px", fontWeight: 700, color: "var(--text)" }}>
                {modal.line.text}
              </div>
            </div>

            <div className="lyric-modal-footer">
              <button type="button" className="dev-btn" onClick={onClose}>
                取消
              </button>
              <button
                type="button"
                className="dev-btn dev-btn-danger"
                autoFocus
                onClick={() => {
                  onConfirmDelete(modal.lineIndex);
                  onClose();
                }}
              >
                確定刪除
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (modal.mode === "split") {
    const parts = splitText
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    const parsedCut = parseFloat(cutTimeStr);
    const isCutValid =
      !isNaN(parsedCut) &&
      parsedCut >= modal.line.start + 0.1 &&
      parsedCut <= modal.line.end - 0.1;
    const canUseCurrentTime =
      currentTime >= modal.line.start + 0.1 && currentTime <= modal.line.end - 0.1;

    const handleSplitTextChange = (val: string) => {
      setSplitText(val);
      setError(null);
      if (!manualCutTime) {
        const nextParts = val
          .split(/\r?\n/)
          .map((s) => s.trim())
          .filter((s) => s.length > 0);
        if (nextParts.length === 2) {
          setCutTimeStr(
            computeProportionalCut(modal.line.start, modal.line.end, nextParts[0], nextParts[1]).toFixed(2),
          );
        }
      }
    };

    const submitSplit = () => {
      if (parts.length !== 2) {
        setError("請用換行（Enter）將歌詞分成剛好兩行");
        return;
      }
      if (!isCutValid) {
        setError(
          `切分時間須介於 ${(modal.line.start + 0.1).toFixed(2)}s ~ ${(modal.line.end - 0.1).toFixed(2)}s`,
        );
        return;
      }
      const err = onConfirmSplit(modal.lineIndex, parts[0], parts[1], parsedCut);
      if (err) {
        setError(err);
        return;
      }
      onClose();
    };

    return (
      <div className="ouen-modal-backdrop" onClick={onClose}>
        <div
          className="ouen-editor-panel ouen-modal"
          role="dialog"
          aria-modal="true"
          aria-label="切分歌詞行"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="ouen-modal-header">
            <div className="ouen-modal-header-main">
              <h2>✂ 切分歌詞行</h2>
              <span className="ouen-modal-target">
                原句：{modal.line.start.toFixed(2)}s – {modal.line.end.toFixed(2)}s（
                {(modal.line.end - modal.line.start).toFixed(1)} 秒）
              </span>
            </div>
            <button type="button" className="dev-btn" onClick={onClose} aria-label="關閉">
              ✕
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitSplit();
            }}
            className="lyric-modal-body"
          >
            <div className="lyric-modal-section">
              <div className="lyric-modal-section-head">
                <span className="lyric-modal-label">歌詞分段（按 Enter 分成兩行，Ctrl+Enter 送出）</span>
                <button
                  type="button"
                  className="dev-btn"
                  onClick={() => handleSplitTextChange(suggestSplitText(modal.line.text))}
                >
                  重設
                </button>
              </div>
              <textarea
                rows={3}
                className="ouen-text-input"
                value={splitText}
                onChange={(e) => handleSplitTextChange(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                    e.preventDefault();
                    submitSplit();
                  }
                }}
                autoFocus
                style={{ resize: "vertical" }}
              />
            </div>

            <div className="lyric-modal-section">
              <span className="lyric-modal-label">切分時間點</span>
              <div className="lyric-modal-tabs" style={{ alignItems: "center" }}>
                <input
                  type="number"
                  step="0.01"
                  className="dev-start-input"
                  style={{ width: "86px" }}
                  value={cutTimeStr}
                  aria-label="切分時間秒數"
                  onChange={(e) => {
                    setManualCutTime(true);
                    setCutTimeStr(e.target.value);
                    setError(null);
                  }}
                />
                <span className="lyric-modal-label">秒</span>
                <button
                  type="button"
                  className={`dev-btn${!manualCutTime ? " active" : ""}`}
                  disabled={parts.length !== 2}
                  onClick={() => {
                    if (parts.length === 2) {
                      setManualCutTime(false);
                      setCutTimeStr(
                        computeProportionalCut(modal.line.start, modal.line.end, parts[0], parts[1]).toFixed(2),
                      );
                    }
                  }}
                >
                  依字數比例
                </button>
                <button
                  type="button"
                  className="dev-btn"
                  disabled={!canUseCurrentTime}
                  title={
                    canUseCurrentTime
                      ? `套用目前播放時間 ${currentTime.toFixed(2)}s`
                      : "目前播放時間不在本句區間內"
                  }
                  onClick={() => {
                    setManualCutTime(true);
                    setCutTimeStr(currentTime.toFixed(2));
                  }}
                >
                  套用目前 ({currentTime.toFixed(2)}s)
                </button>
              </div>
            </div>

            <div className="lyric-modal-section">
              <span className="lyric-modal-label">切分預覽</span>
              {parts.length === 2 ? (
                <div style={{ display: "flex", flexDirection: "column", gap: "5px" }}>
                  <div className="lyric-modal-preview-row">
                    <span className="lyric-modal-preview-time">
                      {modal.line.start.toFixed(2)}–{isCutValid ? parsedCut.toFixed(2) : "?"}s
                    </span>
                    <span style={{ fontWeight: 700, color: "var(--text)" }}>{parts[0]}</span>
                  </div>
                  <div className="lyric-modal-preview-row">
                    <span className="lyric-modal-preview-time">
                      {isCutValid ? parsedCut.toFixed(2) : "?"}–{modal.line.end.toFixed(2)}s
                    </span>
                    <span style={{ fontWeight: 700, color: "var(--text)" }}>{parts[1]}</span>
                  </div>
                </div>
              ) : (
                <span className="lyric-modal-label" style={{ color: "var(--brand-ink)" }}>
                  目前共 {parts.length} 行，請在要斷句的位置按 Enter 分成 2 行
                </span>
              )}
            </div>

            {error && <div className="ouen-editor-error">{error}</div>}

            <div className="lyric-modal-footer">
              <button type="button" className="dev-btn" onClick={onClose}>
                取消
              </button>
              <button
                type="submit"
                className="dev-btn dev-btn-primary"
                disabled={parts.length !== 2 || !isCutValid}
              >
                確認切分
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  if (modal.mode === "merge") {
    const defaultMergeText = `${modal.firstLine.text}\u3000${modal.secondLine.text}`.trim();
    const mergedEnd = modal.firstLine.overlap
      ? Math.max(modal.firstLine.end, modal.secondLine.end)
      : modal.secondLine.end;
    const trimmedMerge = mergeText.trim();

    const submitMerge = () => {
      if (!trimmedMerge) {
        setError("合併後的歌詞不可為空白");
        return;
      }
      const err = onConfirmMerge(modal.lineIndex, trimmedMerge);
      if (err) {
        setError(err);
        return;
      }
      onClose();
    };

    return (
      <div className="ouen-modal-backdrop" onClick={onClose}>
        <div
          className="ouen-editor-panel ouen-modal"
          role="dialog"
          aria-modal="true"
          aria-label="合併歌詞行"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="ouen-modal-header">
            <div className="ouen-modal-header-main">
              <h2>⇵ 合併歌詞行</h2>
              <span className="ouen-modal-target">
                合併區間：{modal.firstLine.start.toFixed(2)}s – {mergedEnd.toFixed(2)}s（
                {(mergedEnd - modal.firstLine.start).toFixed(1)} 秒）
              </span>
            </div>
            <button type="button" className="dev-btn" onClick={onClose} aria-label="關閉">
              ✕
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitMerge();
            }}
            className="lyric-modal-body"
          >
            <div className="lyric-modal-section">
              <span className="lyric-modal-label">來源兩行</span>
              <div style={{ display: "flex", flexDirection: "column", gap: "5px" }}>
                <div className="lyric-modal-preview-row">
                  <span className="lyric-modal-preview-time">
                    {modal.firstLine.start.toFixed(2)}–{modal.firstLine.end.toFixed(2)}s
                  </span>
                  <span style={{ fontWeight: 700, color: "var(--text)" }}>{modal.firstLine.text}</span>
                </div>
                <div className="lyric-modal-preview-row">
                  <span className="lyric-modal-preview-time">
                    {modal.secondLine.start.toFixed(2)}–{modal.secondLine.end.toFixed(2)}s
                  </span>
                  <span style={{ fontWeight: 700, color: "var(--text)" }}>{modal.secondLine.text}</span>
                </div>
              </div>
            </div>

            <div className="lyric-modal-section">
              <div className="lyric-modal-section-head">
                <span className="lyric-modal-label">合併後歌詞（可微調空格或文字）</span>
                <button
                  type="button"
                  className="dev-btn"
                  onClick={() => {
                    setMergeText(defaultMergeText);
                    setError(null);
                  }}
                >
                  重設
                </button>
              </div>
              <input
                type="text"
                className="ouen-text-input"
                value={mergeText}
                onChange={(e) => {
                  setMergeText(e.target.value);
                  setError(null);
                }}
                autoFocus
              />
            </div>

            {error && <div className="ouen-editor-error">{error}</div>}

            <div className="lyric-modal-footer">
              <button type="button" className="dev-btn" onClick={onClose}>
                取消
              </button>
              <button
                type="submit"
                className="dev-btn dev-btn-primary"
                disabled={!trimmedMerge}
              >
                確認合併
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  const parsedStart = parseFloat(startStr);
  const parsedEnd = parseFloat(endStr);
  const insertDuration = !isNaN(parsedStart) && !isNaN(parsedEnd) ? parsedEnd - parsedStart : NaN;
  const targetInsertIndex = insertPos === "before" ? modal.anchorIndex : modal.anchorIndex + 1;
  const anchorPreview =
    modal.anchorText.length > 16 ? `${modal.anchorText.slice(0, 16)}…` : modal.anchorText;

  const isAllocatingFromNeighbor =
    !overlap &&
    (insertPos === "after"
      ? !modal.hasAfterGap && Boolean(modal.nextNeighbor?.canAllocate)
      : !modal.hasBeforeGap && Boolean(modal.prevNeighbor?.canAllocate));

  const handlePositionChange = (nextPos: "before" | "after") => {
    setInsertPos(nextPos);
    setError(null);
    if (!manualInsertTime) {
      const range = computeInsertRange(modal, nextPos, insertText, overlap);
      setStartStr(range.start.toFixed(2));
      setEndStr(range.end.toFixed(2));
    }
  };

  const handleInsertSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = insertText.trim();
    if (!trimmed) {
      setError("請輸入歌詞內容");
      return;
    }
    if (isNaN(parsedStart) || isNaN(parsedEnd) || parsedStart < 0 || parsedEnd - parsedStart < 0.1) {
      setError("請輸入有效的開始與結束秒數（結束需大於開始至少 0.1 秒）");
      return;
    }
    const err = onConfirmInsert(
      targetInsertIndex,
      {
        start: parsedStart,
        end: parsedEnd,
        text: trimmed,
        ...(overlap ? { overlap: true } : {}),
      },
      isAllocatingFromNeighbor,
    );
    if (err) {
      setError(err);
      return;
    }
    onClose();
  };

  return (
    <div className="ouen-modal-backdrop" onClick={onClose}>
      <div
        className="ouen-editor-panel ouen-modal"
        role="dialog"
        aria-modal="true"
        aria-label="新增歌詞行"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="ouen-modal-header">
          <div className="ouen-modal-header-main">
            <h2>＋ 新增歌詞行</h2>
            <span className="ouen-modal-target">
              插入於「{anchorPreview}」{insertPos === "before" ? "之前" : "之後"}
            </span>
          </div>
          <button type="button" className="dev-btn" onClick={onClose} aria-label="關閉">
            ✕
          </button>
        </div>

        <form onSubmit={handleInsertSubmit} className="lyric-modal-body">
          <div className="lyric-modal-section">
            <span className="lyric-modal-label">插入位置</span>
            <div className="lyric-modal-tabs">
              <button
                type="button"
                className={`dev-btn${insertPos === "before" ? " active" : ""}`}
                onClick={() => handlePositionChange("before")}
              >
                插入於這行之前
              </button>
              <button
                type="button"
                className={`dev-btn${insertPos === "after" ? " active" : ""}`}
                onClick={() => handlePositionChange("after")}
              >
                插入於這行之後
              </button>
            </div>
          </div>

          <div className="lyric-modal-section">
            <span className="lyric-modal-label">歌詞文字</span>
            <input
              type="text"
              className="ouen-text-input"
              placeholder="例如：(Yeah, Yeah, oh) 或 (風に吹かれていこう)"
              value={insertText}
              onChange={(e) => {
                const nextText = e.target.value;
                setInsertText(nextText);
                setError(null);
                if (!manualInsertTime) {
                  const range = computeInsertRange(modal, insertPos, nextText, overlap);
                  setStartStr(range.start.toFixed(2));
                  setEndStr(range.end.toFixed(2));
                }
              }}
              autoFocus
            />
            {isAllocatingFromNeighbor && (
              <span className="lyric-modal-label">
                {insertPos === "after" && modal.nextNeighbor
                  ? `將依字數比例與下一句（${modal.anchorRange.end.toFixed(2)}–${modal.nextNeighbor.end.toFixed(2)}s）分配時間`
                  : modal.prevNeighbor
                    ? `將依字數比例與上一句（${modal.prevNeighbor.start.toFixed(2)}–${modal.anchorRange.start.toFixed(2)}s）分配時間`
                    : null}
              </span>
            )}
          </div>

          <div className="lyric-modal-section">
            <div className="lyric-modal-section-head">
              <span className="lyric-modal-label">時間區間 (秒)</span>
              {!isNaN(insertDuration) && (
                <span
                  className="lyric-modal-label"
                  style={{ color: insertDuration >= 0.1 ? "var(--muted)" : "#b91c1c" }}
                >
                  長度：{insertDuration.toFixed(2)} 秒
                </span>
              )}
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center", fontSize: "12.5px" }}>
              <label style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
                <span className="lyric-modal-label">起</span>
                <input
                  type="number"
                  step="0.01"
                  className="dev-start-input"
                  style={{ width: "80px" }}
                  value={startStr}
                  onChange={(e) => {
                    setManualInsertTime(true);
                    setStartStr(e.target.value);
                    setError(null);
                  }}
                />
              </label>
              <button
                type="button"
                className="dev-btn"
                onClick={() => {
                  setManualInsertTime(true);
                  setStartStr(currentTime.toFixed(2));
                }}
              >
                起=目前 ({currentTime.toFixed(2)}s)
              </button>
              <label style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
                <span className="lyric-modal-label">訖</span>
                <input
                  type="number"
                  step="0.01"
                  className="dev-start-input"
                  style={{ width: "80px" }}
                  value={endStr}
                  onChange={(e) => {
                    setManualInsertTime(true);
                    setEndStr(e.target.value);
                    setError(null);
                  }}
                />
              </label>
              <button
                type="button"
                className="dev-btn"
                onClick={() => {
                  setManualInsertTime(true);
                  setEndStr(currentTime.toFixed(2));
                }}
              >
                訖=目前
              </button>
            </div>
          </div>

          <label className="ouen-append-check">
            <input
              type="checkbox"
              checked={overlap}
              onChange={(e) => {
                const nextOverlap = e.target.checked;
                setOverlap(nextOverlap);
                if (!manualInsertTime) {
                  const range = computeInsertRange(modal, insertPos, insertText, nextOverlap);
                  setStartStr(range.start.toFixed(2));
                  setEndStr(range.end.toFixed(2));
                }
              }}
            />
            <span>重疊副唱（允許與前後主線重疊；加括號即顯示為縮排副唱）</span>
          </label>

          {error && <div className="ouen-editor-error">{error}</div>}

          <div className="lyric-modal-footer">
            <button type="button" className="dev-btn" onClick={onClose}>
              取消
            </button>
            <button
              type="submit"
              className="dev-btn dev-btn-primary"
              disabled={!insertText.trim() || isNaN(insertDuration) || insertDuration < 0.1}
            >
              確認新增
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
