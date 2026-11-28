import { describe, expect, it } from "vitest";
import {
  adjustLineEnd,
  canSplitLine,
  getSplitParts,
  setLineEnd,
  setLineStart,
  splitLine,
  toggleLock,
  type AlignmentState,
} from "./alignment";

function sampleState(): AlignmentState {
  return {
    lyrics: [
      { start: 0, end: 4, text: "line zero", romaji: "zero" },
      { start: 4, end: 8, text: "hello world　again", romaji: "hello" },
      { start: 8, end: 12, text: "line two" },
      { start: 12, end: 16, text: "line three" },
    ],
    lockedLines: [],
  };
}

describe("toggleLock", () => {
  it("adds and removes line indices while keeping them sorted", () => {
    let state = sampleState();
    state = toggleLock(state, 3);
    state = toggleLock(state, 1);
    expect(state.lockedLines).toEqual([1, 3]);

    state = toggleLock(state, 1);
    expect(state.lockedLines).toEqual([3]);
  });
});

describe("adjustLineEnd", () => {
  it("distributes remaining time proportionally by line length up to the next locked line", () => {
    const state: AlignmentState = {
      ...sampleState(),
      lockedLines: [3],
    };
    const next = adjustLineEnd(state, 0, 2, 20);
    expect(next.lyrics[0].end).toBe(6);
    expect(next.lyrics[1].start).toBe(6);
    expect(next.lyrics[2].end).toBe(12);
    expect(next.lyrics[1].end - next.lyrics[1].start).toBeGreaterThan(
      next.lyrics[2].end - next.lyrics[2].start,
    );
    expect(next.lyrics[3]).toMatchObject({ start: 12, end: 16 });
  });

  it("does nothing if the target line is locked", () => {
    const state: AlignmentState = {
      ...sampleState(),
      lockedLines: [0],
    };
    expect(adjustLineEnd(state, 0, 1, 20)).toBe(state);
  });

  it("clamps end so subsequent unlocked lines keep at least 0.1s each", () => {
    const state = sampleState();
    const next = adjustLineEnd(state, 0, 100, 16);
    expect(next.lyrics[0].end).toBe(15.7);
    expect(next.lyrics[3].end).toBe(16);
  });
});

describe("setLineEnd", () => {
  it("sets line end to targetEnd and distributes remaining time by line length", () => {
    const state = sampleState();
    const next = setLineEnd(state, 0, 5.5, 16);
    expect(next.lyrics[0].end).toBe(5.5);
    expect(next.lyrics[1].start).toBe(5.5);
    expect(next.lyrics[1].end).toBe(next.lyrics[2].start);
    expect(next.lyrics[2].end).toBe(next.lyrics[3].start);
    expect(next.lyrics[3].end).toBe(16);
    const d1 = next.lyrics[1].end - next.lyrics[1].start;
    const d2 = next.lyrics[2].end - next.lyrics[2].start;
    const d3 = next.lyrics[3].end - next.lyrics[3].start;
    expect(d1).toBeGreaterThan(d3);
    expect(d3).toBeGreaterThan(d2);
  });
});

describe("setLineStart", () => {
  it("shifts the target line and subsequent unlocked lines by the same delta", () => {
    const state: AlignmentState = {
      ...sampleState(),
      lockedLines: [3],
    };
    const next = setLineStart(state, 1, 5.5);
    expect(next.lyrics[1]).toMatchObject({ start: 5.5, end: 9.5 });
    expect(next.lyrics[2]).toMatchObject({ start: 9.5, end: 13.5 });
    expect(next.lyrics[3]).toMatchObject({ start: 12, end: 16 });
  });

  it("clamps targetStart to the previous line end", () => {
    const state = sampleState();
    const next = setLineStart(state, 1, 2.0);
    expect(next.lyrics[1].start).toBe(4);
  });
});

describe("splitLine", () => {
  it("splits on half-width and full-width spaces, clears romaji, and auto-locks + shifts lockedLines", () => {
    const state: AlignmentState = {
      ...sampleState(),
      lockedLines: [0, 2],
    };
    expect(getSplitParts(state.lyrics[1].text)).toEqual(["hello", "world", "again"]);
    expect(canSplitLine(state.lyrics[1], 5.5, false)).toBe(true);

    const next = splitLine(state, 1, 1, 5.5);
    expect(next).not.toBeNull();
    expect(next!.lyrics).toHaveLength(5);
    expect(next!.lyrics[1]).toEqual({ start: 4, end: 5.5, text: "hello world" });
    expect(next!.lyrics[2]).toEqual({ start: 5.5, end: 8, text: "again" });
    expect(next!.lockedLines).toEqual([0, 1, 3]);
  });

  it("returns null when currentTime is within 0.1s of line boundaries or line is locked", () => {
    const state = sampleState();
    expect(canSplitLine(state.lyrics[1], 4.05, false)).toBe(false);
    expect(splitLine(state, 1, 0, 4.05)).toBeNull();
    expect(splitLine(state, 1, 0, 7.95)).toBeNull();
    expect(splitLine({ ...state, lockedLines: [1] }, 1, 0, 5.5)).toBeNull();
  });
});
