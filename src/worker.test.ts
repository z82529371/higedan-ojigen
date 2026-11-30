import { describe, expect, it } from "vitest";
import worker, { parseByteRange } from "./worker";

const BYTES = new Uint8Array(Array.from({ length: 1000 }, (_, i) => i % 256));

const createEnv = () => ({
  ASSETS: {
    fetch: async () =>
      new Response(BYTES, {
        headers: {
          "content-type": "audio/mp4",
          "content-length": String(BYTES.byteLength),
        },
      }),
  },
});

const audioRequest = (init?: RequestInit) =>
  new Request("https://example.com/audio/song.m4a", init);

const bodyOf = async (response: Response) =>
  new Uint8Array(await response.arrayBuffer());

describe("parseByteRange", () => {
  it("parses explicit, open-ended and suffix ranges", () => {
    expect(parseByteRange("bytes=0-99", 1000)).toEqual({ start: 0, end: 99 });
    expect(parseByteRange("bytes=900-", 1000)).toEqual({ start: 900, end: 999 });
    expect(parseByteRange("bytes=-100", 1000)).toEqual({ start: 900, end: 999 });
  });

  it("clamps an end past the representation", () => {
    expect(parseByteRange("bytes=990-5000", 1000)).toEqual({ start: 990, end: 999 });
  });

  it("treats a start past the representation as unsatisfiable", () => {
    expect(parseByteRange("bytes=1000-", 1000)).toBe("unsatisfiable");
    expect(parseByteRange("bytes=1000-1010", 1000)).toBe("unsatisfiable");
  });

  it("ignores missing, malformed, multi-range and inverted ranges", () => {
    expect(parseByteRange(null, 1000)).toBeNull();
    expect(parseByteRange("bytes=abc", 1000)).toBeNull();
    expect(parseByteRange("bytes=0-1,5-6", 1000)).toBeNull();
    expect(parseByteRange("bytes=10-5", 1000)).toBeNull();
  });

  it("treats every range of an empty representation as unsatisfiable", () => {
    expect(parseByteRange("bytes=0-", 0)).toBe("unsatisfiable");
    expect(parseByteRange("bytes=-10", 0)).toBe("unsatisfiable");
  });
});

describe("audio range worker", () => {
  it("answers a range request with 206 and only the requested bytes", async () => {
    const response = await worker.fetch(
      audioRequest({ headers: { range: "bytes=10-19" } }),
      createEnv(),
    );

    expect(response.status).toBe(206);
    expect(response.headers.get("accept-ranges")).toBe("bytes");
    expect(response.headers.get("content-range")).toBe("bytes 10-19/1000");
    expect(response.headers.get("content-length")).toBe("10");
    expect(response.headers.get("content-type")).toBe("audio/mp4");
    expect(Array.from(await bodyOf(response))).toEqual(
      Array.from(BYTES.slice(10, 20)),
    );
  });

  it("answers a suffix range with the tail of the file", async () => {
    const response = await worker.fetch(
      audioRequest({ headers: { range: "bytes=-5" } }),
      createEnv(),
    );

    expect(response.status).toBe(206);
    expect(response.headers.get("content-range")).toBe("bytes 995-999/1000");
    expect(Array.from(await bodyOf(response))).toEqual(
      Array.from(BYTES.slice(995)),
    );
  });

  it("returns 416 for a range that starts past the end", async () => {
    const response = await worker.fetch(
      audioRequest({ headers: { range: "bytes=2000-" } }),
      createEnv(),
    );

    expect(response.status).toBe(416);
    expect(response.headers.get("content-range")).toBe("bytes */1000");
  });

  it("returns the whole file with accept-ranges when no range is requested", async () => {
    const response = await worker.fetch(audioRequest(), createEnv());

    expect(response.status).toBe(200);
    expect(response.headers.get("accept-ranges")).toBe("bytes");
    expect(response.headers.get("content-length")).toBe("1000");
    expect((await bodyOf(response)).byteLength).toBe(1000);
  });

  it("answers HEAD probes without a body", async () => {
    const response = await worker.fetch(
      audioRequest({ method: "HEAD" }),
      createEnv(),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("accept-ranges")).toBe("bytes");
    expect((await bodyOf(response)).byteLength).toBe(0);
  });

  it("rejects methods other than GET and HEAD", async () => {
    const response = await worker.fetch(
      audioRequest({ method: "POST" }),
      createEnv(),
    );

    expect(response.status).toBe(405);
    expect(response.headers.get("allow")).toBe("GET, HEAD");
  });

  it("treats the SPA index.html fallback as a missing file", async () => {
    const htmlEnv = {
      ASSETS: {
        fetch: async () =>
          new Response("<!doctype html>", {
            headers: { "content-type": "text/html; charset=utf-8" },
          }),
      },
    };

    const get = await worker.fetch(
      audioRequest({ headers: { range: "bytes=0-1" } }),
      htmlEnv,
    );
    expect(get.status).toBe(404);

    const head = await worker.fetch(
      audioRequest({ method: "HEAD" }),
      htmlEnv,
    );
    expect(head.status).toBe(404);
  });
});
