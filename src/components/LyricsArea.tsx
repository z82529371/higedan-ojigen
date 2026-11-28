import { memo, useEffect, useMemo, useRef, type CSSProperties } from "react";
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
  lockedLines?: Set<number>;
  onToggleLock?: (lineIndex: number) => void;
  devMode?: boolean;
}

const TIME_DELTAS = [-5, -1, -0.1, 0.1, 1, 5] as const;

function renderLyricFragments(fragments: LyricFragment[], currentTime: number) {
  return fragments.map((f, i) => {
    const hasMarkers = f.attachedMarkers && f.attachedMarkers.length > 0;
    const textSpan = (
      <span key="txt" style={f.color ? { color: f.color } : undefined}>
        {f.text}
      </span>
    );

    if (!hasMarkers && !f.romaji) {
      return textSpan;
    }

    return (
      <span key={i} className="inline-anchored-fragment">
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
        {f.romaji && <span className="fragment-romaji">{f.romaji}</span>}
      </span>
    );
  });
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

function renderTypeLabel(actionTypes: readonly OuenActionType[]) {
  if (actionTypes.length === 0) return null;
  return (
    <span className="chant-type-label">
      (
      {actionTypes.map((type, idx) => (
        <span key={type}>
          {idx > 0 && "、"}
          <span style={{ color: ACTION_COLOR[type], fontWeight: 800 }}>{ACTION_LABEL[type]}</span>
        </span>
      ))}
      )
    </span>
  );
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
  onAdjustLineTime: (lineIndex: number, delta: number) => void;
  onSetLineStart?: (lineIndex: number, targetStart: number) => void;
  onSetLineEnd?: (lineIndex: number, targetEnd: number) => void;
  onQuickAddOuen?: (lineIndex: number) => void;
  hasOuen?: boolean;
}

function DevLineToolbar({
  line,
  lineIndex,
  currentTime,
  isLocked,
  onToggleLock,
  onAdjustLineTime,
  onSetLineStart,
  onSetLineEnd,
  onQuickAddOuen,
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
          onClick={() => onToggleLock(lineIndex)}
        >
          {isLocked ? "🔒 已鎖定" : "🔓 鎖定"}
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
              設為開頭
            </button>
          )}
          {onSetLineEnd && (
            <button
              type="button"
              className="dev-btn dev-btn-stamp"
              title={`將本句結尾設為目前播放時間 ${currentTime.toFixed(2)}s（並自動接續下一句）`}
              onClick={() => onSetLineEnd(lineIndex, Number(currentTime.toFixed(2)))}
            >
              設為結尾
            </button>
          )}
          {TIME_DELTAS.map((delta) => (
            <button
              key={delta}
              type="button"
              className="dev-btn"
              onClick={() => onAdjustLineTime(lineIndex, delta)}
            >
              {delta > 0 ? `+${delta}s` : `${delta}s`}
            </button>
          ))}
          {onSetLineStart && (
            <span className="dev-start-wrap">
              <span className="dev-start-label">開頭:</span>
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
  lockedLines,
  onToggleLock,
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

  return (
    <div className="read-mode">
      {rows.map((item, i) => {
        if (item.kind === "line") {
          const isActive = activeIndices ? activeIndices.has(item.lineIndex) : item.lineIndex === currentIndex;
          const isLocked = lockedLines?.has(item.lineIndex) ?? false;
          const countdown = getCountdownSeconds(item, currentTime);

          return (
            <div
              key={i}
              role="button"
              tabIndex={0}
              ref={(el) => {
                rowRefs.current[i] = el;
              }}
              className={`chant-line ${isActive ? "active" : "dimmed"}${countdown !== null ? " counting-down" : ""}${item.line.overlap ? " overlap" : ""}${devMode && isLocked ? " locked" : ""} ${item.actionTypes.join(" ")}`}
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
                className="chant-time"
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
                  {countdown !== null && <span className="line-countdown-inline">⏳{countdown}</span>}
                  {renderTypeLabel(item.actionTypes)}
                </span>
                {onAdjustLineTime && (
                  <DevLineToolbar
                    line={item.line}
                    lineIndex={item.lineIndex}
                    currentTime={currentTime}
                    isLocked={isLocked}
                    onToggleLock={onToggleLock}
                    onAdjustLineTime={onAdjustLineTime}
                    onSetLineStart={onSetLineStart}
                    onSetLineEnd={onSetLineEnd}
                    onQuickAddOuen={onQuickAddOuen}
                    hasOuen={item.actionTypes.length > 0 || item.markers.length > 0}
                  />
                )}
              </div>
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
            <div className="standalone-meta">
              {countdown !== null && <span className="line-countdown-inline">⏳{countdown}</span>}
              {renderTypeLabel(item.actionTypes)}
            </div>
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
