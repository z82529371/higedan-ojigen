// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, renderHook } from "@testing-library/react";
import { useDevAlignmentWorkspace } from "./useDevAlignmentWorkspace";
import type { Song } from "../types";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function makeSong(overrides: Partial<Song> = {}): Song {
  return {
    id: "test-song",
    title: "Test Song",
    audio: "/audio/test.m4a",
    lyrics: [
      { start: 0, end: 4, text: "line 1" },
      { start: 4, end: 8, text: "line 2" },
    ],
    ouenPoints: [],
    lockedLines: [],
    ...overrides,
  };
}

describe("useDevAlignmentWorkspace", () => {
  it("preserves active draftOuenRange and ouenEditorOpen when song lyrics update for the same song", () => {
    const initialSong = makeSong();
    const { result, rerender } = renderHook(
      ({ song }) =>
        useDevAlignmentWorkspace({
          devMode: true,
          song,
          currentTime: 2.5,
          duration: 120,
          getExactTime: () => 2.5,
          seekTo: vi.fn(),
          saveAdapter: vi.fn().mockResolvedValue("h1"),
        }),
      { initialProps: { song: initialSong } },
    );

    act(() => {
      result.current.quickAddOuenForLine(0);
    });
    expect(result.current.ouenEditorOpen).toBe(true);
    expect(result.current.draftOuenRange).toEqual({
      start: 0,
      end: 4,
      lineIndex: 0,
      text: "line 1",
    });

    // Simulate persist() -> onSongUpdated feeding new lyrics array back for same song.id
    rerender({
      song: makeSong({
        lyrics: [
          { start: 0, end: 4, text: "line 1 edited" },
          { start: 4, end: 8, text: "line 2" },
        ],
      }),
    });

    expect(result.current.ouenEditorOpen).toBe(true);
    expect(result.current.draftOuenRange).not.toBeNull();

    // Switching to a different song.id resets modal/editor state
    rerender({ song: makeSong({ id: "other-song" }) });
    expect(result.current.ouenEditorOpen).toBe(false);
    expect(result.current.draftOuenRange).toBeNull();
  });

  it("handles dev shortcuts (L, ]) when devMode is true and ignores input elements", () => {
    const onSongUpdated = vi.fn();
    const song = makeSong();
    const saveAdapter = vi.fn().mockResolvedValue("h1");
    const seekTo = vi.fn();
    const { result } = renderHook(() =>
      useDevAlignmentWorkspace({
        devMode: true,
        song,
        currentTime: 2.5,
        duration: 120,
        getExactTime: () => 2.5,
        seekTo,
        onSongUpdated,
        saveAdapter,
      }),
    );

    act(() => {
      fireEvent.keyDown(window, { key: "]" });
    });
    expect(result.current.lyrics[0].end).toBe(4.1);

    const input = document.createElement("input");
    document.body.appendChild(input);
    act(() => {
      fireEvent.keyDown(input, { key: "l" });
    });
    expect(result.current.lockedSet.has(0)).toBe(false);
    document.body.removeChild(input);

    act(() => {
      fireEvent.keyDown(window, { key: "l" });
    });
    expect(result.current.lockedSet.has(0)).toBe(true);
  });
});
