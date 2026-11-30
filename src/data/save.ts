import type { LyricLine, ResolvedOuenPoint } from "../types";

export async function saveSongData(
  songId: string,
  lyrics: readonly LyricLine[],
  lockedLines: readonly number[],
  ouenPoints?: readonly ResolvedOuenPoint[],
  expectedHash?: string,
): Promise<string | undefined> {
  const sortedLocked = Array.from(new Set(lockedLines)).sort((a, b) => a - b);
  const res = await fetch("/api/save-song-data", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      songId,
      lyrics,
      lockedLines: sortedLocked,
      ...(ouenPoints !== undefined ? { ouenPoints } : {}),
      ...(expectedHash !== undefined ? { expectedHash } : {}),
    }),
  });
  if (!res.ok) {
    let msg = `儲存失敗（HTTP ${res.status}）`;
    try {
      const data = (await res.json()) as { error?: string };
      if (data?.error) msg = data.error;
    } catch {
      // Ignore non-JSON error body
    }
    throw new Error(msg);
  }
  try {
    const data = (await res.json()) as { hash?: string };
    return data?.hash;
  } catch {
    return undefined;
  }
}
