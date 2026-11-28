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

  const validStart = Math.max(minStart, targetStart);
  const delta = validStart - next[lineIndex].start;

  // 找到從 lineIndex 開始直到遇到鎖定行或歌尾的所有未鎖定主線行
  const unlockedSegment: number[] = [];
  for (let i = lineIndex; i < next.length; i++) {
    if (next[i].overlap) continue;
    if (locked.has(i)) break;
    unlockedSegment.push(i);
  }

  if (unlockedSegment.length === 0) {
    return state;
  }

  // 設定本句 start 為 validStart，保留各句原本長度，平移後續所有未鎖定行
  for (const idx of unlockedSegment) {
    const l = next[idx];
    const newStart = Number(Math.max(minStart, l.start + delta).toFixed(2));
    const newEnd = Number(Math.max(newStart + MIN_LINE_DURATION, l.end + delta).toFixed(2));
    l.start = newStart;
    l.end = newEnd;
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
