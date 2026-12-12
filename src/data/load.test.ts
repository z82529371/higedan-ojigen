import { describe, expect, it, vi } from "vitest";
import { loadAppData, probeAllAudio, probeSongAudio, type LoadedSong } from "./load";

function okResponse(contentType: string, jsonData?: unknown): Response {
  return {
    ok: true,
    status: 200,
    headers: new Headers({ "content-type": contentType }),
    json: async () => jsonData,
  } as Response;
}

describe("load", () => {
  it("treats text/html SPA fallback as missing audio and falls back from .m4a to .mp3", async () => {
    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === "/audio/a.m4a") return okResponse("text/html; charset=utf-8");
      if (url === "/audio/a.mp3") return okResponse("audio/mpeg");
      return { ok: false, status: 404, headers: new Headers() } as Response;
    }) as unknown as typeof fetch;

    await expect(probeSongAudio("/audio/a.m4a", fetcher)).resolves.toEqual({
      audio: "/audio/a.mp3",
      audioMissing: false,
    });
    await expect(probeSongAudio("/audio/missing.m4a", fetcher)).resolves.toEqual({
      audio: "/audio/missing.m4a",
      audioMissing: true,
    });
  });

  it("loads and parses songs.json, gestures.json, and per-song files", async () => {
    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === "songs.json") {
        return okResponse("application/json", {
          songs: [{ id: "s1", title: "Song 1", data: "data/s1.json" }],
        });
      }
      if (url === "gestures.json") {
        return okResponse("application/json", { gestures: ["🙌"] });
      }
      if (url === "data/s1.json") {
        return okResponse("application/json", {
          id: "s1",
          title: "Song 1",
          audio: "/audio/s1.m4a",
          lyrics: [{ start: 0, end: 3, text: "hello" }],
          ouenPoints: [],
        });
      }
      return { ok: false, status: 404, headers: new Headers() } as Response;
    }) as unknown as typeof fetch;

    const appData = await loadAppData(fetcher);
    expect(appData.gestures).toEqual(["🙌"]);
    expect(appData.songs).toHaveLength(1);
    expect(appData.songs[0].song.id).toBe("s1");
  });

  it("throws a descriptive error when fetching JSON fails", async () => {
    const fetcher = vi.fn(async () => ({
      ok: false,
      status: 500,
      headers: new Headers(),
    })) as unknown as typeof fetch;

    await expect(loadAppData(fetcher)).rejects.toThrow("無法載入");
  });

  it("probes priority song first in batches and stops when cancelled", async () => {
    const songs: LoadedSong[] = Array.from({ length: 8 }, (_, i) => ({
      meta: { id: `s${i}`, title: `Song ${i}`, data: `data/s${i}.json` },
      song: {
        id: `s${i}`,
        title: `Song ${i}`,
        audio: `/audio/s${i}.m4a`,
        lyrics: [{ start: 0, end: 2, text: "a" }],
        ouenPoints: [],
      },
      audioMissing: false,
    }));

    const batches: string[][] = [];
    let cancelled = false;
    const fetcher = vi.fn(async () => okResponse("audio/mp4")) as unknown as typeof fetch;

    await probeAllAudio(
      songs,
      "s7",
      (results) => {
        batches.push(results.map((r) => r.id));
        cancelled = true;
      },
      () => cancelled,
      fetcher,
    );

    expect(batches).toHaveLength(1);
    expect(batches[0][0]).toBe("s7");
    expect(batches[0]).toHaveLength(6);
  });
});
