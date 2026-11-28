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
});
