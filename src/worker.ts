interface WorkerEnv {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

export type ByteRange = { start: number; end: number };

const AUDIO_CACHE_CONTROL = "public, max-age=3600";

export function isHtmlFallback(response: Pick<Response, "headers">): boolean {
  return (response.headers.get("content-type") ?? "").startsWith("text/html");
}

/**
 * Parses a single `Range: bytes=...` header.
 * Returns null when the header should be ignored (missing, malformed or multi-range),
 * and "unsatisfiable" when the requested range lies outside the representation.
 */
export function parseByteRange(
  header: string | null,
  size: number,
): ByteRange | "unsatisfiable" | null {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match) return null;

  const [, rawStart, rawEnd] = match;
  if (!rawStart && !rawEnd) return null;
  if (size === 0) return "unsatisfiable";

  if (!rawStart) {
    const suffixLength = Number(rawEnd);
    if (suffixLength === 0) return "unsatisfiable";
    return { start: Math.max(0, size - suffixLength), end: size - 1 };
  }

  const start = Number(rawStart);
  if (start >= size) return "unsatisfiable";

  if (!rawEnd) return { start, end: size - 1 };

  const end = Number(rawEnd);
  if (end < start) return null;
  return { start, end: Math.min(end, size - 1) };
}

async function serveAsset(request: Request, env: WorkerEnv): Promise<Response> {
  // Ask the assets binding for the whole file. Forwarding the client's Range or
  // conditional headers would return a body we cannot slice.
  const asset = await env.ASSETS.fetch(new Request(request.url));
  if (!asset.ok || isHtmlFallback(asset)) {
    // The SPA fallback answers missing files with index.html; never slice that.
    return new Response(null, { status: 404 });
  }

  const body = await asset.arrayBuffer();
  const size = body.byteLength;
  const headers = new Headers(asset.headers);
  headers.set("accept-ranges", "bytes");
  headers.set("cache-control", AUDIO_CACHE_CONTROL);
  // The bytes are already decoded, so the original encoding no longer applies.
  headers.delete("content-encoding");

  const range = parseByteRange(request.headers.get("range"), size);
  if (range === "unsatisfiable") {
    headers.set("content-range", `bytes */${size}`);
    headers.set("content-length", "0");
    return new Response(null, { status: 416, headers });
  }

  if (!range) {
    headers.set("content-length", String(size));
    return new Response(body, { status: 200, headers });
  }

  headers.set("content-range", `bytes ${range.start}-${range.end}/${size}`);
  headers.set("content-length", String(range.end - range.start + 1));
  return new Response(body.slice(range.start, range.end + 1), { status: 206, headers });
}

/**
 * Cloudflare Workers static assets answer Range requests with the whole file and
 * a 200, which leaves HTMLAudioElement unable to seek (`seekable` stays [0, 0]).
 * Only `/audio/*` is routed here, so every other request stays on the free,
 * unlimited static asset path.
 */
export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response(null, { status: 405, headers: { allow: "GET, HEAD" } });
    }

    // Availability probes only need headers; skip buffering the whole file.
    if (request.method === "HEAD" && !request.headers.has("range")) {
      const head = await env.ASSETS.fetch(new Request(request.url, { method: "HEAD" }));
      if (!head.ok || isHtmlFallback(head)) return new Response(null, { status: 404 });
      const headers = new Headers(head.headers);
      headers.set("accept-ranges", "bytes");
      return new Response(null, { status: head.status, headers });
    }

    const response = await serveAsset(request, env);
    if (request.method !== "HEAD") return response;
    return new Response(null, { status: response.status, headers: response.headers });
  },
};
