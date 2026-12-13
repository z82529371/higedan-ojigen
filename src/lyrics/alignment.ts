import type { LyricLine } from "../types";

export interface AlignmentState {
  lyrics: LyricLine[];
  lockedLines: number[];
}

export interface InsertLineNeighbor {
  text: string;
  start: number;
  end: number;
  canAllocate: boolean;
}

export interface InsertLineContext {
  anchorIndex: number;
  anchorText: string;
  anchorRange: { start: number; end: number };
  beforeRange: { start: number; end: number };
  afterRange: { start: number; end: number };
  hasBeforeGap: boolean;
  hasAfterGap: boolean;
  prevNeighbor?: InsertLineNeighbor;
  nextNeighbor?: InsertLineNeighbor;
  defaultPosition: "before" | "after";
  defaultOverlap?: boolean;
}

export const MIN_LINE_DURATION = 0.1;

function sortUnique(indices: Iterable<number>): number[] {
  return Array.from(new Set(indices)).sort((a, b) => a - b);
}

export function toggleLock(state: AlignmentState, lineIndex: number): AlignmentState {
  const next = new Set(state.lockedLines);
  if (next.has(lineIndex)) {
    next.delete(lineIndex);
  } else {
    next.add(lineIndex);
  }
  return {
    lyrics: state.lyrics,
    lockedLines: sortUnique(next),
  };
}

export function updateLyricText(
  state: AlignmentState,
  lineIndex: number,
  newText: string,
): AlignmentState {
  const trimmed = newText.trim();
  if (!trimmed || !state.lyrics[lineIndex]) return state;
  if (state.lyrics[lineIndex].text === trimmed) return state;
  const lyrics = state.lyrics.map((l, idx) => (idx === lineIndex ? { ...l, text: trimmed } : l));
  return { ...state, lyrics };
}

export function toggleOverlap(state: AlignmentState, lineIndex: number): AlignmentState {
  const target = state.lyrics[lineIndex];
  if (!target) return state;
  const lyrics = state.lyrics.map((line, i) => {
    if (i !== lineIndex) return line;
    if (!line.overlap) {
      return { ...line, overlap: true };
    }
    const { overlap: _removed, ...rest } = line;
    const nextMain = state.lyrics.slice(i + 1).find((l) => !l.overlap);
    if (nextMain && rest.end > nextMain.start) {
      return { ...rest, end: Number(Math.max(rest.start + MIN_LINE_DURATION, nextMain.start).toFixed(2)) };
    }
    return rest;
  });
  return { ...state, lyrics };
}

export function suggestSplitText(raw: string): string {
  const text = raw.trim();
  const spaces: number[] = [];
  for (let i = 0; i < text.length; i++) {
    if (text[i] === " " || text[i] === "\u3000") {
      spaces.push(i);
    }
  }
  if (spaces.length === 0) return text;
  const mid = text.length / 2;
  let best = spaces[0];
  let bestDist = Math.abs(best - mid);
  for (const idx of spaces) {
    const dist = Math.abs(idx - mid);
    if (dist < bestDist) {
      best = idx;
      bestDist = dist;
    }
  }
  return `${text.slice(0, best).trimEnd()}\n${text.slice(best + 1).trimStart()}`;
}

export function computeProportionalCut(start: number, end: number, left: string, right: string): number {
  const l = left.trim().length;
  const r = right.trim().length;
  if (l <= 0 || r <= 0) {
    return Number(((start + end) / 2).toFixed(2));
  }
  const cut = start + ((end - start) * l) / (l + r);
  const clamped = Math.min(end - MIN_LINE_DURATION, Math.max(start + MIN_LINE_DURATION, cut));
  return Number(clamped.toFixed(2));
}

export function buildInsertLineContext(
  state: AlignmentState,
  anchorIndex: number,
  defaultPosition: "before" | "after" = "after",
): InsertLineContext | null {
  const anchor = state.lyrics[anchorIndex];
  if (!anchor) return null;
  const lockedSet = new Set(state.lockedLines);
  const prev = state.lyrics[anchorIndex - 1];
  const nextLine = state.lyrics[anchorIndex + 1];

  const beforeStart = prev ? prev.end : anchor.start > 0.6 ? 0.5 : 0;
  const beforeEnd =
    anchor.start - beforeStart >= MIN_LINE_DURATION
      ? anchor.start
      : Number((beforeStart + 3).toFixed(2));

  const afterStart = anchor.end;
  const afterEnd =
    nextLine && nextLine.start - afterStart >= MIN_LINE_DURATION
      ? nextLine.start
      : Number((afterStart + 3).toFixed(2));

  let prevMainIdx = -1;
  for (let i = anchorIndex - 1; i >= 0; i--) {
    if (!state.lyrics[i].overlap) {
      prevMainIdx = i;
      break;
    }
  }
  let nextMainIdx = -1;
  for (let i = anchorIndex + 1; i < state.lyrics.length; i++) {
    if (!state.lyrics[i].overlap) {
      nextMainIdx = i;
      break;
    }
  }
  const prevMain = prevMainIdx >= 0 ? state.lyrics[prevMainIdx] : undefined;
  const nextMain = nextMainIdx >= 0 ? state.lyrics[nextMainIdx] : undefined;

  const hasBeforeGap = prevMain ? anchor.start - prevMain.end >= MIN_LINE_DURATION : anchor.start >= MIN_LINE_DURATION;
  const hasAfterGap = nextMain ? nextMain.start - anchor.end >= MIN_LINE_DURATION : true;

  return {
    anchorIndex,
    anchorText: anchor.text,
    anchorRange: { start: anchor.start, end: anchor.end },
    beforeRange: { start: Number(beforeStart.toFixed(2)), end: Number(beforeEnd.toFixed(2)) },
    afterRange: { start: Number(afterStart.toFixed(2)), end: Number(afterEnd.toFixed(2)) },
    hasBeforeGap,
    hasAfterGap,
    prevNeighbor: prevMain
      ? {
          text: prevMain.text,
          start: prevMain.start,
          end: prevMain.end,
          canAllocate: !lockedSet.has(prevMainIdx) && anchor.start - prevMain.start >= MIN_LINE_DURATION * 2,
        }
      : undefined,
    nextNeighbor: nextMain
      ? {
          text: nextMain.text,
          start: nextMain.start,
          end: nextMain.end,
          canAllocate: !lockedSet.has(nextMainIdx) && nextMain.end - anchor.end >= MIN_LINE_DURATION * 2,
        }
      : undefined,
    defaultPosition,
  };
}

export function computeInsertRange(
  context: Pick<
    InsertLineContext,
    "anchorRange" | "beforeRange" | "afterRange" | "hasBeforeGap" | "hasAfterGap" | "prevNeighbor" | "nextNeighbor"
  >,
  pos: "before" | "after",
  text: string,
  isOverlap: boolean,
): { start: number; end: number } {
  if (!isOverlap) {
    if (pos === "after" && !context.hasAfterGap && context.nextNeighbor?.canAllocate) {
      const cut = computeProportionalCut(
        context.anchorRange.end,
        context.nextNeighbor.end,
        text,
        context.nextNeighbor.text,
      );
      return { start: context.anchorRange.end, end: cut };
    }
    if (pos === "before" && !context.hasBeforeGap && context.prevNeighbor?.canAllocate) {
      const cut = computeProportionalCut(
        context.prevNeighbor.start,
        context.anchorRange.start,
        context.prevNeighbor.text,
        text,
      );
      return { start: cut, end: context.anchorRange.start };
    }
  }
  return pos === "before" ? context.beforeRange : context.afterRange;
}

export function getSplitDraftState(
  line: Pick<LyricLine, "start" | "end">,
  splitText: string,
  parsedCut: number,
  currentTime: number,
) {
  const parts = splitText
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  const isCutPreviewable =
    Number.isFinite(parsedCut) &&
    parsedCut >= line.start + MIN_LINE_DURATION &&
    parsedCut <= line.end - MIN_LINE_DURATION;
  const canUseCurrentTime =
    currentTime >= line.start + MIN_LINE_DURATION && currentTime <= line.end - MIN_LINE_DURATION;
  return { parts, isCutPreviewable, canUseCurrentTime };
}

export function getInsertAllocationPlan(
  context: Pick<
    InsertLineContext,
    "anchorIndex" | "hasBeforeGap" | "hasAfterGap" | "prevNeighbor" | "nextNeighbor"
  >,
  pos: "before" | "after",
  isOverlap: boolean,
) {
  const targetInsertIndex = pos === "before" ? context.anchorIndex : context.anchorIndex + 1;
  const isAllocatingFromNeighbor =
    !isOverlap &&
    (pos === "after"
      ? !context.hasAfterGap && Boolean(context.nextNeighbor?.canAllocate)
      : !context.hasBeforeGap && Boolean(context.prevNeighbor?.canAllocate));
  return { targetInsertIndex, isAllocatingFromNeighbor };
}

export interface AdjustEndOptions {
  preserveFollowingDurations?: boolean;
}

export function adjustLineEnd(
  state: AlignmentState,
  lineIndex: number,
  delta: number,
  duration: number,
  options?: AdjustEndOptions,
): AlignmentState {
  const locked = new Set(state.lockedLines);
  if (locked.has(lineIndex) || !state.lyrics[lineIndex]) {
    return state;
  }

  const next = state.lyrics.map((l) => ({ ...l }));

  if (next[lineIndex].overlap) {
    const maxEnd = duration > 0 ? duration : 9999;
    next[lineIndex].end = Number(
      Math.min(maxEnd, Math.max(next[lineIndex].start + MIN_LINE_DURATION, next[lineIndex].end + delta)).toFixed(2),
    );
    return {
      lyrics: next,
      lockedLines: state.lockedLines,
    };
  }

  // 1. 找出從 lineIndex + 1 開始直到遇到下一個鎖定行（或歌尾）的所有未鎖定主線句子（跳過 overlap 行）
  const unlockedSegment: number[] = [];
  let nextMainAfterSegment: number | null = null;
  for (let i = lineIndex + 1; i < next.length; i++) {
    if (next[i].overlap) continue;
    if (locked.has(i)) {
      nextMainAfterSegment = i;
      break;
    }
    unlockedSegment.push(i);
  }

  // 2. 確定該段未鎖定區域的總結束邊界
  let boundaryEnd = 0;
  if (unlockedSegment.length > 0) {
    const lastIndex = unlockedSegment[unlockedSegment.length - 1];
    if (nextMainAfterSegment !== null) {
      boundaryEnd = next[nextMainAfterSegment].start;
    } else {
      boundaryEnd = duration > 0 ? duration : Math.max(next[lastIndex].end, next[lineIndex].start + 10);
    }
  } else if (nextMainAfterSegment !== null) {
    boundaryEnd = next[nextMainAfterSegment].start;
  }

  // 3. 計算並限制本句 end
  const preserveFollowingDurations = options?.preserveFollowingDurations === true;
  let maxAllowedEnd: number;
  if (preserveFollowingDurations && unlockedSegment.length > 0) {
    const lastIndex = unlockedSegment[unlockedSegment.length - 1];
    const maxDelta =
      nextMainAfterSegment !== null
        ? Math.max(0, boundaryEnd - next[lastIndex].end)
        : duration > 0
          ? Math.max(0, duration - next[lastIndex].end)
          : 9999;
    maxAllowedEnd = next[lineIndex].end + maxDelta;
  } else {
    maxAllowedEnd =
      unlockedSegment.length > 0
        ? boundaryEnd - unlockedSegment.length * MIN_LINE_DURATION
        : nextMainAfterSegment !== null
          ? boundaryEnd
          : duration > 0
            ? duration
            : 9999;
  }

  const oldEnd = next[lineIndex].end;
  const newEnd = Number(
    Math.min(maxAllowedEnd, Math.max(next[lineIndex].start + MIN_LINE_DURATION, oldEnd + delta)).toFixed(2),
  );
  next[lineIndex].end = newEnd;

  // 4. 更新後續未鎖定句子：固定句長推移或依字數比例平分剩餘時間
  if (unlockedSegment.length > 0) {
    if (preserveFollowingDurations) {
      const actualDelta = newEnd - oldEnd;
      for (const idx of unlockedSegment) {
        next[idx].start = Number((next[idx].start + actualDelta).toFixed(2));
        next[idx].end = Number((next[idx].end + actualDelta).toFixed(2));
      }
    } else {
      const remainingTime = boundaryEnd - newEnd;
      const extraTime = Math.max(0, remainingTime - unlockedSegment.length * MIN_LINE_DURATION);
      const weights = unlockedSegment.map((idx) => Math.max(1, next[idx].text.trim().length));
      const totalWeight = weights.reduce((sum, w) => sum + w, 0);

      let cursor = newEnd;
      unlockedSegment.forEach((idx, i) => {
        const isLast = i === unlockedSegment.length - 1;
        const lineDuration = MIN_LINE_DURATION + extraTime * (weights[i] / totalWeight);
        next[idx].start = Number(cursor.toFixed(2));
        if (isLast) {
          next[idx].end = Number(boundaryEnd.toFixed(2));
        } else {
          cursor += lineDuration;
          next[idx].end = Number(cursor.toFixed(2));
        }
      });
    }
  }

  return {
    lyrics: next,
    lockedLines: state.lockedLines,
  };
}

export function setLineEnd(
  state: AlignmentState,
  lineIndex: number,
  targetEnd: number,
  duration: number,
  options?: AdjustEndOptions,
): AlignmentState {
  const line = state.lyrics[lineIndex];
  if (!line) return state;
  return adjustLineEnd(state, lineIndex, targetEnd - line.end, duration, options);
}

export function setLineStart(state: AlignmentState, lineIndex: number, targetStart: number): AlignmentState {
  const locked = new Set(state.lockedLines);
  if (locked.has(lineIndex) || !state.lyrics[lineIndex]) {
    return state;
  }

  const next = state.lyrics.map((l) => ({ ...l }));

  if (next[lineIndex].overlap) {
    const minStart = lineIndex > 0 ? next[lineIndex - 1].start : 0;
    const validStart = Math.max(minStart, targetStart);
    const dur = Math.max(MIN_LINE_DURATION, next[lineIndex].end - next[lineIndex].start);
    next[lineIndex].start = Number(validStart.toFixed(2));
    next[lineIndex].end = Number(Math.max(validStart + MIN_LINE_DURATION, validStart + dur).toFixed(2));
    return {
      lyrics: next,
      lockedLines: state.lockedLines,
    };
  }

  // 限制開頭時間不能比上一句主線歌詞還前面
  let minStart = 0;
  for (let i = lineIndex - 1; i >= 0; i--) {
    if (!next[i].overlap) {
      minStart = next[i].end;
      break;
    }
  }

  // 找到從 lineIndex 開始直到遇到鎖定行或歌尾的所有未鎖定主線行
  const unlockedSegment: number[] = [];
  let nextMainAfterSegment: number | null = null;
  for (let i = lineIndex; i < next.length; i++) {
    if (next[i].overlap) continue;
    if (locked.has(i)) {
      nextMainAfterSegment = i;
      break;
    }
    unlockedSegment.push(i);
  }

  if (unlockedSegment.length === 0) {
    return state;
  }

  const boundaryEnd = nextMainAfterSegment !== null ? next[nextMainAfterSegment].start : null;
  const maxStart =
    boundaryEnd !== null
      ? Number((boundaryEnd - unlockedSegment.length * MIN_LINE_DURATION).toFixed(2))
      : Number.POSITIVE_INFINITY;
  const validStart = Math.min(maxStart, Math.max(minStart, targetStart));
  const delta = validStart - next[lineIndex].start;

  const lastIdx = unlockedSegment[unlockedSegment.length - 1];
  const shiftedLastEnd = next[lastIdx].end + delta;

  if (boundaryEnd !== null && shiftedLastEnd > boundaryEnd) {
    // 若往後推會撞到下一個鎖定行，則在 [validStart, boundaryEnd] 內依原本長度比例壓縮分配
    const available = Math.max(unlockedSegment.length * MIN_LINE_DURATION, boundaryEnd - validStart);
    const extraTime = Math.max(0, available - unlockedSegment.length * MIN_LINE_DURATION);
    const weights = unlockedSegment.map((idx) => Math.max(MIN_LINE_DURATION, next[idx].end - next[idx].start));
    const totalWeight = weights.reduce((sum, w) => sum + w, 0);

    let cursor = validStart;
    unlockedSegment.forEach((idx, i) => {
      const isLast = i === unlockedSegment.length - 1;
      const dur = MIN_LINE_DURATION + extraTime * (weights[i] / totalWeight);
      next[idx].start = Number(cursor.toFixed(2));
      if (isLast) {
        next[idx].end = Number(boundaryEnd.toFixed(2));
      } else {
        cursor += dur;
        next[idx].end = Number(cursor.toFixed(2));
      }
    });
  } else {
    // 未撞到鎖定行：保留各句原本長度，平移後續所有未鎖定行
    for (const idx of unlockedSegment) {
      const l = next[idx];
      const newStart = Number(Math.max(minStart, l.start + delta).toFixed(2));
      const newEnd = Number(Math.max(newStart + MIN_LINE_DURATION, l.end + delta).toFixed(2));
      l.start = newStart;
      l.end = newEnd;
    }
  }

  return {
    lyrics: next,
    lockedLines: state.lockedLines,
  };
}

export type AlignmentMutationResult =
  | { ok: true; state: AlignmentState }
  | { ok: false; error: string };

export function splitLineCustom(
  state: AlignmentState,
  lineIndex: number,
  leftText: string,
  rightText: string,
  cutTime: number,
): AlignmentMutationResult {
  const locked = new Set(state.lockedLines);
  const line = state.lyrics[lineIndex];
  if (!line || locked.has(lineIndex)) {
    return { ok: false, error: "該行不存在或已鎖定，無法切分" };
  }

  const left = leftText.trim();
  const right = rightText.trim();
  if (!left || !right) {
    return { ok: false, error: "請確認切分後的兩行文字皆非空白" };
  }

  const roundedCut = Number(cutTime.toFixed(2));
  if (
    !Number.isFinite(roundedCut) ||
    roundedCut < line.start + MIN_LINE_DURATION ||
    roundedCut > line.end - MIN_LINE_DURATION
  ) {
    return {
      ok: false,
      error: `切分時間須介於 ${(line.start + MIN_LINE_DURATION).toFixed(2)}s ~ ${(line.end - MIN_LINE_DURATION).toFixed(2)}s`,
    };
  }

  const leftLine: LyricLine = {
    start: line.start,
    end: roundedCut,
    text: left,
    ...(line.overlap ? { overlap: true } : {}),
  };
  const rightLine: LyricLine = {
    start: roundedCut,
    end: line.end,
    text: right,
    ...(line.overlap ? { overlap: true } : {}),
  };

  const nextLyrics = [...state.lyrics];
  nextLyrics.splice(lineIndex, 1, leftLine, rightLine);

  const nextLocked: number[] = [];
  for (const v of state.lockedLines) {
    if (v < lineIndex) nextLocked.push(v);
    else if (v > lineIndex) nextLocked.push(v + 1);
  }

  return {
    ok: true,
    state: {
      lyrics: nextLyrics,
      lockedLines: sortUnique(nextLocked),
    },
  };
}

export function insertLyricLine(
  state: AlignmentState,
  insertIndex: number,
  newLine: LyricLine,
  options?: { shrinkAdjacent?: boolean },
): AlignmentMutationResult {
  const text = newLine.text.trim();
  if (!text || insertIndex < 0 || insertIndex > state.lyrics.length) {
    return { ok: false, error: "請輸入歌詞內容" };
  }
  const start = Number(newLine.start.toFixed(2));
  const end = Number(newLine.end.toFixed(2));
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end - start < MIN_LINE_DURATION) {
    return { ok: false, error: "請輸入有效的開始與結束秒數（結束需大於開始至少 0.1 秒）" };
  }

  const line: LyricLine = {
    start,
    end,
    text,
    ...(newLine.overlap ? { overlap: true } : {}),
  };

  const locked = new Set(state.lockedLines);
  const nextLyrics = [...state.lyrics];

  if (!line.overlap && options?.shrinkAdjacent) {
    for (let i = insertIndex - 1; i >= 0; i--) {
      if (!nextLyrics[i].overlap) {
        if (start < nextLyrics[i].end) {
          if (locked.has(i) || start - nextLyrics[i].start < MIN_LINE_DURATION) {
            return { ok: false, error: "上一句已鎖定或剩餘時間不足 0.1 秒，無法自動退讓" };
          }
          nextLyrics[i] = { ...nextLyrics[i], end: start };
        }
        break;
      }
    }
    for (let i = insertIndex; i < nextLyrics.length; i++) {
      if (!nextLyrics[i].overlap) {
        if (end > nextLyrics[i].start) {
          if (locked.has(i) || nextLyrics[i].end - end < MIN_LINE_DURATION) {
            return { ok: false, error: "下一句已鎖定或剩餘時間不足 0.1 秒，無法自動退讓" };
          }
          nextLyrics[i] = { ...nextLyrics[i], start: end };
        }
        break;
      }
    }
  }

  if (!line.overlap) {
    for (let i = insertIndex - 1; i >= 0; i--) {
      if (!nextLyrics[i].overlap) {
        if (start < nextLyrics[i].end) {
          return { ok: false, error: "新歌詞行與上一句主線歌詞重疊，請調整時間或勾選重疊副唱" };
        }
        break;
      }
    }
    for (let i = insertIndex; i < nextLyrics.length; i++) {
      if (!nextLyrics[i].overlap) {
        if (end > nextLyrics[i].start) {
          return { ok: false, error: "新歌詞行與下一句主線歌詞重疊，請調整時間或勾選重疊副唱" };
        }
        break;
      }
    }
  }

  nextLyrics.splice(insertIndex, 0, line);

  const nextLocked = state.lockedLines.map((v) => (v >= insertIndex ? v + 1 : v));

  return {
    ok: true,
    state: {
      lyrics: nextLyrics,
      lockedLines: sortUnique(nextLocked),
    },
  };
}

export function removeLyricLine(state: AlignmentState, lineIndex: number): AlignmentState | null {
  const locked = new Set(state.lockedLines);
  if (state.lyrics.length <= 1 || locked.has(lineIndex) || !state.lyrics[lineIndex]) {
    return null;
  }

  const nextLyrics = state.lyrics.filter((_, idx) => idx !== lineIndex);
  const nextLocked = state.lockedLines
    .filter((v) => v !== lineIndex)
    .map((v) => (v > lineIndex ? v - 1 : v));

  return {
    lyrics: nextLyrics,
    lockedLines: sortUnique(nextLocked),
  };
}

export function previewMergeLyricLines(
  first: LyricLine,
  second: LyricLine,
): { defaultText: string; start: number; end: number } {
  return {
    defaultText: `${first.text}\u3000${second.text}`.trim(),
    start: first.start,
    end: first.overlap ? Math.max(first.end, second.end) : second.end,
  };
}

export function mergeLyricLines(
  state: AlignmentState,
  lineIndex: number,
  mergedText?: string,
): AlignmentMutationResult {
  const locked = new Set(state.lockedLines);
  const first = state.lyrics[lineIndex];
  const second = state.lyrics[lineIndex + 1];
  if (!first || !second || locked.has(lineIndex) || locked.has(lineIndex + 1)) {
    return { ok: false, error: "兩行歌詞必須存在且皆未鎖定，才能合併" };
  }
  if (Boolean(first.overlap) !== Boolean(second.overlap)) {
    return { ok: false, error: "主線歌詞與重疊歌詞行無法合併" };
  }

  const { defaultText, start, end } = previewMergeLyricLines(first, second);
  const text = (mergedText ?? defaultText).trim();
  if (!text) {
    return { ok: false, error: "合併後的歌詞不可為空白" };
  }

  if (end - start < MIN_LINE_DURATION) {
    return { ok: false, error: "合併後時間長度須至少 0.1 秒" };
  }

  const keepRomaji = Boolean(first.romaji && second.romaji && text === defaultText);
  const mergedLine: LyricLine = {
    start,
    end,
    text,
    ...(keepRomaji ? { romaji: `${first.romaji} ${second.romaji}` } : {}),
    ...(first.overlap ? { overlap: true } : {}),
  };

  const nextLyrics = [...state.lyrics];
  nextLyrics.splice(lineIndex, 2, mergedLine);

  const nextLocked = state.lockedLines.map((v) => (v > lineIndex + 1 ? v - 1 : v));

  return {
    ok: true,
    state: {
      lyrics: nextLyrics,
      lockedLines: sortUnique(nextLocked),
    },
  };
}
