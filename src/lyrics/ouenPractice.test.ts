import { describe, expect, it } from "vitest";
import {
  findNextOuenTarget,
  findPrevOuenTarget,
  findTargetOuenIndex,
  getActiveOuenNumber,
  getOuenLoopBounds,
  groupOuenPracticeSegments,
  stepOuenLoop,
  toggleOuenLoop,
} from "./ouenPractice";
import type { ResolvedOuenPoint } from "../types";

const points: ResolvedOuenPoint[] = [
  { start: 10, end: 15, actions: [{ type: "chorus", text: "Hey!" }] },
  { start: 30, end: 36, actions: [{ type: "clap", pattern: "xx" }] },
  { start: 60, end: 70, actions: [{ type: "gesture", gesture: "🙌" }] },
];

describe("ouenPractice", () => {
  it("computes loop bounds with clamped 3s lead-in", () => {
    expect(getOuenLoopBounds({ start: 10, end: 15 })).toEqual({ start: 7, end: 15 });
    expect(getOuenLoopBounds({ start: 1.5, end: 4 })).toEqual({ start: 0, end: 4 });
  });

  it("finds target ouen index for active lead-in, upcoming, and past times", () => {
    expect(findTargetOuenIndex(points, 8)).toBe(0);
    expect(findTargetOuenIndex(points, 20)).toBe(1);
    expect(findTargetOuenIndex(points, 80)).toBe(2);
    expect(findTargetOuenIndex([], 10)).toBeNull();
  });

  it("jumps to previous ouen point lead-in", () => {
    expect(findPrevOuenTarget(points, 40)).toBe(27);
    expect(findPrevOuenTarget(points, 28)).toBe(7);
    expect(findPrevOuenTarget(points, 2)).toBe(7);
  });

  it("jumps to next ouen point lead-in", () => {
    expect(findNextOuenTarget(points, 0)).toBe(7);
    expect(findNextOuenTarget(points, 7)).toBe(27);
    expect(findNextOuenTarget(points, 58)).toBeNull();
  });

  it("steps loop auto-seek and clears missing loop indices", () => {
    expect(stepOuenLoop(points, 0, true, 14.9)).toEqual({ nextLoopIndex: 0, seekTarget: null });
    expect(stepOuenLoop(points, 0, true, 15)).toEqual({ nextLoopIndex: 0, seekTarget: 7 });
    expect(stepOuenLoop(points, 9, true, 15)).toEqual({ nextLoopIndex: null, seekTarget: null });
    expect(stepOuenLoop(points, 0, false, 15)).toEqual({ nextLoopIndex: 0, seekTarget: null });
  });

  it("toggles loop and computes active ouen number", () => {
    expect(toggleOuenLoop(points, null, 20)).toEqual({ nextLoopIndex: 1, seekTarget: 27 });
    expect(toggleOuenLoop(points, null, 28)).toEqual({ nextLoopIndex: 1, seekTarget: null });
    expect(toggleOuenLoop(points, 1, 28)).toEqual({ nextLoopIndex: null, seekTarget: null });
    expect(getActiveOuenNumber(points, 2, 0)).toBe(3);
    expect(getActiveOuenNumber(points, null, 20)).toBe(2);
    expect(getActiveOuenNumber([], null, 0)).toBeNull();
  });

  it("groups consecutive ouen points under 3s gap regardless of action type and splits at >= 3s", () => {
    const dense: ResolvedOuenPoint[] = [
      { start: 20, end: 23, actions: [{ type: "clap", pattern: "xx" }] },
      { start: 10, end: 14, actions: [{ type: "chorus", text: "A" }] },
      { start: 16.5, end: 18, actions: [{ type: "gesture", gesture: "🙌" }] },
      { start: 18, end: 20, actions: [{ type: "chorus", text: "B" }] },
      { start: 26, end: 30, actions: [{ type: "chorus", text: "C" }] },
    ];
    expect(groupOuenPracticeSegments(dense)).toEqual([
      { start: 10, end: 23 },
      { start: 26, end: 30 },
    ]);
    expect(groupOuenPracticeSegments([])).toEqual([]);
  });
});
