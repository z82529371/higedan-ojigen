import { memo, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { LyricLine, ResolvedOuenPoint } from "../types";
import {
  ACTION_LABEL,
  buildBarBackground,
  buildOuenRows,
  getCountdownSeconds,
  getLineSeekTarget,
  groupFragmentsForRender,
  isOuenPointActive,
  type LineMarker,
  type LyricFragment,
} from "../lyrics/projection";
import { isElementInVisibleLyricsArea, smoothScrollToElement } from "../lyrics/smoothScroll";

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
  isPlaying?: boolean;
  followSignal?: number;
  onSeek: (time: number) => void;
  lockedLines?: Set<number>;
  devMode?: boolean;
  renderDevLineToolbar?: (ctx: DevLineToolbarContext) => ReactNode;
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

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export const LyricsArea = memo(function LyricsArea({
  lyrics,
  ouenPoints,
  currentIndex,
  activeIndices,
  currentTime,
  isPlaying = false,
  followSignal = 0,
  onSeek,
  lockedLines,
  devMode,
  renderDevLineToolbar,
}: LyricsAreaProps) {
  const rowRefs = useRef<(HTMLDivElement | null)[]>([]);
  const programmaticScrollUntilRef = useRef(0);
  const lastProgrammaticScrollYRef = useRef(0);
  const cancelScrollRef = useRef<(() => void) | null>(null);
  const prevFollowSignalRef = useRef(followSignal);
  const pendingTimeFallbackRef = useRef(false);
  const currentTimeRef = useRef(currentTime);
  currentTimeRef.current = currentTime;
  const [autoScrollPaused, setAutoScrollPaused] = useState(false);
  const [activeRowVisible, setActiveRowVisible] = useState(true);
  const rows = useMemo(() => buildOuenRows(lyrics, ouenPoints), [lyrics, ouenPoints]);

  const findScrollRowIndex = useCallback(
    (lineIndex: number | null, allowTimeFallback: boolean): number => {
      if (lineIndex !== null) {
        return rows.findIndex((r) => r.kind === "line" && r.lineIndex === lineIndex);
      }
      if (!allowTimeFallback) return -1;
      const t = currentTimeRef.current;
      const standaloneIdx = rows.findIndex(
        (r) =>
          r.kind === "standalone" &&
          t >= Math.max(0, r.point.start - 3) &&
          t < r.point.end,
      );
      if (standaloneIdx >= 0) return standaloneIdx;
      return rows.findIndex((r) => (r.kind === "line" ? r.line.start : r.time) >= t);
    },
    [rows],
  );

  const scrollToRow = useCallback(
    (lineIndex: number | null, allowTimeFallback: boolean) => {
      const idx = findScrollRowIndex(lineIndex, allowTimeFallback);
      if (idx < 0) return;
      const el = rowRefs.current[idx];
      if (!el) return;

      cancelScrollRef.current?.();
      cancelScrollRef.current = null;

      if (prefersReducedMotion()) {
        programmaticScrollUntilRef.current = Date.now() + 250;
        el.scrollIntoView({ block: "center", behavior: "auto" });
        lastProgrammaticScrollYRef.current = window.scrollY;
        return;
      }

      cancelScrollRef.current = smoothScrollToElement(el, {
        durationMs: 420,
        onFrame: () => {
          programmaticScrollUntilRef.current = Date.now() + 250;
          lastProgrammaticScrollYRef.current = window.scrollY;
        },
        onComplete: () => {
          cancelScrollRef.current = null;
          programmaticScrollUntilRef.current = Date.now() + 250;
          lastProgrammaticScrollYRef.current = window.scrollY;
        },
      });
    },
    [findScrollRowIndex],
  );

  useEffect(() => () => cancelScrollRef.current?.(), []);

  useEffect(() => {
    const followTriggered = followSignal !== prevFollowSignalRef.current;
    prevFollowSignalRef.current = followSignal;
    if (followTriggered && autoScrollPaused) {
      pendingTimeFallbackRef.current = true;
      setAutoScrollPaused(false);
      return;
    }
    if (autoScrollPaused && !followTriggered) return;
    const allowTimeFallback = followTriggered || pendingTimeFallbackRef.current;
    pendingTimeFallbackRef.current = false;
    scrollToRow(currentIndex, allowTimeFallback);
  }, [currentIndex, followSignal, autoScrollPaused, scrollToRow]);

  useEffect(() => {
    if (!isPlaying || currentIndex === null) return;

    const pauseOnUserScroll = () => {
      cancelScrollRef.current?.();
      cancelScrollRef.current = null;
      programmaticScrollUntilRef.current = 0;
      setAutoScrollPaused(true);
    };
    const handleScroll = () => {
      if (cancelScrollRef.current !== null) return;
      if (Date.now() <= programmaticScrollUntilRef.current) return;
      if (Math.abs(window.scrollY - lastProgrammaticScrollYRef.current) < 3) return;
      setAutoScrollPaused(true);
    };

    window.addEventListener("wheel", pauseOnUserScroll, { passive: true });
    window.addEventListener("touchmove", pauseOnUserScroll, { passive: true });
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      window.removeEventListener("wheel", pauseOnUserScroll);
      window.removeEventListener("touchmove", pauseOnUserScroll);
      window.removeEventListener("scroll", handleScroll);
    };
  }, [isPlaying, currentIndex]);

  useEffect(() => {
    if (!autoScrollPaused || currentIndex === null) {
      setActiveRowVisible(true);
      return;
    }

    const updateVisibility = () => {
      const idx = findScrollRowIndex(currentIndex, false);
      const el = idx >= 0 ? rowRefs.current[idx] : null;
      setActiveRowVisible(el ? isElementInVisibleLyricsArea(el) : false);
    };

    updateVisibility();
    window.addEventListener("scroll", updateVisibility, { passive: true });
    window.addEventListener("resize", updateVisibility, { passive: true });
    return () => {
      window.removeEventListener("scroll", updateVisibility);
      window.removeEventListener("resize", updateVisibility);
    };
  }, [autoScrollPaused, currentIndex, findScrollRowIndex]);

  const handleJumpToActive = useCallback(() => {
    setAutoScrollPaused(false);
  }, []);

  const seekAndFollow = useCallback(
    (time: number) => {
      setAutoScrollPaused(false);
      onSeek(time);
    },
    [onSeek],
  );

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
                seekAndFollow(getLineSeekTarget(item.line));
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  seekAndFollow(getLineSeekTarget(item.line));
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
            onClick={() => seekAndFollow(item.time)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                seekAndFollow(item.time);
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
      {autoScrollPaused && currentIndex !== null && !activeRowVisible && (
        <button
          type="button"
          className="jump-to-active-btn"
          onClick={handleJumpToActive}
        >
          回到目前歌詞
        </button>
      )}
    </div>
  );
});
