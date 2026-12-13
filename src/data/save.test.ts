// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Song } from "../types";
import { useSongEditSession } from "../lyrics/useDevAlignmentWorkspace";
import { computeSongSnapshotHash } from "./snapshotHash";

const BASE_SONG: Song = {
  id: "test-song",
  title: "Test Song",
  audio: "/audio/test.m4a",
  lyrics: [{ start: 1, end: 5, text: "line one" }],
  lockedLines: [],
  ouenPoints: [],
};

describe("useSongEditSession", () => {
  it("tracks expectedHash across saves and notifies onSongUpdated", async () => {
    const onSongUpdated = vi.fn();
    const saveAdapter = vi.fn().mockResolvedValue("next-hash-1");

    const { result } = renderHook(() => useSongEditSession(BASE_SONG, onSongUpdated, saveAdapter));

    act(() => {
      result.current.toggleLineLock(0);
    });

    await act(async () => {
      await Promise.resolve();
    });

    const initialHash = computeSongSnapshotHash(BASE_SONG.lyrics, [], []);
    expect(saveAdapter).toHaveBeenCalledWith("test-song", BASE_SONG.lyrics, [0], [], initialHash);
    expect(onSongUpdated).toHaveBeenCalledWith("test-song", BASE_SONG.lyrics, [0], []);
    expect(result.current.saveError).toBeNull();

    act(() => {
      result.current.addOuen({ start: 1, end: 5, actions: [{ type: "chorus", text: "Hey" }] });
    });

    await act(async () => {
      await Promise.resolve();
    });

    expect(saveAdapter).toHaveBeenLastCalledWith(
      "test-song",
      BASE_SONG.lyrics,
      [0],
      [{ start: 1, end: 5, actions: [{ type: "chorus", text: "Hey" }] }],
      "next-hash-1",
    );
  });

  it("surfaces saveError when saveAdapter rejects (e.g. 409 conflict)", async () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const saveAdapter = vi.fn().mockRejectedValue(new Error("檔案已被外部修改（409）"));

    const { result } = renderHook(() => useSongEditSession(BASE_SONG, undefined, saveAdapter));

    act(() => {
      result.current.updateLyric(0, "updated line");
    });

    await act(async () => {
      await Promise.resolve();
    });

    expect(result.current.saveError).toBe("檔案已被外部修改（409）");
    consoleSpy.mockRestore();
  });

  it("does not overwrite expectedHash or clear saveError when onSongUpdated feeds props back", async () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    let rejectFirst!: (err: Error) => void;
    const saveAdapter = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise<string | undefined>((_resolve, reject) => {
            rejectFirst = reject;
          }),
      )
      .mockResolvedValueOnce("next-hash-2");

    const { result, rerender } = renderHook(
      ({ song }) =>
        useSongEditSession(
          song,
          (_id, lyrics, lockedLines, ouenPoints) => {
            rerender({ song: { ...song, lyrics, lockedLines, ouenPoints } });
          },
          saveAdapter,
        ),
      { initialProps: { song: BASE_SONG } },
    );

    const initialHash = computeSongSnapshotHash(BASE_SONG.lyrics, [], []);

    act(() => {
      result.current.toggleLineLock(0);
    });

    await act(async () => {
      rejectFirst(new Error("檔案已被外部修改（409）"));
      await Promise.resolve();
    });

    expect(result.current.saveError).toBe("檔案已被外部修改（409）");

    // Next save must still send the original server-known initialHash, not an optimistic client hash
    act(() => {
      result.current.toggleLineLock(0);
    });

    await act(async () => {
      await Promise.resolve();
    });

    expect(saveAdapter).toHaveBeenNthCalledWith(2, "test-song", BASE_SONG.lyrics, [], [], initialHash);
    expect(result.current.saveError).toBeNull();
    consoleSpy.mockRestore();
  });
});
