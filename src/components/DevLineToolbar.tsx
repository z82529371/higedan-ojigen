import { useEffect, useRef, useState } from "react";
import type { LyricLine } from "../types";

const TIME_DELTAS = [-5, -1, -0.1, 0.1, 1, 5] as const;

export interface DevLineToolbarProps {
  line: LyricLine;
  lineIndex: number;
  currentTime: number;
  isLocked: boolean;
  onToggleLock?: (lineIndex: number) => void;
  onToggleOverlap?: (lineIndex: number) => void;
  onAdjustLineTime: (lineIndex: number, delta: number) => void;
  onSetLineStart?: (lineIndex: number, targetStart: number) => void;
  onSetLineEnd?: (lineIndex: number, targetEnd: number) => void;
  onQuickAddOuen?: (lineIndex: number) => void;
  onOpenEditModal?: (lineIndex: number) => void;
  onOpenSplitModal?: (lineIndex: number) => void;
  onOpenMergeModal?: (lineIndex: number) => void;
  canMergeNext?: boolean;
  onOpenInsertModal?: (insertIndex: number) => void;
  onRemoveLine?: (lineIndex: number) => void;
  canRemoveLine?: boolean;
  hasOuen?: boolean;
}

export function DevLineToolbar({
  line,
  lineIndex,
  currentTime,
  isLocked,
  onToggleLock,
  onToggleOverlap,
  onAdjustLineTime,
  onSetLineStart,
  onSetLineEnd,
  onQuickAddOuen,
  onOpenEditModal,
  onOpenSplitModal,
  onOpenMergeModal,
  canMergeNext,
  onOpenInsertModal,
  onRemoveLine,
  canRemoveLine,
  hasOuen,
}: DevLineToolbarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuUp, setMenuUp] = useState(false);
  const menuRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  const hasMoreMenu = Boolean(
    onOpenEditModal ||
      onToggleOverlap ||
      onOpenSplitModal ||
      (onOpenMergeModal && canMergeNext) ||
      onOpenInsertModal ||
      (onRemoveLine && canRemoveLine),
  );

  return (
    <span className="dev-toolbar" onClick={(e) => e.stopPropagation()}>
      {(onQuickAddOuen || onToggleLock) && (
        <span className="dev-toolbar-actions">
          {onQuickAddOuen && (
            <button
              type="button"
              className="dev-btn"
              title={hasOuen ? "編輯此句應援點" : "以此句時間區間新增應援點"}
              onClick={() => onQuickAddOuen(lineIndex)}
            >
              {hasOuen ? "✎ 應援" : "+ 應援"}
            </button>
          )}
          {onToggleLock && (
            <button
              type="button"
              className={`dev-btn dev-btn-lock${isLocked ? " locked" : ""}`}
              title={isLocked ? "已鎖定（點擊解鎖）" : "未鎖定（點擊鎖定）"}
              onClick={() => onToggleLock(lineIndex)}
            >
              {isLocked ? "🔒" : "🔓"}
            </button>
          )}
        </span>
      )}
      {!isLocked && (
        <>
          {(onSetLineStart || onSetLineEnd) && (
            <span className="dev-btn-group" role="group" aria-label="時間戳記">
              {onSetLineStart && (
                <button
                  type="button"
                  className="dev-btn dev-btn-stamp"
                  title={`將本句開頭設為目前播放時間 ${currentTime.toFixed(2)}s`}
                  onClick={() => onSetLineStart(lineIndex, Number(currentTime.toFixed(2)))}
                >
                  開頭
                </button>
              )}
              {onSetLineEnd && (
                <button
                  type="button"
                  className="dev-btn dev-btn-stamp"
                  title={`將本句結尾設為目前播放時間 ${currentTime.toFixed(2)}s（並自動接續下一句）`}
                  onClick={() => onSetLineEnd(lineIndex, Number(currentTime.toFixed(2)))}
                >
                  結尾
                </button>
              )}
            </span>
          )}
          <span className="dev-btn-group" role="group" aria-label="結束時間微調">
            {TIME_DELTAS.map((delta) => (
              <button
                key={delta}
                type="button"
                className="dev-btn"
                title={`調整結束時間 ${delta > 0 ? `+${delta}` : delta} 秒`}
                onClick={() => onAdjustLineTime(lineIndex, delta)}
              >
                {delta > 0 ? `+${delta}` : `${delta}`}
              </button>
            ))}
          </span>
          {onSetLineStart && (
            <span className="dev-start-wrap">
              <span className="dev-start-label">起:</span>
              <input
                type="number"
                step="0.01"
                defaultValue={line.start}
                key={line.start}
                className="dev-start-input"
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    const val = parseFloat((e.target as HTMLInputElement).value);
                    if (!isNaN(val) && val >= 0) {
                      onSetLineStart(lineIndex, val);
                    }
                  }
                }}
                onBlur={(e) => {
                  const val = parseFloat(e.target.value);
                  if (!isNaN(val) && val >= 0 && val !== line.start) {
                    onSetLineStart(lineIndex, val);
                  }
                }}
              />
            </span>
          )}
        </>
      )}
      {!isLocked && hasMoreMenu && (
        <span className="dev-menu-wrap" ref={menuRef}>
          <button
            type="button"
            className={`dev-btn dev-menu-trigger${line.overlap ? " active" : ""}`}
            aria-label="更多歌詞操作"
            aria-expanded={menuOpen}
            title={line.overlap ? "更多歌詞操作（已開啟重疊副唱）" : "更多歌詞操作"}
            onClick={() => {
              if (!menuOpen) {
                const triggerRect = menuRef.current?.getBoundingClientRect();
                const bottomBarTop =
                  document.querySelector(".song-bottom-bar")?.getBoundingClientRect().top ??
                  window.innerHeight;
                const stickyBottom =
                  document.querySelector(".player-sticky-wrap")?.getBoundingClientRect().bottom ?? 0;
                if (triggerRect) {
                  const spaceBelow = bottomBarTop - triggerRect.bottom;
                  const spaceAbove = triggerRect.top - stickyBottom;
                  setMenuUp(spaceBelow < 230 && spaceAbove > spaceBelow);
                } else {
                  setMenuUp(false);
                }
              }
              setMenuOpen((prev) => !prev);
            }}
          >
            {line.overlap ? "重疊 ⋯" : "⋯"}
          </button>
          {menuOpen && (
            <div className={`dev-menu${menuUp ? " is-up" : ""}`} role="menu">
              {onOpenEditModal && (
                <button
                  type="button"
                  role="menuitem"
                  className="dev-menu-item"
                  aria-label="編輯這行歌詞文字"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenEditModal(lineIndex);
                  }}
                >
                  <span>✎</span>
                  <span>編輯文字</span>
                </button>
              )}
              {onToggleOverlap && (
                <button
                  type="button"
                  role="menuitem"
                  className={`dev-menu-item${line.overlap ? " active" : ""}`}
                  title="允許與前後行時間重疊、微調不推擠前後句（加括號即顯示為副唱樣式）"
                  onClick={() => {
                    setMenuOpen(false);
                    onToggleOverlap(lineIndex);
                  }}
                >
                  <span>{line.overlap ? "✓" : "○"}</span>
                  <span>重疊副唱</span>
                </button>
              )}
              {onOpenSplitModal && (
                <button
                  type="button"
                  role="menuitem"
                  className="dev-menu-item"
                  aria-label="切分這行歌詞為兩行"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenSplitModal(lineIndex);
                  }}
                >
                  <span>✂</span>
                  <span>切分兩行</span>
                </button>
              )}
              {onOpenMergeModal && canMergeNext && (
                <button
                  type="button"
                  role="menuitem"
                  className="dev-menu-item"
                  aria-label="與下一行合併為一行"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenMergeModal(lineIndex);
                  }}
                >
                  <span>⇵</span>
                  <span>與下句合併</span>
                </button>
              )}
              {onOpenInsertModal && (
                <button
                  type="button"
                  role="menuitem"
                  className="dev-menu-item"
                  aria-label="在此行前後新增歌詞"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenInsertModal(lineIndex);
                  }}
                >
                  <span>＋</span>
                  <span>前後新增</span>
                </button>
              )}
              {onRemoveLine && canRemoveLine && (
                <>
                  <div className="dev-menu-divider" />
                  <button
                    type="button"
                    role="menuitem"
                    className="dev-menu-item danger"
                    aria-label="刪除此行歌詞"
                    onClick={() => {
                      setMenuOpen(false);
                      onRemoveLine(lineIndex);
                    }}
                  >
                    <span>🗑</span>
                    <span>刪除此行</span>
                  </button>
                </>
              )}
            </div>
          )}
        </span>
      )}
    </span>
  );
}
