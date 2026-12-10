import { memo, useEffect, useMemo, useRef, type CSSProperties, type ReactNode } from "react";
import type { LyricLine, OuenActionType, ResolvedOuenPoint } from "../types";
import {
  ACTION_COLOR,
  ACTION_LABEL,
  buildOuenRows,
  getCountdownSeconds,
  groupFragmentsForRender,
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
  return groupFragmentsForRender(fragments).map((run, idx) => {
    if (run.kind === "romaji-group") {
      return (
        <span key={idx} className="inline-anchored-fragment">
          <span>
            {run.fragments.map((item, k) => renderSingleFragment(item, k, currentTime, true))}
          </span>
          {run.romaji && <span className="fragment-romaji">{run.romaji}</span>}
        </span>
      );
    }
    return renderSingleFragment(run.fragment, idx, currentTime);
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
