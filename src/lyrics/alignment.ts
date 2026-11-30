import type { LyricLine } from "../types";

export interface AlignmentState {
  lyrics: LyricLine[];
  lockedLines: number[];
}

const MIN_LINE_DURATION = 0.1;

function sortUnique(indices: Iterable<number>): number[] {
  return Array.from(new Set(indices)).sort((a, b) => a - b);
}

export function getSplitParts(text: string): string[] {
  return text.split(/[ \u3000]+/).filter((p) => p !== "");
}

export function canSplitLine(line: LyricLine, currentTime: number, isLocked: boolean): boolean {
  if (isLocked) return false;
  if (currentTime < line.start + MIN_LINE_DURATION || currentTime >= line.end - MIN_LINE_DURATION) {
    return false;
  }
  return getSplitParts(line.text).length >= 2;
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

export function adjustLineEnd(
  state: AlignmentState,
  lineIndex: number,
  delta: number,
  duration: number,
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
  const maxAllowedEnd =
    unlockedSegment.length > 0
      ? boundaryEnd - unlockedSegment.length * MIN_LINE_DURATION
      : nextMainAfterSegment !== null
        ? boundaryEnd
        : duration > 0
          ? duration
          : 9999;

  const newEnd = Number(
    Math.min(maxAllowedEnd, Math.max(next[lineIndex].start + MIN_LINE_DURATION, next[lineIndex].end + delta)).toFixed(2),
  );
  next[lineIndex].end = newEnd;

  // 4. 將多出來／減少的時間依句長比例分配給剩餘未鎖定的句子（每句保底 MIN_LINE_DURATION）
  if (unlockedSegment.length > 0) {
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
): AlignmentState {
  const line = state.lyrics[lineIndex];
  if (!line) return state;
  return adjustLineEnd(state, lineIndex, targetEnd - line.end, duration);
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

export function splitLine(
  state: AlignmentState,
  lineIndex: number,
  spaceIndex: number,
  currentTime: number,
): AlignmentState | null {
  const locked = new Set(state.lockedLines);
  const line = state.lyrics[lineIndex];
  if (!line || !canSplitLine(line, currentTime, locked.has(lineIndex))) {
    return null;
  }

  const parts = getSplitParts(line.text);
  if (spaceIndex < 0 || spaceIndex >= parts.length - 1) {
    return null;
  }

  const leftText = parts.slice(0, spaceIndex + 1).join(" ");
  const rightText = parts.slice(spaceIndex + 1).join(" ");
  if (!leftText || !rightText) {
    return null;
  }

  // romaji 不繼承：切後拼音已不對應片段，清空由後續手動補回
  const cutTime = Number(currentTime.toFixed(2));
  const leftLine: LyricLine = { start: line.start, end: cutTime, text: leftText };
  const rightLine: LyricLine = { start: cutTime, end: line.end, text: rightText };

  const nextLyrics = [...state.lyrics];
  nextLyrics.splice(lineIndex, 1, leftLine, rightLine);

  const nextLocked: number[] = [lineIndex];
  for (const v of state.lockedLines) {
    if (v < lineIndex) nextLocked.push(v);
    else if (v > lineIndex) nextLocked.push(v + 1);
  }

  return {
    lyrics: nextLyrics,
    lockedLines: sortUnique(nextLocked),
  };
}

export function splitLineCustom(
  state: AlignmentState,
  lineIndex: number,
  leftText: string,
  rightText: string,
  cutTime: number,
): AlignmentState | null {
  const locked = new Set(state.lockedLines);
  const line = state.lyrics[lineIndex];
  if (!line || locked.has(lineIndex)) {
    return null;
  }

  const left = leftText.trim();
  const right = rightText.trim();
  if (!left || !right) {
    return null;
  }

  const roundedCut = Number(cutTime.toFixed(2));
  if (
    !Number.isFinite(roundedCut) ||
    roundedCut < line.start + MIN_LINE_DURATION ||
    roundedCut > line.end - MIN_LINE_DURATION
  ) {
    return null;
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
    lyrics: nextLyrics,
    lockedLines: sortUnique(nextLocked),
  };
}

export function insertLyricLine(
  state: AlignmentState,
  insertIndex: number,
  newLine: LyricLine,
  options?: { shrinkAdjacent?: boolean },
): AlignmentState | null {
  const text = newLine.text.trim();
  if (!text || insertIndex < 0 || insertIndex > state.lyrics.length) {
    return null;
  }
  const start = Number(newLine.start.toFixed(2));
  const end = Number(newLine.end.toFixed(2));
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end - start < MIN_LINE_DURATION) {
    return null;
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
          if (locked.has(i) || start - nextLyrics[i].start < MIN_LINE_DURATION) return null;
          nextLyrics[i] = { ...nextLyrics[i], end: start };
        }
        break;
      }
    }
    for (let i = insertIndex; i < nextLyrics.length; i++) {
      if (!nextLyrics[i].overlap) {
        if (end > nextLyrics[i].start) {
          if (locked.has(i) || nextLyrics[i].end - end < MIN_LINE_DURATION) return null;
          nextLyrics[i] = { ...nextLyrics[i], start: end };
        }
        break;
      }
    }
  }

  if (!line.overlap) {
    for (let i = insertIndex - 1; i >= 0; i--) {
      if (!nextLyrics[i].overlap) {
        if (start < nextLyrics[i].end) return null;
        break;
      }
    }
    for (let i = insertIndex; i < nextLyrics.length; i++) {
      if (!nextLyrics[i].overlap) {
        if (end > nextLyrics[i].start) return null;
        break;
      }
    }
  }

  nextLyrics.splice(insertIndex, 0, line);

  const nextLocked = state.lockedLines.map((v) => (v >= insertIndex ? v + 1 : v));

  return {
    lyrics: nextLyrics,
    lockedLines: sortUnique(nextLocked),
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

export function mergeLyricLines(
  state: AlignmentState,
  lineIndex: number,
  mergedText?: string,
): AlignmentState | null {
  const locked = new Set(state.lockedLines);
  const first = state.lyrics[lineIndex];
  const second = state.lyrics[lineIndex + 1];
  if (!first || !second || locked.has(lineIndex) || locked.has(lineIndex + 1)) {
    return null;
  }
  if (Boolean(first.overlap) !== Boolean(second.overlap)) {
    return null;
  }

  const defaultText = `${first.text}\u3000${second.text}`.trim();
  const text = (mergedText ?? defaultText).trim();
  if (!text) {
    return null;
  }

  const start = first.start;
  const end = first.overlap ? Math.max(first.end, second.end) : second.end;
  if (end - start < MIN_LINE_DURATION) {
    return null;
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
    lyrics: nextLyrics,
    lockedLines: sortUnique(nextLocked),
  };
}
