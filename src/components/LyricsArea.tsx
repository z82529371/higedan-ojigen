import {
  memo,
  useCallback,
  useMemo,
  type CSSProperties,
  type MutableRefObject,
  type ReactNode,
} from "react";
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
import { useLyricsAutoScroll } from "../lyrics/useLyricsAutoScroll";

type OuenRow = ReturnType<typeof buildOuenRows>[number];
type LineRow = Extract<OuenRow, { kind: "line" }>;
type StandaloneRow = Extract<OuenRow, { kind: "standalone" }>;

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

function computeLineMarkerMask(item: LineRow, currentTime: number): number {
  let mask = 0;
  let bit = 0;
  for (const m of item.markers) {
    if (isOuenPointActive(m.point, currentTime)) {
      mask |= 1 << (bit % 30);
    }
    bit++;
  }
  for (const f of item.coloring.fragments) {
    if (!f.attachedMarkers) continue;
    for (const m of f.attachedMarkers) {
      if (isOuenPointActive(m.point, currentTime)) {
        mask |= 1 << (bit % 30);
      }
      bit++;
    }
  }
  return mask;
}

function computeStandaloneMarkerMask(item: StandaloneRow, currentTime: number): number {
  let mask = 0;
  for (let i = 0; i < item.markers.length; i++) {
    if (isOuenPointActive(item.markers[i].point, currentTime)) {
      mask |= 1 << (i % 30);
    }
  }
  return mask;
}

function renderSingleFragment(
  f: LyricFragment,
  key: number,
  isMarkerActive: (marker: LineMarker) => boolean,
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
            const active = isMarkerActive(m);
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

function renderLyricFragments(
  fragments: LyricFragment[],
  isMarkerActive: (marker: LineMarker) => boolean,
) {
  return groupFragmentsForRender(fragments).map((run, idx) => {
    if (run.kind === "romaji-group") {
      return (
        <span key={idx} className="inline-anchored-fragment">
          <span>
            {run.fragments.map((item, k) => renderSingleFragment(item, k, isMarkerActive, true))}
          </span>
          {run.romaji && <span className="fragment-romaji">{run.romaji}</span>}
        </span>
      );
    }
    return renderSingleFragment(run.fragment, idx, isMarkerActive);
  });
}

function renderMarkerBadges(
  markers: readonly LineMarker[],
  isMarkerActive: (marker: LineMarker) => boolean,
) {
  return markers.map((m, j) => {
    const active = isMarkerActive(m);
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

interface LyricLineRowProps {
  item: LineRow;
  rowIndex: number;
  rowRefs: MutableRefObject<(HTMLDivElement | null)[]>;
  isActive: boolean;
  isLocked: boolean;
  countdown: number | null;
  activeMarkerMask: number;
  devLiveTime: number | null;
  devMode: boolean;
  seekAndFollow: (time: number) => void;
  renderDevLineToolbar?: (ctx: DevLineToolbarContext) => ReactNode;
}

const LyricLineRow = memo(function LyricLineRow({
  item,
  rowIndex,
  rowRefs,
  isActive,
  isLocked,
  countdown,
  activeMarkerMask,
  devLiveTime,
  devMode,
  seekAndFollow,
  renderDevLineToolbar,
}: LyricLineRowProps) {
  const hasOuen = item.actionTypes.length > 0 || item.markers.length > 0;
  const setRef = useCallback(
    (el: HTMLDivElement | null) => {
      rowRefs.current[rowIndex] = el;
    },
    [rowRefs, rowIndex],
  );
  const barStyle = useMemo(
    () =>
      item.actionTypes.length > 0
        ? ({ "--bar-bg": buildBarBackground(item.actionTypes) } as CSSProperties)
        : undefined,
    [item.actionTypes],
  );

  let bit = 0;
  const markerBitIndex = new Map<LineMarker, number>();
  for (const m of item.markers) {
    markerBitIndex.set(m, bit++);
  }
  for (const f of item.coloring.fragments) {
    if (!f.attachedMarkers) continue;
    for (const m of f.attachedMarkers) {
      markerBitIndex.set(m, bit++);
    }
  }
  const isMarkerActive = (m: LineMarker) => {
    const idx = markerBitIndex.get(m) ?? 0;
    return (activeMarkerMask & (1 << (idx % 30))) !== 0;
  };

  return (
    <div
      role="button"
      tabIndex={0}
      ref={setRef}
      className={`chant-line ${isActive ? "active" : "dimmed"}${countdown !== null ? " counting-down" : ""}${item.isOverlapEcho ? " overlap" : ""}${devMode && isLocked ? " locked" : ""} ${item.actionTypes.join(" ")}`}
      style={barStyle}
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
            {isActive && devLiveTime !== null && (
              <span className="chant-time-live">
                ▶ 已唱 {(devLiveTime - item.line.start).toFixed(1)}s / 剩{" "}
                {(item.line.end - devLiveTime).toFixed(1)}s
              </span>
            )}
            {countdown !== null && <span className="line-countdown-inline">⏳ {countdown}</span>}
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
        <div className="chant-markers">{renderMarkerBadges(item.markers, isMarkerActive)}</div>
      )}
      <div className="chant-text">
        {renderLyricFragments(item.coloring.fragments, isMarkerActive)}
      </div>
      {(item.line.romaji ?? item.romaji) && (
        <div className="chant-romaji">{item.line.romaji ?? item.romaji}</div>
      )}
    </div>
  );
});

interface StandaloneMarkerRowProps {
  item: StandaloneRow;
  rowIndex: number;
  rowRefs: MutableRefObject<(HTMLDivElement | null)[]>;
  isActive: boolean;
  countdown: number | null;
  activeMarkerMask: number;
  devMode: boolean;
  seekAndFollow: (time: number) => void;
}

const StandaloneMarkerRow = memo(function StandaloneMarkerRow({
  item,
  rowIndex,
  rowRefs,
  isActive,
  countdown,
  activeMarkerMask,
  devMode,
  seekAndFollow,
}: StandaloneMarkerRowProps) {
  const setRef = useCallback(
    (el: HTMLDivElement | null) => {
      rowRefs.current[rowIndex] = el;
    },
    [rowRefs, rowIndex],
  );
  const barStyle = useMemo(
    () =>
      item.actionTypes.length > 0
        ? ({ "--bar-bg": buildBarBackground(item.actionTypes) } as CSSProperties)
        : undefined,
    [item.actionTypes],
  );

  const markerBitIndex = new Map<LineMarker, number>();
  for (let i = 0; i < item.markers.length; i++) {
    markerBitIndex.set(item.markers[i], i);
  }
  const isMarkerActive = (m: LineMarker) => {
    const idx = markerBitIndex.get(m) ?? 0;
    return (activeMarkerMask & (1 << (idx % 30))) !== 0;
  };

  return (
    <div
      role="button"
      tabIndex={0}
      ref={setRef}
      className={`chant-line marker-line ${item.topClass}${isActive ? " active" : " dimmed"}${countdown !== null ? " counting-down" : ""}`}
      style={barStyle}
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
          {renderMarkerBadges(
            item.markers.filter((m) => m.type !== "chorus"),
            isMarkerActive,
          )}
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
});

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
  devMode = false,
  renderDevLineToolbar,
}: LyricsAreaProps) {
  const rows = useMemo(() => buildOuenRows(lyrics, ouenPoints), [lyrics, ouenPoints]);
  const { rowRefs, showJumpToActive, jumpToActive, seekAndFollow } = useLyricsAutoScroll({
    rows,
    currentIndex,
    currentTime,
    isPlaying,
    followSignal,
    onSeek,
  });

  const quantizedDevTime = devMode ? Math.round(currentTime * 10) / 10 : null;

  return (
    <div className={`read-mode${devMode ? " is-dev" : ""}`}>
      {rows.map((item, i) => {
        if (item.kind === "line") {
          const isActive = activeIndices
            ? activeIndices.has(item.lineIndex)
            : item.lineIndex === currentIndex;
          const isLocked = lockedLines?.has(item.lineIndex) ?? false;
          const countdown = getCountdownSeconds(item, currentTime);
          const activeMarkerMask = computeLineMarkerMask(item, currentTime);

          return (
            <LyricLineRow
              key={i}
              item={item}
              rowIndex={i}
              rowRefs={rowRefs}
              isActive={isActive}
              isLocked={isLocked}
              countdown={countdown}
              activeMarkerMask={activeMarkerMask}
              devLiveTime={isActive ? quantizedDevTime : null}
              devMode={devMode}
              seekAndFollow={seekAndFollow}
              renderDevLineToolbar={renderDevLineToolbar}
            />
          );
        }

        const isActive = isOuenPointActive(item.point, currentTime);
        const countdown = getCountdownSeconds(item, currentTime);
        const activeMarkerMask = computeStandaloneMarkerMask(item, currentTime);

        return (
          <StandaloneMarkerRow
            key={i}
            item={item}
            rowIndex={i}
            rowRefs={rowRefs}
            isActive={isActive}
            countdown={countdown}
            activeMarkerMask={activeMarkerMask}
            devMode={devMode}
            seekAndFollow={seekAndFollow}
          />
        );
      })}
      {showJumpToActive && (
        <button
          type="button"
          className="jump-to-active-btn"
          onClick={jumpToActive}
        >
          回到目前歌詞
        </button>
      )}
    </div>
  );
});
