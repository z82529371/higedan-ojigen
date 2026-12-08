import { useCallback, useEffect, useRef, useState } from "react";
import type { LyricLine, ResolvedOuenPoint, Song } from "../types";
import {
  adjustLineEnd,
  insertLyricLine,
  mergeLyricLines,
  removeLyricLine,
  setLineEnd,
  setLineStart,
  splitLineCustom,
  toggleLock,
  toggleOverlap,
  updateLyricText,
  type AlignmentState,
} from "../lyrics/alignment";
import {
  addOuenWithLyrics,
  removeOuenWithLyrics,
  updateOuenPointTime,
  updateOuenWithLyrics,
  type OuenLyricSyncOptions,
} from "../lyrics/ouenEditor";
import { computeSongSnapshotHash, normalizeLockedLines } from "./snapshotHash";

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

export function useSongEditSession(
  song: Song,
  onSongUpdated?: OnSongUpdated,
  saveAdapter: SaveSongAdapter = saveSongData,
) {
  const [alignment, setAlignment] = useState<AlignmentState>(() => ({
    lyrics: song.lyrics,
    lockedLines: song.lockedLines ?? [],
  }));
  const [ouenPoints, setOuenPoints] = useState<ResolvedOuenPoint[]>(song.ouenPoints);
  const [saveError, setSaveError] = useState<string | null>(null);
  const expectedHashRef = useRef<string>(
    computeSongSnapshotHash(song.lyrics, song.lockedLines ?? [], song.ouenPoints),
  );

  useEffect(() => {
    setAlignment({
      lyrics: song.lyrics,
      lockedLines: song.lockedLines ?? [],
    });
    setOuenPoints(song.ouenPoints);
    setSaveError(null);
    expectedHashRef.current = computeSongSnapshotHash(
      song.lyrics,
      song.lockedLines ?? [],
      song.ouenPoints,
    );
  }, [song.id, song.lyrics, song.lockedLines, song.ouenPoints]);

  const persist = useCallback(
    (next: AlignmentState, nextOuen: readonly ResolvedOuenPoint[] = ouenPoints) => {
      onSongUpdated?.(song.id, next.lyrics, next.lockedLines, [...nextOuen]);
      saveAdapter(song.id, next.lyrics, next.lockedLines, nextOuen, expectedHashRef.current)
        .then((nextHash) => {
          expectedHashRef.current =
            nextHash ?? computeSongSnapshotHash(next.lyrics, next.lockedLines, nextOuen);
          setSaveError(null);
        })
        .catch((err: unknown) => {
          const msg = err instanceof Error ? err.message : String(err);
          console.error("Save error:", err);
          setSaveError(msg);
        });
    },
    [song.id, ouenPoints, onSongUpdated, saveAdapter],
  );

  const commitAlignment = useCallback(
    (next: AlignmentState) => {
      if (next === alignment) return;
      setAlignment(next);
      persist(next);
    },
    [alignment, persist],
  );

  const addOuen = useCallback(
    (point: ResolvedOuenPoint, options?: OuenLyricSyncOptions): string | null => {
      const res = addOuenWithLyrics(alignment, ouenPoints, point, options);
      if (!res.ok) return res.error;
      if (res.alignment !== alignment) setAlignment(res.alignment);
      setOuenPoints(res.ouenPoints);
      persist(res.alignment, res.ouenPoints);
      return null;
    },
    [alignment, ouenPoints, persist],
  );

  const removeOuen = useCallback(
    (start: number, end: number) => {
      const res = removeOuenWithLyrics(alignment, ouenPoints, start, end);
      if (res.alignment !== alignment) setAlignment(res.alignment);
      setOuenPoints(res.ouenPoints);
      persist(res.alignment, res.ouenPoints);
    },
    [alignment, ouenPoints, persist],
  );

  const updateOuen = useCallback(
    (
      oldStart: number,
      oldEnd: number,
      updated: ResolvedOuenPoint,
      options?: OuenLyricSyncOptions,
    ): string | null => {
      const res = updateOuenWithLyrics(alignment, ouenPoints, oldStart, oldEnd, updated, options);
      if (!res.ok) return res.error;
      if (res.alignment !== alignment) setAlignment(res.alignment);
      setOuenPoints(res.ouenPoints);
      persist(res.alignment, res.ouenPoints);
      return null;
    },
    [alignment, ouenPoints, persist],
  );

  const updateOuenTime = useCallback(
    (oldStart: number, oldEnd: number, newStart: number, newEnd: number): string | null => {
      const res = updateOuenPointTime(ouenPoints, oldStart, oldEnd, newStart, newEnd);
      if (!res.ok) return res.error;
      setOuenPoints(res.ouenPoints);
      persist(alignment, res.ouenPoints);
      return null;
    },
    [ouenPoints, alignment, persist],
  );

  const updateLyric = useCallback(
    (lineIndex: number, newText: string) => {
      commitAlignment(updateLyricText(alignment, lineIndex, newText));
    },
    [alignment, commitAlignment],
  );

  const toggleLineLock = useCallback(
    (lineIndex: number) => {
      commitAlignment(toggleLock(alignment, lineIndex));
    },
    [alignment, commitAlignment],
  );

  const toggleLineOverlap = useCallback(
    (lineIndex: number) => {
      commitAlignment(toggleOverlap(alignment, lineIndex));
    },
    [alignment, commitAlignment],
  );

  const splitLine = useCallback(
    (lineIndex: number, leftText: string, rightText: string, cutTime: number): string | null => {
      const next = splitLineCustom(alignment, lineIndex, leftText, rightText, cutTime);
      if (!next) {
        return "切分失敗：請確認兩行文字皆非空白，且切分時間在原句開始與結束之間（至少各留 0.1 秒）";
      }
      setAlignment(next);
      persist(next);
      return null;
    },
    [alignment, persist],
  );

  const mergeLines = useCallback(
    (lineIndex: number, mergedText: string): string | null => {
      const next = mergeLyricLines(alignment, lineIndex, mergedText);
      if (!next) {
        return "合併失敗：請確認兩行皆未鎖定、重疊屬性一致，且合併後文字非空白";
      }
      setAlignment(next);
      persist(next);
      return null;
    },
    [alignment, persist],
  );

  const insertLine = useCallback(
    (insertIndex: number, line: LyricLine, shrinkAdjacent?: boolean): string | null => {
      const next = insertLyricLine(
        alignment,
        insertIndex,
        line,
        shrinkAdjacent ? { shrinkAdjacent: true } : undefined,
      );
      if (!next) {
        return "新增失敗：請確認歌詞非空白、結束時間大於開始時間至少 0.1 秒，且未與前後主線歌詞重疊";
      }
      setAlignment(next);
      persist(next);
      return null;
    },
    [alignment, persist],
  );

  const deleteLine = useCallback(
    (lineIndex: number) => {
      const next = removeLyricLine(alignment, lineIndex);
      if (!next) return;
      setAlignment(next);
      persist(next);
    },
    [alignment, persist],
  );

  const adjustEnd = useCallback(
    (lineIndex: number, delta: number, duration: number) => {
      commitAlignment(adjustLineEnd(alignment, lineIndex, delta, duration));
    },
    [alignment, commitAlignment],
  );

  const setStart = useCallback(
    (lineIndex: number, targetStart: number) => {
      commitAlignment(setLineStart(alignment, lineIndex, targetStart));
    },
    [alignment, commitAlignment],
  );

  const setEnd = useCallback(
    (lineIndex: number, targetEnd: number, duration: number) => {
      commitAlignment(setLineEnd(alignment, lineIndex, targetEnd, duration));
    },
    [alignment, commitAlignment],
  );

  return {
    alignment,
    ouenPoints,
    saveError,
    addOuen,
    removeOuen,
    updateOuen,
    updateOuenTime,
    updateLyric,
    toggleLineLock,
    toggleLineOverlap,
    splitLine,
    mergeLines,
    insertLine,
    deleteLine,
    adjustEnd,
    setStart,
    setEnd,
  };
}
