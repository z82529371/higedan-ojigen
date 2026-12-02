import { describe, expect, it } from "vitest";
import type { ResolvedOuenPoint } from "../types";
import { addOuenPoint, applyOuenLyricUpdates, extractEchoParts, removeOuenPoint, stripEchoesFromAlignment, updateOuenPoint, updateOuenPointTime } from "./ouenEditor";
import type { AlignmentState } from "./alignment";

const BASE: ResolvedOuenPoint[] = [
  { start: 10, end: 20, actions: [{ type: "chorus" }] },
  { start: 40, end: 50, actions: [{ type: "clap", pattern: "👏 👏" }] },
];

describe("addOuenPoint", () => {
  it("inserts non-overlapping point and sorts by start time", () => {
    const res = addOuenPoint(BASE, {
      start: 25,
      end: 35,
      actions: [{ type: "gesture", gesture: "🙌" }],
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.ouenPoints.map((p) => p.start)).toEqual([10, 25, 40]);
    }
  });

  it("rejects overlapping intervals or invalid end <= start", () => {
    const overlap = addOuenPoint(BASE, {
      start: 15,
      end: 25,
      actions: [{ type: "chorus" }],
    });
    expect(overlap.ok).toBe(false);

    const invalid = addOuenPoint(BASE, {
      start: 30,
      end: 30,
      actions: [{ type: "chorus" }],
    });
    expect(invalid.ok).toBe(false);
  });
});

describe("removeOuenPoint", () => {
  it("removes the matching point by start and end", () => {
    const next = removeOuenPoint(BASE, 10, 20);
    expect(next).toHaveLength(1);
    expect(next[0].start).toBe(40);
  });
});

describe("updateOuenPointTime", () => {
  it("updates start/end time when valid and non-overlapping", () => {
    const res = updateOuenPointTime(BASE, 40, 50, 44.5, 49.2);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.ouenPoints[1].start).toBe(44.5);
      expect(res.ouenPoints[1].end).toBe(49.2);
    }
  });

  it("rejects overlapping or invalid ranges", () => {
    const overlap = updateOuenPointTime(BASE, 40, 50, 15, 25);
    expect(overlap.ok).toBe(false);

    const invalid = updateOuenPointTime(BASE, 40, 50, 45, 45);
    expect(invalid.ok).toBe(false);
  });
});

describe("updateOuenPoint", () => {
  it("updates action type and content in place", () => {
    const res = updateOuenPoint(BASE, 40, 50, {
      start: 41,
      end: 49,
      actions: [{ type: "gesture", gesture: "🙌 舉手", text: "君だけ" }],
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.ouenPoints[1].start).toBe(41);
      expect(res.ouenPoints[1].actions[0]).toEqual({ type: "gesture", gesture: "🙌 舉手", text: "君だけ" });
    }
  });
});

describe("post-line echo and clap sync", () => {
  const alignment: AlignmentState = {
    lyrics: [
      { start: 78.27, end: 81.41, text: "記憶のど真ん中に" },
      { start: 81.41, end: 85.3, text: "色濃く焼き付いたんだ" },
    ],
    lockedLines: [],
  };

  it("appends parenthesized clap to the covered lyric line", () => {
    const point: ResolvedOuenPoint = {
      start: 81,
      end: 81.41,
      actions: [{ type: "chorus" }, { type: "clap", pattern: "👏 👏", text: "(👏 👏)" }],
    };
    const next = applyOuenLyricUpdates(alignment, point, undefined, false, true);
    expect(next.lyrics[0].text).toBe("記憶のど真ん中に (👏 👏)");
  });

  it("replaces stale parenthesized clap when editing without leaving duplicates", () => {
    const withOldClap: AlignmentState = {
      lyrics: [
        { start: 78.27, end: 81.41, text: "記憶のど真ん中に (👏 👏)" },
        { start: 81.41, end: 85.3, text: "色濃く焼き付いたんだ" },
      ],
      lockedLines: [],
    };
    const oldPoint: ResolvedOuenPoint = {
      start: 81,
      end: 81.41,
      actions: [{ type: "chorus" }, { type: "clap", pattern: "👏 👏", text: "(👏 👏)" }],
    };
    const updatedPoint: ResolvedOuenPoint = {
      start: 81,
      end: 81.41,
      actions: [{ type: "chorus" }, { type: "clap", pattern: "👏👏", text: "(👏👏)" }],
    };

    const next = applyOuenLyricUpdates(withOldClap, updatedPoint, undefined, false, true, oldPoint);
    expect(next.lyrics[0].text).toBe("記憶のど真ん中に (👏👏)");
  });

  it("strips parenthesized clap/chorus on point removal", () => {
    const withClap: AlignmentState = {
      lyrics: [{ start: 78.27, end: 81.41, text: "記憶のど真ん中に (👏👏)" }],
      lockedLines: [],
    };
    const point: ResolvedOuenPoint = {
      start: 81,
      end: 81.41,
      actions: [{ type: "clap", pattern: "👏👏", text: "(👏👏)" }],
    };

    const next = stripEchoesFromAlignment(withClap, point, extractEchoParts(point));
    expect(next.lyrics[0].text).toBe("記憶のど真ん中に");
  });
});
