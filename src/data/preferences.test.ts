// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import {
  cycleRepeatMode,
  DEFAULT_PREFERENCES,
  loadPreferences,
  savePreferences,
  toggleMySetlistId,
} from "./preferences";

describe("preferences", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("toggles my-setlist ids cleanly", () => {
    let prefs = { ...DEFAULT_PREFERENCES };
    prefs = toggleMySetlistId(prefs, "pretender");
    prefs = toggleMySetlistId(prefs, "tattoo");
    expect(prefs.mySetlistIds).toEqual(["pretender", "tattoo"]);
    prefs = toggleMySetlistId(prefs, "pretender");
    expect(prefs.mySetlistIds).toEqual(["tattoo"]);
  });

  it("persists and loads preferences", () => {
    const prefs = {
      mySetlistIds: ["tattoo", "pretender"],
      hasSeenGuide: true,
      repeatMode: "song-loop" as const,
    };
    savePreferences(prefs);
    expect(loadPreferences()).toEqual(prefs);
  });

  it("cycles repeat modes and falls back to list-loop for invalid stored values", () => {
    expect(cycleRepeatMode("list-loop")).toBe("song-loop");
    expect(cycleRepeatMode("song-loop")).toBe("stop");
    expect(cycleRepeatMode("stop")).toBe("list-loop");

    window.localStorage.setItem("higedan-ojigen:prefs:v1", JSON.stringify({ repeatMode: "invalid" }));
    expect(loadPreferences().repeatMode).toBe("list-loop");
  });
});
