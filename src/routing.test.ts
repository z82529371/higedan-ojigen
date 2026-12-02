import { describe, expect, it } from "vitest";
import { buildSongHash, parseDevMode, parseSongIdFromHash } from "./routing";

describe("parseSongIdFromHash", () => {
  it("extracts song id and ignores query parameters", () => {
    expect(parseSongIdFromHash("#/song/pretender")).toBe("pretender");
    expect(parseSongIdFromHash("#/song/pretender?dev=1")).toBe("pretender");
    expect(parseSongIdFromHash("#/song/i%20love")).toBe("i love");
  });

  it("returns null for root or malformed hash", () => {
    expect(parseSongIdFromHash("#/")).toBeNull();
    expect(parseSongIdFromHash("")).toBeNull();
    expect(parseSongIdFromHash("#/song/%E0%A4%A")).toBeNull();
  });
});

describe("parseDevMode", () => {
  it("detects ?dev=1 from either search or hash query", () => {
    expect(parseDevMode("?dev=1", "#/song/pretender")).toBe(true);
    expect(parseDevMode("", "#/song/pretender?dev=1")).toBe(true);
    expect(parseDevMode("?dev=0", "#/song/pretender")).toBe(false);
    expect(parseDevMode("", "#/")).toBe(false);
  });

  it("always returns false when not in dev environment", () => {
    expect(parseDevMode("?dev=1", "#/song/pretender", false)).toBe(false);
    expect(parseDevMode("", "#/song/pretender?dev=1", false)).toBe(false);
  });
});

describe("buildSongHash", () => {
  it("builds root or song hash", () => {
    expect(buildSongHash(null)).toBe("#/");
    expect(buildSongHash("shukumei")).toBe("#/song/shukumei");
  });
});
