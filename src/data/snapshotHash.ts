import type { LyricLine, ResolvedOuenPoint } from "../types";

export function computeSongSnapshotHash(
  lyrics: readonly LyricLine[],
  lockedLines: readonly number[],
  ouenPoints: readonly ResolvedOuenPoint[],
): string {
  const sortedLocked = Array.from(new Set(lockedLines)).sort((a, b) => a - b);
  const payload = JSON.stringify({ lyrics, lockedLines: sortedLocked, ouenPoints });
  let hash = 0x811c9dc5;
  for (let i = 0; i < payload.length; i++) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}
