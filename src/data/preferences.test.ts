// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import {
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
    };
    savePreferences(prefs);
    expect(loadPreferences()).toEqual(prefs);
  });
});
