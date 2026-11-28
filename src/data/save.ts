import type { LyricLine, ResolvedOuenPoint } from "../types";

export async function saveSongData(
  songId: string,
  lyrics: readonly LyricLine[],
  lockedLines: readonly number[],
  ouenPoints?: readonly ResolvedOuenPoint[],
): Promise<void> {
  const sortedLocked = Array.from(new Set(lockedLines)).sort((a, b) => a - b);
  await fetch("/api/save-song-data", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      songId,
      lyrics,
      lockedLines: sortedLocked,
      ...(ouenPoints !== undefined ? { ouenPoints } : {}),
    }),
  });
}
