import { describe, expect, it } from "vitest";
import type { LoadedSong } from "./load";
import {
  computeDevStats,
  computeOuenStats,
  filterSongs,
  findNextPlayableSongId,
  getSongLockProgress,
  pickRandomSong,
  resolveSetlistNavigation,
} from "./setlist";

function makeSong(
  id: string,
  opts: {
    title?: string;
    alias?: string;
    audioMissing?: boolean;
    hasOuen?: boolean;
    totalLines?: number;
    lockedCount?: number;
  } = {},
): LoadedSong {
  const totalLines = opts.totalLines ?? 2;
  const lockedCount = opts.lockedCount ?? 0;
  return {
    meta: {
      id,
      title: opts.title ?? id,
      alias: opts.alias,
      data: `/data/${id}.json`,
    },
    song: {
      id,
      title: opts.title ?? id,
      audio: `/audio/${id}.m4a`,
      lyrics: Array.from({ length: totalLines }, (_, i) => ({
        start: i * 2,
        end: (i + 1) * 2,
        text: `line ${i}`,
      })),
      lockedLines: Array.from({ length: lockedCount }, (_, i) => i),
      ouenPoints: opts.hasOuen ? [{ start: 0, end: 2, actions: [{ type: "chorus" }] }] : [],
    },
    audioMissing: opts.audioMissing ?? false,
  };
}

describe("setlist", () => {
  const songs = [
    makeSong("a", { title: "Pretender", alias: "プリテンダー", hasOuen: true, totalLines: 4, lockedCount: 4 }),
    makeSong("b", { title: "宿命", alias: "Shukumei", audioMissing: true, totalLines: 4, lockedCount: 2 }),
    makeSong("c", { title: "Stand By You", hasOuen: true, totalLines: 0, lockedCount: 0 }),
  ];

  it("computes lock progress, ouen stats, and dev stats", () => {
    expect(getSongLockProgress(4, 2)).toEqual({ total: 4, locked: 2, pct: 50, isDone: false });
    expect(getSongLockProgress(0, 0)).toEqual({ total: 0, locked: 0, pct: 0, isDone: false });
    expect(computeOuenStats(songs).withOuen).toBe(2);
    expect(computeOuenStats(songs).playable.map((s) => s.meta.id)).toEqual(["a", "c"]);
    expect(computeDevStats(songs)).toEqual({ emptyCount: 1, doneCount: 1, wipCount: 1 });
  });

  it("filters songs in fan mode and dev mode", () => {
    expect(
      filterSongs(songs, { devMode: false, devFilter: "all", fanFilter: "my", mySetlistIds: ["b"] }).map(
        (s) => s.meta.id,
      ),
    ).toEqual(["b"]);
    expect(
      filterSongs(songs, { devMode: false, devFilter: "all", fanFilter: "ouen", mySetlistIds: [] }).map(
        (s) => s.meta.id,
      ),
    ).toEqual(["a", "c"]);
    expect(
      filterSongs(songs, { devMode: true, devFilter: "done", fanFilter: "all", mySetlistIds: [] }).map(
        (s) => s.meta.id,
      ),
    ).toEqual(["a"]);
  });

  it("picks from playable songs when available and falls back to all songs", () => {
    expect(pickRandomSong(songs, () => 0.99)?.meta.id).toBe("c");
    const allMissing = [makeSong("x", { audioMissing: true })];
    expect(pickRandomSong(allMissing, () => 0)?.meta.id).toBe("x");
    expect(pickRandomSong([])).toBeNull();
  });

  it("resolves my-setlist navigation and falls back to full setlist if selectedId is absent", () => {
    const navMy = resolveSetlistNavigation(songs, "b", ["a", "b"], true);
    expect(navMy.navSongs.map((s) => s.meta.id)).toEqual(["a", "b"]);
    expect(navMy.index).toBe(1);
    expect(navMy.prevId).toBe("a");
    expect(navMy.nextId).toBeNull();
    expect(navMy.nextPlayableId).toBe("a");

    const navFallback = resolveSetlistNavigation(songs, "c", ["a", "b"], true);
    expect(navFallback.navSongs.map((s) => s.meta.id)).toEqual(["a", "b", "c"]);
    expect(navFallback.index).toBe(2);
    expect(navFallback.prevId).toBe("b");
    expect(navFallback.nextId).toBeNull();
    expect(navFallback.nextPlayableId).toBe("a");
  });

  it("finds next playable song while skipping missing audio and wrapping around", () => {
    const songs = [
      makeSong("a", { audioMissing: false }),
      makeSong("b", { audioMissing: true }),
      makeSong("c", { audioMissing: false }),
    ];
    expect(findNextPlayableSongId(songs, "a")).toBe("c");
    expect(findNextPlayableSongId(songs, "c")).toBe("a");
    expect(findNextPlayableSongId([makeSong("x", { audioMissing: true })], "x")).toBeNull();
  });
});
