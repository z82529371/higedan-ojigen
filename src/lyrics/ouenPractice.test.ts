import { describe, expect, it } from "vitest";
import {
  findNextOuenTarget,
  findPrevOuenTarget,
  findTargetOuenIndex,
  getOuenLoopBounds,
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
});
