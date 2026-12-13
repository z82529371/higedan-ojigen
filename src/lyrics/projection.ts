import type { ChorusAction, LyricLine, OuenAction, OuenActionType, ResolvedOuenPoint } from "../types";

export const ECHO_WRAP_REGEX = /^[(\uFF08].*[)\uFF09]$/;

export function isWrappedEcho(text: string): boolean {
  return ECHO_WRAP_REGEX.test(text);
}

export const ACTION_COLOR: Record<OuenActionType, string> = {
  chorus: "#0057d9",
  gesture: "#f59e0b",
  clap: "#047857",
};

export const ACTION_LABEL: Record<OuenActionType, string> = {
  chorus: "合唱",
  gesture: "手勢",
  clap: "拍手",
};

export const ACTION_PRIORITY: Record<OuenActionType, number> = {
  chorus: 3,
  gesture: 2,
  clap: 1,
};

export function actionLabel(action: OuenAction): string | null {
  switch (action.type) {
    case "gesture":
      return action.gesture;
    case "clap":
      return action.pattern;
    case "chorus":
      return action.text ?? null;
  }
}

export interface LineMarker {
  type: OuenActionType;
  label: string;
  color: string;
  romaji?: string;
  point: ResolvedOuenPoint;
}

export interface LyricFragment {
  text: string;
  color: string | null;
  attachedMarkers?: LineMarker[];
  romaji?: string;
  romajiGroup?: number;
}

export type FragmentRenderRun =
  | { kind: "single"; fragment: LyricFragment }
  | { kind: "romaji-group"; fragments: LyricFragment[]; romaji?: string };

/**
 * Groups consecutive fragments sharing a `romajiGroup` id so renderers
 * don't need to inspect `romajiGroup` or perform lookahead loops.
 */
export function groupFragmentsForRender(fragments: readonly LyricFragment[]): FragmentRenderRun[] {
  const runs: FragmentRenderRun[] = [];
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
      const romaji = group.find((item) => item.romaji)?.romaji;
      runs.push({ kind: "romaji-group", fragments: group, romaji });
      i = j;
      continue;
    }
    runs.push({ kind: "single", fragment: f });
    i++;
  }
  return runs;
}

export type LyricColoring =
  | { type: "whole-line"; fragments: LyricFragment[] }
  | { type: "partial"; fragments: LyricFragment[] }
  | { type: "none"; fragments: LyricFragment[] };

export interface ProjectedLineRow {
  kind: "line";
  line: LyricLine;
  lineIndex: number;
  markers: LineMarker[];
  coloring: LyricColoring;
  romaji?: string;
  actionTypes: OuenActionType[];
  isOverlapEcho: boolean;
  countdownPoints: ResolvedOuenPoint[];
}

export interface ProjectedStandaloneRow {
  kind: "standalone";
  time: number;
  point: ResolvedOuenPoint;
  markers: LineMarker[];
  actionTypes: OuenActionType[];
  topClass: OuenActionType | "";
  hasCountdown?: boolean;
}

export type ProjectedRow = ProjectedLineRow | ProjectedStandaloneRow;

function isLineCovered(line: LyricLine, point: ResolvedOuenPoint): boolean {
  return line.start < point.end && line.end > point.start;
}

function highestPriority(types: readonly OuenActionType[]): OuenActionType {
  return types.reduce((best, t) => (ACTION_PRIORITY[t] > ACTION_PRIORITY[best] ? t : best));
}

function sortTypesByPriority(types: Iterable<OuenActionType>): OuenActionType[] {
  return Array.from(new Set(types)).sort((a, b) => ACTION_PRIORITY[b] - ACTION_PRIORITY[a]);
}

function toLineMarker(action: OuenAction, point: ResolvedOuenPoint): LineMarker | null {
  const label = actionLabel(action);
  if (label === null) return null;
  return {
    type: action.type,
    label,
    color: ACTION_COLOR[action.type],
    romaji: action.type === "chorus" ? action.romaji : undefined,
    point,
  };
}

function splitFragmentsOnText(
  fragments: LyricFragment[],
  matchText: string,
  shouldSkip: (f: LyricFragment) => boolean,
  onMatch: (f: LyricFragment) => LyricFragment,
  allocGroupId?: () => number,
): LyricFragment[] {
  return fragments.flatMap((f) => {
    if (shouldSkip(f) || !f.text.includes(matchText)) return [f];
    const parts: LyricFragment[] = [];
    const hasRomajiGroup = f.romaji !== undefined || f.romajiGroup !== undefined;
    const romajiGroup = hasRomajiGroup ? (f.romajiGroup ?? allocGroupId?.()) : undefined;
    const { romaji: _droppedRomaji, ...baseWithoutRomaji } = f;
    const makePart = (text: string): LyricFragment => {
      const base = parts.length === 0 ? { ...f, text } : { ...baseWithoutRomaji, text };
      return romajiGroup !== undefined ? { ...base, romajiGroup } : base;
    };
    let cursor = 0;
    let idx = f.text.indexOf(matchText, cursor);
    while (idx !== -1) {
      if (idx > cursor) {
        parts.push(makePart(f.text.slice(cursor, idx)));
      }
      parts.push(onMatch(makePart(matchText)));
      cursor = idx + matchText.length;
      idx = f.text.indexOf(matchText, cursor);
    }
    if (cursor < f.text.length) {
      parts.push(makePart(f.text.slice(cursor)));
    }
    return parts;
  });
}

function attachGestureMarkers(
  fragments: LyricFragment[],
  gestureMarkersMap: Map<string, LineMarker[]>,
): LyricFragment[] {
  if (gestureMarkersMap.size === 0) return fragments;
  const texts = [...gestureMarkersMap.keys()].sort((a, b) => b.length - a.length);
  let groupSeq = 0;
  const allocGroupId = () => ++groupSeq;
  let next = fragments;
  for (const txt of texts) {
    const markers = gestureMarkersMap.get(txt)!;
    next = splitFragmentsOnText(
      next,
      txt,
      (f) => Boolean(f.attachedMarkers),
      (f) => ({ ...f, attachedMarkers: markers }),
      allocGroupId,
    );
  }
  return next;
}

function buildLineColoring(line: LyricLine, coveringPoints: readonly ResolvedOuenPoint[]): LyricColoring {
  const coveringActions = coveringPoints.flatMap((p) => p.actions);

  const gestureMarkersMap = new Map<string, LineMarker[]>();
  for (const point of coveringPoints) {
    for (const action of point.actions) {
      if (action.type === "gesture" && action.text && line.text.includes(action.text)) {
        const marker = toLineMarker(action, point);
        if (marker) {
          const existing = gestureMarkersMap.get(action.text) ?? [];
          existing.push(marker);
          gestureMarkersMap.set(action.text, existing);
        }
      }
    }
  }

  const wholeLineTypes = [...new Set(coveringActions.filter((a) => a.text === undefined).map((a) => a.type))];
  const wholeLineWinner = wholeLineTypes.length > 0 ? highestPriority(wholeLineTypes) : null;

  const matchedActions = coveringActions.filter(
    (a): a is OuenAction & { text: string } => a.text !== undefined && line.text.includes(a.text),
  );
  const higherMatchedActions = wholeLineWinner
    ? matchedActions.filter((a) => ACTION_PRIORITY[a.type] > ACTION_PRIORITY[wholeLineWinner])
    : matchedActions;

  if (wholeLineWinner && higherMatchedActions.length === 0) {
    const base: LyricFragment[] = [{ text: line.text, color: ACTION_COLOR[wholeLineWinner] }];
    return {
      type: "whole-line",
      fragments: attachGestureMarkers(base, gestureMarkersMap),
    };
  }

  if (higherMatchedActions.length > 0) {
    const baseColor = wholeLineWinner ? ACTION_COLOR[wholeLineWinner] : null;
    const winner = highestPriority([...new Set(higherMatchedActions.map((a) => a.type))]);
    const texts = [...new Set(higherMatchedActions.filter((a) => a.type === winner).map((a) => a.text))].sort(
      (a, b) => b.length - a.length,
    );

    let colored: LyricFragment[] = [{ text: line.text, color: baseColor }];
    for (const txt of texts) {
      colored = splitFragmentsOnText(
        colored,
        txt,
        (f) => f.color !== baseColor,
        (f) => ({ ...f, color: ACTION_COLOR[winner] }),
      );
    }

    const romajiByText = new Map<string, string>();
    for (const a of coveringActions) {
      if (a.type === "chorus" && a.text !== undefined && a.romaji !== undefined && line.text.includes(a.text)) {
        romajiByText.set(a.text, a.romaji);
      }
    }

    const withRomaji = colored.map((f) => {
      if (f.color !== null && romajiByText.has(f.text)) {
        return { ...f, romaji: romajiByText.get(f.text) };
      }
      return f;
    });

    return { type: "partial", fragments: attachGestureMarkers(withRomaji, gestureMarkersMap) };
  }

  if (gestureMarkersMap.size > 0) {
    const base: LyricFragment[] = [{ text: line.text, color: null }];
    return {
      type: "none",
      fragments: attachGestureMarkers(base, gestureMarkersMap),
    };
  }

  return { type: "none", fragments: [{ text: line.text, color: null }] };
}

export function buildOuenRows(
  lyrics: readonly LyricLine[],
  ouenPoints: readonly ResolvedOuenPoint[],
): ProjectedRow[] {
  const sortedPoints = [...ouenPoints].sort((a, b) => a.start - b.start);
  const byLineMarkers = new Map<number, LineMarker[]>();
  const coveringByLine = lyrics.map(() => [] as ResolvedOuenPoint[]);
  const firstCoveredLinePoints = lyrics.map(() => [] as ResolvedOuenPoint[]);
  const standaloneRows: ProjectedStandaloneRow[] = [];

  for (let pIdx = 0; pIdx < sortedPoints.length; pIdx++) {
    const point = sortedPoints[pIdx];
    const prevPoint = pIdx > 0 ? sortedPoints[pIdx - 1] : undefined;
    const isBackToBack = prevPoint !== undefined && point.start - prevPoint.end < 0.05;
    const prevTypes = prevPoint ? new Set(prevPoint.actions.map((a) => a.type)) : null;
    const sharesActionType = prevTypes ? point.actions.some((a) => prevTypes.has(a.type)) : false;
    const hasCountdown = !isBackToBack || !sharesActionType;
    const exactOverlapMatches: number[] = [];
    for (let i = 0; i < lyrics.length; i++) {
      if (
        lyrics[i].overlap &&
        Math.abs(lyrics[i].start - point.start) < 0.05 &&
        Math.abs(lyrics[i].end - point.end) < 0.05
      ) {
        exactOverlapMatches.push(i);
      }
    }

    const matchedLineIndices: number[] = [];
    if (exactOverlapMatches.length > 0) {
      for (const i of exactOverlapMatches) {
        matchedLineIndices.push(i);
        coveringByLine[i].push(point);
      }
    } else {
      for (let i = 0; i < lyrics.length; i++) {
        if (!lyrics[i].overlap && isLineCovered(lyrics[i], point)) {
          matchedLineIndices.push(i);
          coveringByLine[i].push(point);
        }
      }
    }

    if (matchedLineIndices.length > 0) {
      if (hasCountdown) {
        firstCoveredLinePoints[matchedLineIndices[0]].push(point);
      }

      const matchedLines = matchedLineIndices.map((idx) => lyrics[idx]);
      const unanchoredMarkers = point.actions
        .filter((action) => !action.text || !matchedLines.some((line) => line.text.includes(action.text!)))
        .map((action) => toLineMarker(action, point))
        .filter((m): m is LineMarker => m !== null);

      if (unanchoredMarkers.length > 0) {
        const firstCoveredStart = lyrics[matchedLineIndices[0]].start;
        if (point.start < firstCoveredStart) {
          const types = sortTypesByPriority(unanchoredMarkers.map((m) => m.type));
          standaloneRows.push({
            kind: "standalone",
            time: point.start,
            point,
            markers: unanchoredMarkers,
            actionTypes: types,
            topClass: types[0] ?? "",
            hasCountdown,
          });
        }
        for (const idx of matchedLineIndices) {
          const existing = byLineMarkers.get(idx) ?? [];
          existing.push(...unanchoredMarkers);
          byLineMarkers.set(idx, existing);
        }
      }
    } else {
      const allMarkers = point.actions
        .map((action) => toLineMarker(action, point))
        .filter((m): m is LineMarker => m !== null);

      if (allMarkers.length > 0) {
        const types = sortTypesByPriority(allMarkers.map((m) => m.type));
        standaloneRows.push({
          kind: "standalone",
          time: point.start,
          point,
          markers: allMarkers,
          actionTypes: types,
          topClass: types[0] ?? "",
          hasCountdown,
        });
      }
    }
  }

  const rows: ProjectedRow[] = lyrics.map((line, i) => {
    const covering = coveringByLine[i];
    const actionTypes = sortTypesByPriority(covering.flatMap((p) => p.actions.map((a) => a.type)));
    const wholeLineRomaji = covering
      .flatMap((p) => p.actions)
      .find((a): a is ChorusAction => a.type === "chorus" && a.text === undefined && a.romaji !== undefined)
      ?.romaji;
    return {
      kind: "line",
      line,
      lineIndex: i,
      markers: byLineMarkers.get(i) ?? [],
      coloring: buildLineColoring(line, covering),
      ...(wholeLineRomaji ? { romaji: wholeLineRomaji } : {}),
      actionTypes,
      isOverlapEcho: Boolean(line.overlap && isWrappedEcho(line.text.trim())),
      countdownPoints: firstCoveredLinePoints[i],
    };
  });

  rows.push(...standaloneRows);

  rows.sort((a, b) => {
    const ta = a.kind === "line" ? a.line.start : a.time;
    const tb = b.kind === "line" ? b.line.start : b.time;
    if (ta !== tb) return ta - tb;
    if (a.kind === b.kind) return 0;
    return a.kind === "line" ? -1 : 1;
  });

  return rows;
}

export function isOuenPointActive(
  point: Pick<ResolvedOuenPoint, "start" | "end">,
  currentTime: number,
): boolean {
  return point.start <= currentTime && currentTime < point.end;
}

export function getLineSeekTarget(line: Pick<LyricLine, "start" | "end">): number {
  return Math.min(line.start + 0.02, (line.start + line.end) / 2);
}

export function buildBarBackground(actionTypes: readonly OuenActionType[]): string | undefined {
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

export function getCountdownSeconds(row: ProjectedRow, currentTime: number): number | null {
  if (row.kind === "standalone") {
    if (row.hasCountdown === false) return null;
    const diff = row.point.start - currentTime;
    return diff > 0 && diff <= 3.0 ? Math.ceil(diff) : null;
  }
  const upcoming = row.countdownPoints.find((p) => {
    const diff = p.start - currentTime;
    return diff > 0 && diff <= 3.0;
  });
  return upcoming ? Math.ceil(upcoming.start - currentTime) : null;
}
