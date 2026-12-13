// @vitest-environment jsdom
import { StrictMode, createElement, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { useAppSongs } from "./useAppSongs";
import type { AppData } from "./load";

const mockLoadAppData = vi.fn<() => Promise<AppData>>();
const mockProbeAllAudio = vi.fn();
const mockSaveSongsOrder = vi.fn<(ids: string[]) => Promise<void>>();

vi.mock("./load", () => ({
  loadAppData: () => mockLoadAppData(),
  probeAllAudio: (...args: unknown[]) => mockProbeAllAudio(...args),
}));

vi.mock("./save", () => ({
  saveSongsOrder: (ids: string[]) => mockSaveSongsOrder(ids),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("useAppSongs", () => {
  it("loads app data, merges probed audio results, and updates a single song immutably", async () => {
    mockLoadAppData.mockResolvedValue({
      songs: [
        {
          meta: { id: "pretender", title: "Pretender", data: "/data/pretender.json" },
          song: {
            id: "pretender",
            title: "Pretender",
            audio: "/audio/pretender.m4a",
            lyrics: [{ start: 0, end: 5, text: "line 1" }],
            ouenPoints: [],
          },
          audioMissing: false,
        },
      ],
      gestures: ["🙌"],
    });
    mockProbeAllAudio.mockImplementation(
      async (_songs, _priorityId, onBatch: (res: Array<{ id: string; audio: string; audioMissing: boolean }>) => void) => {
        onBatch([{ id: "pretender", audio: "/audio/pretender.mp3", audioMissing: false }]);
      },
    );

    const { result } = renderHook(() => useAppSongs("pretender"));

    await waitFor(() => expect(result.current.data).not.toBeNull());
    expect(result.current.error).toBeNull();
    expect(result.current.data?.songs[0].song.audio).toBe("/audio/pretender.mp3");

    act(() => {
      result.current.updateSong("pretender", [{ start: 0, end: 6, text: "updated" }], [0], []);
    });

    expect(result.current.data?.songs[0].song.lyrics[0].text).toBe("updated");
    expect(result.current.data?.songs[0].song.lockedLines).toEqual([0]);
  });

  it("captures load errors", async () => {
    mockLoadAppData.mockRejectedValue(new Error("network down"));
    const { result } = renderHook(() => useAppSongs(null));

    await waitFor(() => expect(result.current.error).toBe("network down"));
    expect(result.current.data).toBeNull();
  });

  it("reorders songs and calls saveSongsOrder once outside React state updaters", async () => {
    mockSaveSongsOrder.mockResolvedValue(undefined);
    mockLoadAppData.mockResolvedValue({
      songs: [
        {
          meta: { id: "a", title: "A", data: "/data/a.json" },
          song: { id: "a", title: "A", audio: "/audio/a.m4a", lyrics: [], ouenPoints: [] },
          audioMissing: false,
        },
        {
          meta: { id: "b", title: "B", data: "/data/b.json" },
          song: { id: "b", title: "B", audio: "/audio/b.m4a", lyrics: [], ouenPoints: [] },
          audioMissing: false,
        },
      ],
      gestures: [],
    });
    mockProbeAllAudio.mockResolvedValue(undefined);

    const wrapper = ({ children }: { children: ReactNode }) => createElement(StrictMode, null, children);
    const { result } = renderHook(() => useAppSongs(null), { wrapper });

    await waitFor(() => expect(result.current.data?.songs).toHaveLength(2));

    act(() => {
      result.current.moveSong("a", "down");
    });

    expect(result.current.data?.songs.map((s) => s.meta.id)).toEqual(["b", "a"]);
    expect(mockSaveSongsOrder).toHaveBeenCalledTimes(1);
    expect(mockSaveSongsOrder).toHaveBeenCalledWith(["b", "a"]);

    act(() => {
      result.current.reorderSong("a", "b");
    });

    expect(result.current.data?.songs.map((s) => s.meta.id)).toEqual(["a", "b"]);
    expect(mockSaveSongsOrder).toHaveBeenCalledTimes(2);
    expect(mockSaveSongsOrder).toHaveBeenLastCalledWith(["a", "b"]);
  });
});
