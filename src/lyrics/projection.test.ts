import { describe, expect, it } from "vitest";
import type { LyricLine, ResolvedOuenPoint } from "../types";
import {
  ACTION_COLOR,
  buildOuenRows,
  getCountdownSeconds,
  type ProjectedLineRow,
  type ProjectedStandaloneRow,
} from "./projection";

const LYRICS: LyricLine[] = [
  { start: 0.5, end: 4.0, text: "line 1" },
  { start: 4.0, end: 8.0, text: "line 2" },
  { start: 12.0, end: 16.0, text: "line 3" },
];

describe("buildOuenRows", () => {
  it("attaches markers to every covered line and marks only the first covered line for countdown", () => {
    const point: ResolvedOuenPoint = {
      start: 3.5,
      end: 7.5,
      actions: [{ type: "clap", pattern: "👏 👏" }],
    };
    const rows = buildOuenRows(LYRICS, [point]);
    const lineRows = rows.filter((r): r is ProjectedLineRow => r.kind === "line");

    expect(lineRows[0].markers.map((m) => m.label)).toEqual(["👏 👏"]);
    expect(lineRows[1].markers.map((m) => m.label)).toEqual(["👏 👏"]);
    expect(lineRows[2].markers).toEqual([]);

    expect(lineRows[0].countdownPoints).toEqual([point]);
    expect(lineRows[1].countdownPoints).toEqual([]);
    expect(getCountdownSeconds(lineRows[0], 1.5)).toBe(2);
    expect(getCountdownSeconds(lineRows[1], 1.5)).toBeNull();
  });

  it("places interlude-only points in standalone rows with type labels and countdowns", () => {
    const point: ResolvedOuenPoint = {
      start: 9.0,
      end: 11.5,
      actions: [{ type: "gesture", gesture: "🙌" }, { type: "chorus", text: "オー！" }],
    };
    const rows = buildOuenRows(LYRICS, [point]);
    const standalone = rows.filter((r): r is ProjectedStandaloneRow => r.kind === "standalone");

    expect(standalone).toHaveLength(1);
    expect(standalone[0].time).toBe(9.0);
    expect(standalone[0].typeLabel).toBe("(合唱、手勢)");
    expect(standalone[0].topClass).toBe("chorus");
    expect(getCountdownSeconds(standalone[0], 7.0)).toBe(2);
    expect(getCountdownSeconds(standalone[0], 5.0)).toBeNull();
  });

  it("removes text-anchored gesture and chorus markers from line markers and anchors gesture onto fragment", () => {
    const lyricsWithText: LyricLine[] = [
      { start: 0.5, end: 4.0, text: "手舉起來 (Wow!)" },
    ];
    const point: ResolvedOuenPoint = {
      start: 0.5,
      end: 4.0,
      actions: [
        { type: "chorus", text: "(Wow!)", romaji: "wao" },
        { type: "gesture", gesture: "🙌", text: "手舉起來" },
      ],
    };
    const rows = buildOuenRows(lyricsWithText, [point]);
    const lineRow = rows[0] as ProjectedLineRow;

    expect(lineRow.markers).toEqual([]);
    expect(lineRow.coloring.type).toBe("partial");
    expect(lineRow.actionTypes).toEqual(["chorus", "gesture"]);
    expect(lineRow.typeLabel).toBe("(合唱、手勢)");

    expect(lineRow.coloring.fragments).toEqual([
      {
        text: "手舉起來",
        color: null,
        attachedMarkers: [{ type: "gesture", label: "🙌", color: ACTION_COLOR.gesture, point }],
      },
      { text: " ", color: null },
      { text: "(Wow!)", color: ACTION_COLOR.chorus, romaji: "wao" },
    ]);
  });

  it("prioritizes whole-line coloring (chorus > gesture > clap) while preserving anchored gesture markers", () => {
    const line: LyricLine[] = [{ start: 0, end: 5, text: "唱這句 舉手" }];
    const point: ResolvedOuenPoint = {
      start: 0,
      end: 5,
      actions: [
        { type: "clap", pattern: "👏" },
        { type: "chorus" },
        { type: "gesture", gesture: "🙌", text: "舉手" },
      ],
    };
    const rows = buildOuenRows(line, [point]);
    const row = rows[0] as ProjectedLineRow;

    expect(row.coloring.type).toBe("whole-line");
    expect(row.coloring.fragments).toEqual([
      { text: "唱這句 ", color: ACTION_COLOR.chorus },
      {
        text: "舉手",
        color: ACTION_COLOR.chorus,
        attachedMarkers: [{ type: "gesture", label: "🙌", color: ACTION_COLOR.gesture, point }],
      },
    ]);
  });

  it("lets higher-priority partial chorus color and romaji override whole-line gesture", () => {
    const line: LyricLine[] = [{ start: 117.8, end: 120.8, text: "果てを探そう (そう)" }];
    const point: ResolvedOuenPoint = {
      start: 117.8,
      end: 120.8,
      actions: [
        { type: "chorus", text: "(そう)", romaji: "Sou OOO" },
        { type: "gesture", gesture: "🙌➡️🙌⬅️🙌➡️🙌⬅️" },
      ],
    };
    const rows = buildOuenRows(line, [point]);
    const row = rows[0] as ProjectedLineRow;

    expect(row.coloring.type).toBe("partial");
    expect(row.coloring.fragments).toEqual([
      { text: "果てを探そう ", color: ACTION_COLOR.gesture },
      { text: "(そう)", color: ACTION_COLOR.chorus, romaji: "Sou OOO" },
    ]);
  });

  it("places lyric lines before same-timestamp standalone rows", () => {
    const line: LyricLine[] = [{ start: 10.0, end: 14.0, text: "hello" }];
    const point: ResolvedOuenPoint = { start: 10.0, end: 10.0, actions: [{ type: "clap", pattern: "👏" }] };
    const rows = buildOuenRows(line, [point]);

    expect(rows.map((r) => r.kind)).toEqual(["line", "standalone"]);
  });

  it("preserves romaji for whole-line chorus points without text", () => {
    const line: LyricLine[] = [{ start: 10, end: 14, text: "そっけないくらいで" }];
    const point: ResolvedOuenPoint = {
      start: 10,
      end: 14,
      actions: [{ type: "chorus", romaji: "Sokkenai kurai de" }],
    };
    const rows = buildOuenRows(line, [point]);
    const row = rows[0] as ProjectedLineRow;

    expect(row.coloring.type).toBe("whole-line");
    expect(row.romaji).toBe("Sokkenai kurai de");
  });

  it("does not duplicate chorus romaji when a nested gesture splits the fragment", () => {
    const line: LyricLine[] = [{ start: 147.71, end: 151.47, text: "よーいドン！もゴールもない" }];
    const point: ResolvedOuenPoint = {
      start: 147.71,
      end: 151.47,
      actions: [
        { type: "chorus", text: "よーいドン！", romaji: "Youi don!" },
        { type: "gesture", gesture: "✊", text: "ドン！" },
      ],
    };
    const rows = buildOuenRows(line, [point]);
    const row = rows[0] as ProjectedLineRow;

    expect(row.coloring.fragments).toEqual([
      { text: "よーい", color: ACTION_COLOR.chorus, romaji: "Youi don!", romajiGroup: 1 },
      {
        text: "ドン！",
        color: ACTION_COLOR.chorus,
        romajiGroup: 1,
        attachedMarkers: [{ type: "gesture", label: "✊", color: ACTION_COLOR.gesture, point }],
      },
      { text: "もゴールもない", color: null },
    ]);
  });

  it("skips countdown on back-to-back overlapping-type ouenPoints, and triggers on gap or completely different action", () => {
    const lines: LyricLine[] = [
      { start: 10, end: 15, text: "line 1" },
      { start: 15, end: 20, text: "line 2" },
      { start: 20, end: 25, text: "line 3" },
      { start: 25, end: 30, text: "line 4" },
      { start: 32, end: 37, text: "line 5" },
    ];
    const points: ResolvedOuenPoint[] = [
      { start: 10, end: 15, actions: [{ type: "chorus" }] },
      { start: 15, end: 20, actions: [{ type: "chorus" }] },
      { start: 20, end: 25, actions: [{ type: "chorus" }, { type: "gesture", gesture: "🙌" }] },
      { start: 25, end: 30, actions: [{ type: "clap", pattern: "👏 👏" }] },
      { start: 32, end: 37, actions: [{ type: "clap", pattern: "👏 👏" }] },
    ];
    const rows = buildOuenRows(lines, points) as ProjectedLineRow[];

    expect(getCountdownSeconds(rows[0], 8.0)).toBe(2);
    expect(getCountdownSeconds(rows[1], 13.0)).toBeNull();
    expect(getCountdownSeconds(rows[2], 18.0)).toBeNull();
    expect(getCountdownSeconds(rows[3], 23.0)).toBe(2);
    expect(getCountdownSeconds(rows[4], 30.0)).toBe(2);
  });

  it("targets only the matching overlap line when ouenPoint matches its range without leaking to main lines", () => {
    const lines: LyricLine[] = [
      { start: 228.05, end: 234.6, text: "だから風に吹かれていこう" },
      { start: 232.91, end: 237.2, text: "(風に吹かれていこう)", overlap: true },
      { start: 234.6, end: 239.61, text: "フィルムは用意したよ" },
    ];
    const point: ResolvedOuenPoint = {
      start: 232.91,
      end: 237.2,
      actions: [{ type: "chorus" }],
    };
    const rows = buildOuenRows(lines, [point]) as ProjectedLineRow[];

    expect(rows[0].actionTypes).toEqual([]);
    expect(rows[0].coloring.type).toBe("none");
    expect(rows[1].actionTypes).toEqual(["chorus"]);
    expect(rows[1].coloring.type).toBe("whole-line");
    expect(rows[2].actionTypes).toEqual([]);
    expect(rows[2].coloring.type).toBe("none");
  });

  it("still skips overlap lines when ouenPoint covers a main line", () => {
    const lines: LyricLine[] = [
      { start: 228.05, end: 234.6, text: "だから風に吹かれていこう" },
      { start: 232.91, end: 237.2, text: "(風に吹かれていこう)", overlap: true },
    ];
    const point: ResolvedOuenPoint = {
      start: 228.05,
      end: 234.6,
      actions: [{ type: "chorus" }],
    };
    const rows = buildOuenRows(lines, [point]) as ProjectedLineRow[];

    expect(rows[0].actionTypes).toEqual(["chorus"]);
    expect(rows[1].actionTypes).toEqual([]);
  });
});
