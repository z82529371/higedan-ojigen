import { memo, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { LyricLine, OuenActionType, ResolvedOuenPoint } from "../types";
import {
  ACTION_COLOR,
  ACTION_LABEL,
  buildOuenRows,
  getCountdownSeconds,
  isOuenPointActive,
  type LineMarker,
  type LyricFragment,
} from "../lyrics/projection";

export interface DevLineToolbarContext {
  line: LyricLine;
  lineIndex: number;
  isLocked: boolean;
  hasOuen: boolean;
}

interface LyricsAreaProps {
  lyrics: LyricLine[];
  ouenPoints: ResolvedOuenPoint[];
  currentIndex: number | null;
  activeIndices?: Set<number>;
  currentTime: number;
  onSeek: (time: number) => void;
  lockedLines?: Set<number>;
  devMode?: boolean;
  renderDevLineToolbar?: (ctx: DevLineToolbarContext) => ReactNode;
}

const TIME_DELTAS = [-5, -1, -0.1, 0.1, 1, 5] as const;

function getLineSeekTarget(line: Pick<LyricLine, "start" | "end">): number {
  return Math.min(line.start + 0.02, (line.start + line.end) / 2);
}

function renderSingleFragment(
  f: LyricFragment,
  key: number,
  currentTime: number,
  suppressRomaji = false,
) {
  const hasMarkers = f.attachedMarkers && f.attachedMarkers.length > 0;
  const romaji = suppressRomaji ? undefined : f.romaji;
  const textSpan = (
    <span key={hasMarkers || romaji ? "txt" : key} style={f.color ? { color: f.color } : undefined}>
      {f.text}
    </span>
  );

  if (!hasMarkers && !romaji) {
    return textSpan;
  }

  return (
    <span key={key} className="inline-anchored-fragment">
      {hasMarkers && (
        <span className="inline-anchored-markers">
          {f.attachedMarkers!.map((m, j) => {
            const active = isOuenPointActive(m.point, currentTime);
            return (
              <span
                key={j}
                className={`chant-marker ${m.type}${active ? " active-point" : ""}`}
                style={{ "--marker-color": m.color } as CSSProperties}
                title={ACTION_LABEL[m.type]}
              >
                {m.label}
                {m.romaji && <span className="marker-romaji">{m.romaji}</span>}
              </span>
            );
          })}
        </span>
      )}
      {textSpan}
      {romaji && <span className="fragment-romaji">{romaji}</span>}
    </span>
  );
}

function renderLyricFragments(fragments: LyricFragment[], currentTime: number) {
  const nodes: ReactNode[] = [];
  let i = 0;
  while (i < fragments.length) {
    const f = fragments[i];
    if (f.romajiGroup !== undefined) {
      const groupId = f.romajiGroup;
      let j = i + 1;
      while (j < fragments.length && fragments[j].romajiGroup === groupId) {
        j++;
      }
      const group = fragments.slice(i, j);
      const groupRomaji = group.find((item) => item.romaji)?.romaji;
      nodes.push(
        <span key={i} className="inline-anchored-fragment">
          <span>{group.map((item, k) => renderSingleFragment(item, i + k, currentTime, true))}</span>
          {groupRomaji && <span className="fragment-romaji">{groupRomaji}</span>}
        </span>,
      );
      i = j;
      continue;
    }
    nodes.push(renderSingleFragment(f, i, currentTime));
    i++;
  }
  return nodes;
}

function buildBarBackground(actionTypes: readonly OuenActionType[]): string | undefined {
  if (actionTypes.length === 0) return undefined;
  if (actionTypes.length === 1) return ACTION_COLOR[actionTypes[0]];
  const step = 100 / actionTypes.length;
  const stops = actionTypes.map((type, i) => {
    const start = (i * step).toFixed(2);
    const end = ((i + 1) * step).toFixed(2);
    return `${ACTION_COLOR[type]} ${start}%, ${ACTION_COLOR[type]} ${end}%`;
  });
  return `linear-gradient(to bottom, ${stops.join(", ")})`;
}

function renderMarkerBadges(markers: readonly LineMarker[], currentTime: number) {
  return markers.map((m, j) => {
    const active = isOuenPointActive(m.point, currentTime);
    return (
      <span
        key={j}
        className={`chant-marker ${m.type}${active ? " active-point" : ""}`}
        style={{ "--marker-color": m.color } as CSSProperties}
        title={ACTION_LABEL[m.type]}
      >
        {m.label}
        {m.romaji && <span className="marker-romaji">{m.romaji}</span>}
      </span>
    );
  });
}

interface DevLineToolbarProps {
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

export const LyricsArea = memo(function LyricsArea({
  lyrics,
  ouenPoints,
  currentIndex,
  activeIndices,
  currentTime,
  onSeek,
  lockedLines,
  devMode,
  renderDevLineToolbar,
}: LyricsAreaProps) {
  const rowRefs = useRef<(HTMLDivElement | null)[]>([]);
  const rows = useMemo(() => buildOuenRows(lyrics, ouenPoints), [lyrics, ouenPoints]);

  useEffect(() => {
    if (currentIndex === null) return;
    const idx = rows.findIndex((r) => r.kind === "line" && r.lineIndex === currentIndex);
    if (idx >= 0) {
      rowRefs.current[idx]?.scrollIntoView({ block: "center", behavior: "smooth" });
    }
  }, [currentIndex, rows]);

  const activeRowIndices = new Set<number>();
  rows.forEach((item, idx) => {
    const active =
      item.kind === "line"
        ? activeIndices
          ? activeIndices.has(item.lineIndex)
          : item.lineIndex === currentIndex
        : isOuenPointActive(item.point, currentTime);
    if (active) activeRowIndices.add(idx);
  });

  return (
    <div className={`read-mode${devMode ? " is-dev" : ""}`}>
      {rows.map((item, i) => {
        if (item.kind === "line") {
          const isActive = activeRowIndices.has(i);
          const isLocked = lockedLines?.has(item.lineIndex) ?? false;
          const countdown = getCountdownSeconds(item, currentTime);
          const hasOuen = item.actionTypes.length > 0 || item.markers.length > 0;

          return (
            <div
              key={i}
              role="button"
              tabIndex={0}
              ref={(el) => {
                rowRefs.current[i] = el;
              }}
              className={`chant-line ${isActive ? "active" : "dimmed"}${countdown !== null ? " counting-down" : ""}${item.isOverlapEcho ? " overlap" : ""}${devMode && isLocked ? " locked" : ""} ${item.actionTypes.join(" ")}`}
              style={
                item.actionTypes.length > 0
                  ? ({ "--bar-bg": buildBarBackground(item.actionTypes) } as CSSProperties)
                  : undefined
              }
              onClick={(e) => {
                if (e.detail > 0) {
                  e.currentTarget.blur();
                }
                if (window.getSelection()?.toString()) return;
                onSeek(getLineSeekTarget(item.line));
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  onSeek(getLineSeekTarget(item.line));
                }
              }}
            >
              <div className={`chant-time${hasOuen ? " has-ouen" : ""}`}>
                {devMode && (
                  <div className="chant-time-meta">
                    <span>
                      {item.line.start.toFixed(1)}s ~ {item.line.end.toFixed(1)}s
                    </span>
                    <span className="chant-time-len">
                      (長度: {(item.line.end - item.line.start).toFixed(1)}秒)
                    </span>
                    {isActive && (
                      <span className="chant-time-live">
                        ▶ 已唱 {(currentTime - item.line.start).toFixed(1)}s / 剩 {(item.line.end - currentTime).toFixed(1)}s
                      </span>
                    )}
                    {countdown !== null && (
                      <span className="line-countdown-inline">⏳ {countdown}</span>
                    )}
                  </div>
                )}
                {renderDevLineToolbar?.({
                  line: item.line,
                  lineIndex: item.lineIndex,
                  isLocked,
                  hasOuen,
                })}
              </div>
              {!devMode && countdown !== null && (
                <span className="line-countdown-inline">
                  <span>⏳</span>
                  <span>{countdown}</span>
                </span>
              )}
              {item.markers.length > 0 && (
                <div className="chant-markers">{renderMarkerBadges(item.markers, currentTime)}</div>
              )}
              <div className="chant-text">
                {renderLyricFragments(item.coloring.fragments, currentTime)}
              </div>
              {(item.line.romaji ?? item.romaji) && (
                <div className="chant-romaji">{item.line.romaji ?? item.romaji}</div>
              )}
            </div>
          );
        }

        const isActive = isOuenPointActive(item.point, currentTime);
        const countdown = getCountdownSeconds(item, currentTime);
        return (
          <div
            key={i}
            role="button"
            tabIndex={0}
            ref={(el) => {
              rowRefs.current[i] = el;
            }}
            className={`chant-line marker-line ${item.topClass}${isActive ? " active" : " dimmed"}${countdown !== null ? " counting-down" : ""}`}
            style={
              item.actionTypes.length > 0
                ? ({ "--bar-bg": buildBarBackground(item.actionTypes) } as CSSProperties)
                : undefined
            }
            onClick={() => onSeek(item.time)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                onSeek(item.time);
              }
            }}
          >
            {devMode && countdown !== null && (
              <div className="standalone-meta">
                <span className="line-countdown-inline">⏳ {countdown}</span>
              </div>
            )}
            {!devMode && countdown !== null && (
              <span className="line-countdown-inline">
                <span>⏳</span>
                <span>{countdown}</span>
              </span>
            )}
            {item.markers.some((m) => m.type !== "chorus") && (
              <div className="standalone-gestures">
                {renderMarkerBadges(item.markers.filter((m) => m.type !== "chorus"), currentTime)}
              </div>
            )}
            {item.markers
              .filter((m) => m.type === "chorus")
              .map((m, j) => (
                <div key={j} className="standalone-chorus" style={{ color: m.color }}>
                  {m.label}
                  {m.romaji && <span className="marker-romaji">{m.romaji}</span>}
                </div>
              ))}
          </div>
        );
      })}
    </div>
  );
});
