// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import {
  DEFAULT_PREFERENCES,
  loadPreferences,
  moveMySetlistId,
  resolveOrderedSongs,
  savePreferences,
  toggleMySetlistId,
  togglePracticedId,
  type UserPreferences,
} from "./preferences";

describe("preferences", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("toggles practiced and my-setlist ids cleanly", () => {
    let prefs = { ...DEFAULT_PREFERENCES };
    prefs = togglePracticedId(prefs, "pretender");
    expect(prefs.practicedIds).toEqual(["pretender"]);
    prefs = togglePracticedId(prefs, "pretender");
    expect(prefs.practicedIds).toEqual([]);

    prefs = toggleMySetlistId(prefs, "pretender");
    prefs = toggleMySetlistId(prefs, "tattoo");
    expect(prefs.mySetlistIds).toEqual(["pretender", "tattoo"]);
  });

  it("moves songs inside mySetlistIds and resets mode when emptied", () => {
    let prefs: UserPreferences = {
      practicedIds: [],
      mySetlistIds: ["a", "b", "c"],
      activeSetlistMode: "my",
      hasSeenGuide: false,
    };
    prefs = moveMySetlistId(prefs, "b", -1);
    expect(prefs.mySetlistIds).toEqual(["b", "a", "c"]);

    prefs = toggleMySetlistId(prefs, "b");
    prefs = toggleMySetlistId(prefs, "a");
    prefs = toggleMySetlistId(prefs, "c");
    expect(prefs.activeSetlistMode).toBe("default");
  });

  it("persists and resolves ordered songs", () => {
    const prefs = {
      practicedIds: ["tattoo"],
      mySetlistIds: ["tattoo", "pretender"],
      activeSetlistMode: "my" as const,
      hasSeenGuide: true,
    };
    savePreferences(prefs);
    expect(loadPreferences()).toEqual(prefs);

    const songs = [
      { meta: { id: "pretender" } },
      { meta: { id: "tattoo" } },
      { meta: { id: "stand-by-you" } },
    ];
    expect(resolveOrderedSongs(songs, prefs).map((s) => s.meta.id)).toEqual([
      "tattoo",
      "pretender",
    ]);
  });
});
