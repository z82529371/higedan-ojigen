import { memo, useEffect, useMemo, useRef, type CSSProperties, type ReactNode } from "react";
import type { LyricLine, OuenActionType, ResolvedOuenPoint } from "../types";
import {
  ACTION_COLOR,
  ACTION_LABEL,
  buildOuenRows,
  getCountdownSeconds,
  type LineMarker,
  type LyricFragment,
} from "../lyrics/projection";

interface LyricsAreaProps {
  lyrics: LyricLine[];
  ouenPoints: ResolvedOuenPoint[];
  currentIndex: number | null;
  activeIndices?: Set<number>;
  currentTime: number;
  isPlaying?: boolean;
  onSeek: (time: number) => void;
  onAdjustLineTime?: (lineIndex: number, delta: number) => void;
  onSetLineStart?: (lineIndex: number, targetStart: number) => void;
  onSetLineEnd?: (lineIndex: number, targetEnd: number) => void;
  onQuickAddOuen?: (lineIndex: number) => void;
  onOpenSplitModal?: (lineIndex: number) => void;
  onOpenMergeModal?: (lineIndex: number) => void;
  onOpenInsertModal?: (insertIndex: number) => void;
  onRemoveLine?: (lineIndex: number) => void;
  lockedLines?: Set<number>;
  onToggleLock?: (lineIndex: number) => void;
  onToggleOverlap?: (lineIndex: number) => void;
  devMode?: boolean;
}

const TIME_DELTAS = [-5, -1, -0.1, 0.1, 1, 5] as const;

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
            const active = m.point.start <= currentTime && currentTime < m.point.end;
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
    const active = m.point.start <= currentTime && currentTime < m.point.end;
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
  onOpenSplitModal?: (lineIndex: number) => void;
  onOpenMergeModal?: (lineIndex: number) => void;
  canMergeNext?: boolean;
  onOpenInsertModal?: (insertIndex: number) => void;
  onRemoveLine?: (lineIndex: number) => void;
  canRemoveLine?: boolean;
  hasOuen?: boolean;
}

function DevLineToolbar({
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
  onOpenSplitModal,
  onOpenMergeModal,
  canMergeNext,
  onOpenInsertModal,
  onRemoveLine,
  canRemoveLine,
  hasOuen,
}: DevLineToolbarProps) {
  return (
    <span className="dev-toolbar" onClick={(e) => e.stopPropagation()}>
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
      {!isLocked && (
        <>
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
          {onToggleOverlap && (
            <button
              type="button"
              className={`dev-btn${line.overlap ? " active" : ""}`}
              title="允許與前後行時間重疊、微調不推擠前後句（加括號即顯示為副唱樣式）"
              onClick={() => onToggleOverlap(lineIndex)}
            >
              {line.overlap ? "✓ 重疊" : "重疊"}
            </button>
          )}
          {onOpenSplitModal && (
            <button
              type="button"
              className="dev-btn"
              title="切分這行歌詞為兩行"
              aria-label="切分這行歌詞為兩行"
              onClick={() => onOpenSplitModal(lineIndex)}
            >
              ✂
            </button>
          )}
          {onOpenMergeModal && canMergeNext && (
            <button
              type="button"
              className="dev-btn"
              title="與下一行合併為一行"
              aria-label="與下一行合併為一行"
              onClick={() => onOpenMergeModal(lineIndex)}
            >
              ⇵
            </button>
          )}
          {onOpenInsertModal && (
            <button
              type="button"
              className="dev-btn"
              title="在這行之前或之後新增一行歌詞（可設為重疊副唱）"
              aria-label="在此行前後新增歌詞"
              onClick={() => onOpenInsertModal(lineIndex)}
            >
              ＋
            </button>
          )}
          {onRemoveLine && canRemoveLine && (
            <button
              type="button"
              className="dev-btn"
              title="刪除此行歌詞"
              aria-label="刪除此行歌詞"
              onClick={() => onRemoveLine(lineIndex)}
            >
              🗑
            </button>
          )}
        </>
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
  isPlaying: _isPlaying,
  onSeek,
  onAdjustLineTime,
  onSetLineStart,
  onSetLineEnd,
  onQuickAddOuen,
  onOpenSplitModal,
  onOpenMergeModal,
  onOpenInsertModal,
  onRemoveLine,
  lockedLines,
  onToggleLock,
  onToggleOverlap,
  devMode,
}: LyricsAreaProps) {
  void _isPlaying;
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
        : item.point.start <= currentTime && currentTime < item.point.end;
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
              className={`chant-line ${isActive ? "active" : "dimmed"}${countdown !== null ? " counting-down" : ""}${item.line.overlap && /^[(\uFF08].*[)\uFF09]$/.test(item.line.text.trim()) ? " overlap" : ""}${devMode && isLocked ? " locked" : ""} ${item.actionTypes.join(" ")}`}
              style={
                item.actionTypes.length > 0
                  ? ({ "--bar-bg": buildBarBackground(item.actionTypes) } as CSSProperties)
                  : undefined
              }
              onClick={() => onSeek(item.line.start)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  onSeek(item.line.start);
                }
              }}
            >
              <div
                className={`chant-time${hasOuen ? " has-ouen" : ""}`}
                style={{ display: "flex", flexWrap: "wrap", gap: "8px", justifyContent: "space-between", alignItems: "center" }}
              >
                <span>
                  {devMode && (
                    <>
                      {item.line.start.toFixed(1)}s ~ {item.line.end.toFixed(1)}s
                      <span style={{ fontSize: "11px", color: "#888", marginLeft: "6px" }}>
                        (長度: {(item.line.end - item.line.start).toFixed(1)}秒)
                      </span>
                      {isActive && (
                        <span style={{ fontSize: "11px", color: "#0071e3", fontWeight: "bold", marginLeft: "6px" }}>
                          ▶ 已唱 {(currentTime - item.line.start).toFixed(1)}s / 剩 {(item.line.end - currentTime).toFixed(1)}s
                        </span>
                      )}
                      {" · "}
                    </>
                  )}
                  {devMode && countdown !== null && (
                    <span className="line-countdown-inline">⏳ {countdown}</span>
                  )}
                </span>
                {onAdjustLineTime && (
                  <DevLineToolbar
                    line={item.line}
                    lineIndex={item.lineIndex}
                    currentTime={currentTime}
                    isLocked={isLocked}
                    onToggleLock={onToggleLock}
                    onToggleOverlap={onToggleOverlap}
                    onAdjustLineTime={onAdjustLineTime}
                    onSetLineStart={onSetLineStart}
                    onSetLineEnd={onSetLineEnd}
                    onQuickAddOuen={onQuickAddOuen}
                    onOpenSplitModal={onOpenSplitModal}
                    onOpenMergeModal={onOpenMergeModal}
                    canMergeNext={item.lineIndex + 1 < lyrics.length}
                    onOpenInsertModal={onOpenInsertModal}
                    onRemoveLine={onRemoveLine}
                    canRemoveLine={lyrics.length > 1}
                    hasOuen={item.actionTypes.length > 0 || item.markers.length > 0}
                  />
                )}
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

        const isActive = item.point.start <= currentTime && currentTime < item.point.end;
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
