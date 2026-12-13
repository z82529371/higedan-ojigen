import type { LyricLine, ResolvedOuenPoint } from "../types";
import { normalizeLockedLines } from "./snapshotHash";

export type SaveSongAdapter = (
  songId: string,
  lyrics: readonly LyricLine[],
  lockedLines: readonly number[],
  ouenPoints?: readonly ResolvedOuenPoint[],
  expectedHash?: string,
) => Promise<string | undefined>;

export type OnSongUpdated = (
  songId: string,
  lyrics: LyricLine[],
  lockedLines: number[],
  ouenPoints: ResolvedOuenPoint[],
) => void;

export async function saveSongData(
  songId: string,
  lyrics: readonly LyricLine[],
  lockedLines: readonly number[],
  ouenPoints?: readonly ResolvedOuenPoint[],
  expectedHash?: string,
): Promise<string | undefined> {
  const sortedLocked = normalizeLockedLines(lockedLines);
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

export async function saveSongsOrder(order: readonly string[]): Promise<void> {
  const res = await fetch("/api/save-songs-order", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ order }),
  });
  if (!res.ok) {
    let msg = `儲存歌單順序失敗（HTTP ${res.status}）`;
    try {
      const data = (await res.json()) as { error?: string };
      if (data?.error) msg = data.error;
    } catch {
      // Ignore non-JSON error body
    }
    throw new Error(msg);
  }
}
