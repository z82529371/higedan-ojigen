import { describe, expect, it } from "vitest";
import type { LyricLine } from "../types";
import { activeLineIndices, clampTime, currentLineIndex, shouldHandlePlaybackShortcut } from "./playback";
import { formatTimestampInput, parseTimestampInput } from "./format";

const LYRICS: LyricLine[] = [
  { start: 0.5, end: 4.2, text: "君は涙零しながら" },
  { start: 4.2, end: 8.0, text: "笑顔で僕に言った" },
  { start: 12.0, end: 15.0, text: "大丈夫かい？" },
];

describe("currentLineIndex", () => {
  it("returns the line containing the time", () => {
    expect(currentLineIndex(2.0, LYRICS)).toBe(0);
    expect(currentLineIndex(6.0, LYRICS)).toBe(1);
    expect(currentLineIndex(14.0, LYRICS)).toBe(2);
  });

  it("returns null before, after, or in gaps between lines", () => {
    expect(currentLineIndex(0.1, LYRICS)).toBeNull();
    expect(currentLineIndex(9.0, LYRICS)).toBeNull();
    expect(currentLineIndex(99.0, LYRICS)).toBeNull();
  });

  it("treats the start time as inclusive and the end as exclusive", () => {
    expect(currentLineIndex(0.5, LYRICS)).toBe(0);
    expect(currentLineIndex(4.2, LYRICS)).toBe(1);
    expect(currentLineIndex(15.0, LYRICS)).toBeNull();
  });
});

describe("activeLineIndices", () => {
  it("returns all overlapping active line indices", () => {
    const overlapping: LyricLine[] = [
      { start: 0, end: 5, text: "main" },
      { start: 2, end: 7, text: "lead", overlap: true },
      { start: 5, end: 10, text: "next" },
    ];
    expect(Array.from(activeLineIndices(3, overlapping))).toEqual([0, 1]);
    expect(Array.from(activeLineIndices(6, overlapping))).toEqual([1, 2]);
  });
});

describe("clampTime", () => {
  it("clamps negative and over-duration times", () => {
    expect(clampTime(-5, 100)).toBe(0);
    expect(clampTime(120, 100)).toBe(100);
    expect(clampTime(42, 100)).toBe(42);
  });

  it("allows positive time when duration is not yet loaded (0)", () => {
    expect(clampTime(15, 0)).toBe(15);
    expect(clampTime(-3, 0)).toBe(0);
  });
});

describe("shouldHandlePlaybackShortcut", () => {
  it("ignores events originating from INPUT or TEXTAREA except range sliders", () => {
    expect(shouldHandlePlaybackShortcut("INPUT")).toBe(false);
    expect(shouldHandlePlaybackShortcut("INPUT", "search")).toBe(false);
    expect(shouldHandlePlaybackShortcut("INPUT", "range")).toBe(true);
    expect(shouldHandlePlaybackShortcut("TEXTAREA")).toBe(false);
    expect(shouldHandlePlaybackShortcut("BUTTON")).toBe(true);
    expect(shouldHandlePlaybackShortcut(undefined)).toBe(true);
  });
});

describe("timestamp input formatting", () => {
  it("formats seconds as m:ss.xx", () => {
    expect(formatTimestampInput(0)).toBe("0:00.00");
    expect(formatTimestampInput(97)).toBe("1:37.00");
    expect(formatTimestampInput(198.07)).toBe("3:18.07");
  });

  it("parses m:ss.xx and plain seconds", () => {
    expect(parseTimestampInput("1:37.00")).toBe(97);
    expect(parseTimestampInput("3:18.07")).toBe(198.07);
    expect(parseTimestampInput("97.5")).toBe(97.5);
    expect(parseTimestampInput("1:65")).toBeNull();
    expect(parseTimestampInput("")).toBeNull();
  });
});
