import { describe, expect, it } from "vitest";
import { parseSong } from "../data/validate";
import {
  adjustLineEnd,
  buildInsertLineContext,
  computeInsertRange,
  computeProportionalCut,
  getInsertAllocationPlan,
  getSplitDraftState,
  insertLyricLine,
  mergeLyricLines,
  removeLyricLine,
  setLineEnd,
  setLineStart,
  splitLineCustom,
  suggestSplitText,
  toggleLock,
  toggleOverlap,
  updateLyricText,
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

  it("shifts subsequent unlocked lines with preserved durations when preserveFollowingDurations is true", () => {
    const state = sampleState();
    const next = adjustLineEnd(state, 0, 1.5, 20, { preserveFollowingDurations: true });
    expect(next.lyrics[0]).toMatchObject({ start: 0, end: 5.5, text: "line zero" });
    expect(next.lyrics[1]).toMatchObject({ start: 5.5, end: 9.5, text: "hello world　again" });
    expect(next.lyrics[2]).toMatchObject({ start: 9.5, end: 13.5, text: "line two" });
    expect(next.lyrics[3]).toMatchObject({ start: 13.5, end: 17.5, text: "line three" });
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
  it("shifts the target line and subsequent unlocked lines by the same delta when unbounded", () => {
    const state = sampleState();
    const next = setLineStart(state, 1, 5.5);
    expect(next.lyrics[1]).toMatchObject({ start: 5.5, end: 9.5 });
    expect(next.lyrics[2]).toMatchObject({ start: 9.5, end: 13.5 });
    expect(next.lyrics[3]).toMatchObject({ start: 13.5, end: 17.5 });
  });

  it("compresses unlocked lines before a subsequent locked line instead of overlapping it", () => {
    const state: AlignmentState = {
      ...sampleState(),
      lockedLines: [3],
    };
    const next = setLineStart(state, 1, 5.5);
    expect(next.lyrics[1]).toMatchObject({ start: 5.5, end: 8.75 });
    expect(next.lyrics[2]).toMatchObject({ start: 8.75, end: 12 });
    expect(next.lyrics[3]).toMatchObject({ start: 12, end: 16 });
  });

  it("clamps targetStart to the previous line end", () => {
    const state = sampleState();
    const next = setLineStart(state, 1, 2.0);
    expect(next.lyrics[1].start).toBe(4);
  });
});

describe("suggestSplitText / computeProportionalCut / buildInsertLineContext / toggleOverlap", () => {
  it("suggests splitting at the space closest to midpoint and computes proportional cut", () => {
    expect(suggestSplitText("hello world　again")).toBe("hello world\nagain");
    expect(suggestSplitText("nospace")).toBe("nospace");
    expect(computeProportionalCut(4, 8, "ab", "cd")).toBe(6);
    expect(computeProportionalCut(4, 8, "a", "bbbbbbbbb")).toBe(4.4);
    expect(computeProportionalCut(4, 4.3, "a", "bbbbbbbbbbbbbbbb")).toBe(4.1);
  });

  it("builds insert context skipping overlap lines for main-line gap & neighbor checks", () => {
    const state: AlignmentState = {
      lyrics: [
        { start: 0, end: 4, text: "main 0" },
        { start: 2, end: 5, text: "(echo)", overlap: true },
        { start: 4, end: 8, text: "main 1" },
      ],
      lockedLines: [],
    };
    const ctx = buildInsertLineContext(state, 2, "before");
    expect(ctx).not.toBeNull();
    expect(ctx!.hasBeforeGap).toBe(false);
    expect(ctx!.prevNeighbor?.canAllocate).toBe(true);

    const range = computeInsertRange(ctx!, "before", "new", false);
    expect(range.end).toBe(4);
    expect(range.start).toBeGreaterThan(0);
    expect(range.start).toBeLessThan(4);
  });

  it("toggles overlap and clamps end to next main line when turning overlap off", () => {
    const state: AlignmentState = {
      lyrics: [
        { start: 0, end: 4, text: "main 0" },
        { start: 2, end: 9, text: "(aside)", overlap: true },
        { start: 6, end: 10, text: "main 1" },
      ],
      lockedLines: [],
    };
    const unoverlapped = toggleOverlap(state, 1);
    expect(unoverlapped.lyrics[1].overlap).toBeUndefined();
    expect(unoverlapped.lyrics[1].end).toBe(6);

    const reoverlapped = toggleOverlap(unoverlapped, 1);
    expect(reoverlapped.lyrics[1].overlap).toBe(true);
  });

  it("updates lyric text with trimming and ignores blank text", () => {
    const state = sampleState();
    expect(updateLyricText(state, 0, "   ")).toBe(state);
    const updated = updateLyricText(state, 0, "  new zero  ");
    expect(updated.lyrics[0].text).toBe("new zero");
  });
});

describe("splitLineCustom / insertLyricLine / removeLyricLine", () => {
  it("splits an unlocked line with custom text and cutTime and shifts lockedLines", () => {
    const state: AlignmentState = {
      ...sampleState(),
      lockedLines: [0, 3],
    };
    const next = splitLineCustom(state, 1, "hello", "world again", 5.2);
    expect(next.ok).toBe(true);
    if (!next.ok) return;
    expect(next.state.lyrics).toHaveLength(5);
    expect(next.state.lyrics[1]).toEqual({ start: 4, end: 5.2, text: "hello" });
    expect(next.state.lyrics[2]).toEqual({ start: 5.2, end: 8, text: "world again" });
    expect(next.state.lockedLines).toEqual([0, 4]);
  });

  it("inserts an intro or overlap line and shifts lockedLines accordingly", () => {
    const state: AlignmentState = {
      lyrics: [
        { start: 2, end: 4, text: "line zero" },
        ...sampleState().lyrics.slice(1),
      ],
      lockedLines: [0, 2],
    };
    const badOverlap = insertLyricLine(state, 0, { start: 0, end: 2.5, text: "(Overlap)" });
    expect(badOverlap.ok).toBe(false);

    const intro = insertLyricLine(state, 0, { start: 0, end: 1.5, text: "(Yeah)" });
    expect(intro.ok).toBe(true);
    if (!intro.ok) return;
    expect(intro.state.lyrics).toHaveLength(5);
    expect(intro.state.lyrics[0]).toEqual({ start: 0, end: 1.5, text: "(Yeah)" });
    expect(intro.state.lockedLines).toEqual([1, 3]);

    const overlapInserted = insertLyricLine(state, 2, {
      start: 6,
      end: 8,
      text: "(echo)",
      overlap: true,
    });
    expect(overlapInserted.ok).toBe(true);
    if (!overlapInserted.ok) return;
    expect(overlapInserted.state.lyrics[2].overlap).toBe(true);
    expect(overlapInserted.state.lockedLines).toEqual([0, 3]);

    const shrinkAfter = insertLyricLine(
      state,
      2,
      { start: 6.5, end: 8, text: "added after" },
      { shrinkAdjacent: true },
    );
    expect(shrinkAfter.ok).toBe(true);
    if (!shrinkAfter.ok) return;
    expect(shrinkAfter.state.lyrics[1]).toEqual({
      start: 4,
      end: 6.5,
      text: "hello world\u3000again",
      romaji: "hello",
    });
    expect(shrinkAfter.state.lyrics[2]).toEqual({ start: 6.5, end: 8, text: "added after" });

    const shrinkBefore = insertLyricLine(
      state,
      1,
      { start: 4, end: 5.5, text: "added before" },
      { shrinkAdjacent: true },
    );
    expect(shrinkBefore.ok).toBe(true);
    if (!shrinkBefore.ok) return;
    expect(shrinkBefore.state.lyrics[1]).toEqual({ start: 4, end: 5.5, text: "added before" });
    expect(shrinkBefore.state.lyrics[2]).toEqual({
      start: 5.5,
      end: 8,
      text: "hello world\u3000again",
      romaji: "hello",
    });

    // Locked neighbor cannot be shrunk
    const blocked = insertLyricLine(state, 1, { start: 2, end: 4, text: "blocked" }, { shrinkAdjacent: true });
    expect(blocked.ok).toBe(false);
  });

  it("removes an unlocked line and shifts lockedLines", () => {
    const state: AlignmentState = {
      ...sampleState(),
      lockedLines: [0, 3],
    };
    expect(removeLyricLine(state, 0)).toBeNull();
    const next = removeLyricLine(state, 1);
    expect(next).not.toBeNull();
    expect(next!.lyrics).toHaveLength(3);
    expect(next!.lockedLines).toEqual([0, 2]);
  });

  it("clamps setLineStart so it never overlaps a subsequent locked line", () => {
    const state: AlignmentState = {
      lyrics: [
        { start: 0.5, end: 18.05, text: "intro" },
        { start: 18.05, end: 20.33, text: "locked next" },
      ],
      lockedLines: [1],
    };
    const next = setLineStart(state, 0, 11.91);
    expect(next.lyrics[0]).toEqual({ start: 11.91, end: 18.05, text: "intro" });
    expect(next.lyrics[1]).toEqual({ start: 18.05, end: 20.33, text: "locked next" });
  });

  it("preserves parseSong validity across all alignment mutations", () => {
    const assertValid = (s: AlignmentState) => {
      expect(() =>
        parseSong(
          {
            id: "test-song",
            title: "Test",
            audio: "audio/test.m4a",
            lyrics: s.lyrics,
            ouenPoints: [],
            lockedLines: s.lockedLines,
          },
          [],
        ),
      ).not.toThrow();
    };

    let state: AlignmentState = {
      ...sampleState(),
      lockedLines: [3],
    };
    assertValid(state);

    state = adjustLineEnd(state, 0, 1.2, 20);
    assertValid(state);

    state = setLineStart(state, 1, 6.0);
    assertValid(state);

    const split = splitLineCustom(state, 1, "hello", "world again", 7.1);
    expect(split.ok).toBe(true);
    if (!split.ok) return;
    state = split.state;
    assertValid(state);

    state = setLineStart(state, 0, 1.5);
    assertValid(state);

    const inserted = insertLyricLine(state, 0, { start: 0, end: 1.0, text: "(intro)" });
    expect(inserted.ok).toBe(true);
    if (!inserted.ok) return;
    state = inserted.state;
    assertValid(state);

    const removed = removeLyricLine(state, 0);
    expect(removed).not.toBeNull();
    assertValid(removed!);

    const merged = mergeLyricLines(removed!, 0);
    expect(merged.ok).toBe(true);
    if (!merged.ok) return;
    assertValid(merged.state);

    const overlap: AlignmentState = {
      lyrics: [
        { start: 0, end: 2, text: "main" },
        { start: 1, end: 3, text: "(aside)", overlap: true },
        { start: 2, end: 4, text: "next" },
      ],
      lockedLines: [],
    };
    assertValid(overlap);
    assertValid(setLineEnd(overlap, 2, 3.5, 10));

    const overlapSplit = splitLineCustom(overlap, 1, "(aside)", "still aside", 1.8);
    expect(overlapSplit.ok).toBe(true);
    if (!overlapSplit.ok) return;
    assertValid(overlapSplit.state);

    const overlapInsert = insertLyricLine(overlap, 2, {
      start: 2,
      end: 3.5,
      text: "(new)",
      overlap: true,
    });
    expect(overlapInsert.ok).toBe(true);
    if (!overlapInsert.ok) return;
    assertValid(overlapInsert.state);

    const overlapRemoved = removeLyricLine(overlap, 1);
    expect(overlapRemoved).not.toBeNull();
    assertValid(overlapRemoved!);
  });
});

describe("mergeLyricLines", () => {
  it("merges two adjacent unlocked lines, shifts lockedLines, and preserves romaji only when both have it and text is default", () => {
    const state: AlignmentState = {
      lyrics: [
        { start: 0, end: 4, text: "line zero", romaji: "zero" },
        { start: 4, end: 6, text: "hello", romaji: "ha ro" },
        { start: 6, end: 8, text: "world", romaji: "wa ru do" },
        { start: 8, end: 12, text: "line three" },
      ],
      lockedLines: [0, 3],
    };

    const next = mergeLyricLines(state, 1);
    expect(next.ok).toBe(true);
    if (!next.ok) return;
    expect(next.state.lyrics).toHaveLength(3);
    expect(next.state.lyrics[1]).toEqual({
      start: 4,
      end: 8,
      text: "hello\u3000world",
      romaji: "ha ro wa ru do",
    });
    expect(next.state.lockedLines).toEqual([0, 2]);

    const custom = mergeLyricLines(state, 1, "helloworld");
    expect(custom.ok).toBe(true);
    if (!custom.ok) return;
    expect(custom.state.lyrics[1]).toEqual({
      start: 4,
      end: 8,
      text: "helloworld",
    });
  });

  it("rejects merging when out of bounds, locked, blank text, or mismatched overlap", () => {
    const state: AlignmentState = {
      lyrics: [
        { start: 0, end: 4, text: "a" },
        { start: 4, end: 8, text: "b", overlap: true },
        { start: 6, end: 10, text: "c", overlap: true },
      ],
      lockedLines: [2],
    };

    expect(mergeLyricLines(state, -1).ok).toBe(false);
    expect(mergeLyricLines(state, 2).ok).toBe(false);
    expect(mergeLyricLines(state, 0)).toEqual({ ok: false, error: "主線歌詞與重疊歌詞行無法合併" });
    expect(mergeLyricLines(state, 1)).toEqual({ ok: false, error: "兩行歌詞必須存在且皆未鎖定，才能合併" });
    expect(mergeLyricLines({ ...state, lockedLines: [] }, 1, "   ")).toEqual({
      ok: false,
      error: "合併後的歌詞不可為空白",
    });

    const overlapMerged = mergeLyricLines({ ...state, lockedLines: [] }, 1);
    expect(overlapMerged.ok).toBe(true);
    if (!overlapMerged.ok) return;
    expect(overlapMerged.state.lyrics[1]).toEqual({
      start: 4,
      end: 10,
      text: "b\u3000c",
      overlap: true,
    });
  });

  it("computes split draft preview and insert allocation plan", () => {
    expect(getSplitDraftState({ start: 1, end: 5 }, "left\nright", 3, 2.5)).toEqual({
      parts: ["left", "right"],
      isCutPreviewable: true,
      canUseCurrentTime: true,
    });
    expect(getSplitDraftState({ start: 1, end: 5 }, "only one", 1.05, 4.95)).toEqual({
      parts: ["only one"],
      isCutPreviewable: false,
      canUseCurrentTime: false,
    });

    const plan = getInsertAllocationPlan(
      {
        anchorIndex: 2,
        hasBeforeGap: false,
        hasAfterGap: true,
        prevNeighbor: { text: "prev", start: 0, end: 2, canAllocate: true },
        nextNeighbor: { text: "next", start: 4, end: 6, canAllocate: true },
      },
      "before",
      false,
    );
    expect(plan).toEqual({ targetInsertIndex: 2, isAllocatingFromNeighbor: true });
  });
});
