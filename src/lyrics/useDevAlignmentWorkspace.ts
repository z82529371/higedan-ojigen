import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { LyricLine, ResolvedOuenPoint, Song } from "../types";
import { saveSongData, type OnSongUpdated, type SaveSongAdapter } from "../data/save";
import { computeSongSnapshotHash } from "../data/snapshotHash";
import {
  adjustLineEnd,
  type AdjustEndOptions,
  type AlignmentState,
  buildInsertLineContext,
  insertLyricLine,
  mergeLyricLines,
  removeLyricLine,
  setLineEnd,
  setLineStart,
  splitLineCustom,
  toggleLock,
  toggleOverlap,
  updateLyricText,
} from "./alignment";
import {
  addOuenWithLyrics,
  type OuenLyricSyncOptions,
  removeOuenWithLyrics,
  updateOuenPointTime,
  updateOuenWithLyrics,
} from "./ouenEditor";
import type { OuenDraftRange } from "./useOuenEditor";
import { canHandleGlobalShortcut, currentLineIndex } from "../time/playback";
import type { LyricLineModalState } from "../components/LyricLineModal";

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
  const lastSelfUpdateRef = useRef<{
    songId: string;
    lyrics: LyricLine[];
    lockedLines: number[];
    ouenPoints: ResolvedOuenPoint[];
  } | null>(null);

  useEffect(() => {
    const selfUpdate = lastSelfUpdateRef.current;
    if (
      selfUpdate &&
      selfUpdate.songId === song.id &&
      selfUpdate.lyrics === song.lyrics &&
      selfUpdate.lockedLines === (song.lockedLines ?? []) &&
      selfUpdate.ouenPoints === song.ouenPoints
    ) {
      return;
    }
    lastSelfUpdateRef.current = null;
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
      const nextOuenCopy = [...nextOuen];
      lastSelfUpdateRef.current = {
        songId: song.id,
        lyrics: next.lyrics,
        lockedLines: next.lockedLines,
        ouenPoints: nextOuenCopy,
      };
      onSongUpdated?.(song.id, next.lyrics, next.lockedLines, nextOuenCopy);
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
      const result = splitLineCustom(alignment, lineIndex, leftText, rightText, cutTime);
      if (!result.ok) return result.error;
      commitAlignment(result.state);
      return null;
    },
    [alignment, commitAlignment],
  );

  const mergeLines = useCallback(
    (lineIndex: number, mergedText: string): string | null => {
      const result = mergeLyricLines(alignment, lineIndex, mergedText);
      if (!result.ok) return result.error;
      commitAlignment(result.state);
      return null;
    },
    [alignment, commitAlignment],
  );

  const insertLine = useCallback(
    (insertIndex: number, line: LyricLine): string | null => {
      const result = insertLyricLine(alignment, insertIndex, line, { shrinkAdjacent: true });
      if (!result.ok) return result.error;
      commitAlignment(result.state);
      return null;
    },
    [alignment, commitAlignment],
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
    (lineIndex: number, delta: number, duration: number, options?: AdjustEndOptions) => {
      commitAlignment(adjustLineEnd(alignment, lineIndex, delta, duration, options));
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
    (lineIndex: number, targetEnd: number, duration: number, options?: AdjustEndOptions) => {
      commitAlignment(setLineEnd(alignment, lineIndex, targetEnd, duration, options));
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

interface UseDevAlignmentWorkspaceOptions {
  devMode: boolean;
  song: Song;
  currentTime: number;
  duration: number;
  getExactTime: () => number;
  seekTo: (time: number) => void;
  onSongUpdated?: OnSongUpdated;
  saveAdapter?: SaveSongAdapter;
}

/**
 * Owns all dev-alignment editing state: song edit session, lyric modals,
 * ouen editor drawer/draft range, and dev keyboard shortcuts (E, L, [, ]).
 */
export function useDevAlignmentWorkspace({
  devMode,
  song,
  currentTime,
  duration,
  getExactTime,
  seekTo,
  onSongUpdated,
  saveAdapter,
}: UseDevAlignmentWorkspaceOptions) {
  const [draftOuenRange, setDraftOuenRange] = useState<OuenDraftRange | null>(null);
  const [ouenEditorOpen, setOuenEditorOpen] = useState(false);
  const [lyricModal, setLyricModal] = useState<LyricLineModalState | null>(null);
  const [preserveFollowingDurations, setPreserveFollowingDurations] = useState(false);

  const session = useSongEditSession(song, onSongUpdated, saveAdapter);
  const {
    alignment,
    ouenPoints,
    saveError,
    updateLyric,
    toggleLineLock,
    adjustEnd,
    setStart,
    setEnd,
  } = session;

  // Reset active editor/modal state only when switching to a different song,
  // not when persist() propagates edits back through props.
  useEffect(() => {
    setDraftOuenRange(null);
    setOuenEditorOpen(false);
    setLyricModal(null);
  }, [song.id]);

  const lockedSet = useMemo(() => new Set(alignment.lockedLines), [alignment.lockedLines]);
  const currentIndex = useMemo(
    () => currentLineIndex(currentTime, alignment.lyrics),
    [currentTime, alignment.lyrics],
  );

  const openOuenEditor = useCallback(() => {
    setDraftOuenRange(null);
    setOuenEditorOpen(true);
  }, []);

  const closeOuenEditor = useCallback(() => {
    setOuenEditorOpen(false);
  }, []);

  const seekAndCloseOuenEditor = useCallback(
    (time: number) => {
      seekTo(time);
      setOuenEditorOpen(false);
    },
    [seekTo],
  );

  const quickAddOuenForLine = useCallback(
    (lineIndex: number) => {
      const line = alignment.lyrics[lineIndex];
      if (!line) return;
      setDraftOuenRange({ start: line.start, end: line.end, lineIndex, text: line.text });
      setOuenEditorOpen(true);
    },
    [alignment.lyrics],
  );

  const updateLyricText = useCallback(
    (lineIndex: number, newText: string) => {
      const trimmed = newText.trim();
      if (!trimmed || !alignment.lyrics[lineIndex]) return;
      updateLyric(lineIndex, trimmed);
      setDraftOuenRange((prev) =>
        prev && prev.lineIndex === lineIndex ? { ...prev, text: trimmed } : prev,
      );
    },
    [alignment.lyrics, updateLyric],
  );

  const openEditModal = useCallback(
    (lineIndex: number) => {
      const line = alignment.lyrics[lineIndex];
      if (line) setLyricModal({ mode: "edit", lineIndex, line });
    },
    [alignment.lyrics],
  );

  const confirmEdit = useCallback(
    (lineIndex: number, newText: string): string | null => {
      const trimmed = newText.trim();
      if (!trimmed) return "請輸入歌詞內容";
      updateLyricText(lineIndex, trimmed);
      return null;
    },
    [updateLyricText],
  );

  const openSplitModal = useCallback(
    (lineIndex: number) => {
      const line = alignment.lyrics[lineIndex];
      if (line) setLyricModal({ mode: "split", lineIndex, line });
    },
    [alignment.lyrics],
  );

  const openMergeModal = useCallback(
    (lineIndex: number) => {
      const firstLine = alignment.lyrics[lineIndex];
      const secondLine = alignment.lyrics[lineIndex + 1];
      if (firstLine && secondLine) {
        setLyricModal({ mode: "merge", lineIndex, firstLine, secondLine });
      }
    },
    [alignment.lyrics],
  );

  const openInsertModal = useCallback(
    (anchorIndex: number, defaultPosition: "before" | "after" = "after") => {
      const context = buildInsertLineContext(alignment, anchorIndex, defaultPosition);
      if (context) {
        setLyricModal({ mode: "insert", ...context });
      }
    },
    [alignment],
  );

  const requestRemoveLine = useCallback(
    (lineIndex: number) => {
      const target = alignment.lyrics[lineIndex];
      if (target) setLyricModal({ mode: "confirm-delete", lineIndex, line: target });
    },
    [alignment.lyrics],
  );

  const adjustLineTime = useCallback(
    (idx: number, delta: number) =>
      adjustEnd(idx, delta, duration, { preserveFollowingDurations }),
    [adjustEnd, duration, preserveFollowingDurations],
  );

  const setLineStart = useCallback(
    (idx: number, targetStart: number) => setStart(idx, targetStart),
    [setStart],
  );

  const setLineEnd = useCallback(
    (idx: number, targetEnd: number) =>
      setEnd(idx, targetEnd, duration, { preserveFollowingDurations }),
    [setEnd, duration, preserveFollowingDurations],
  );

  const togglePreserveFollowingDurations = useCallback(() => {
    setPreserveFollowingDurations((prev) => !prev);
  }, []);

  useEffect(() => {
    if (!devMode) return;
    const onDevKeyDown = (e: KeyboardEvent) => {
      if (!canHandleGlobalShortcut(e, { allowRepeat: true })) return;
      if (currentIndex === null) return;

      const key = e.key.toLowerCase();
      if (key === "e") {
        e.preventDefault();
        setLineEnd(currentIndex, getExactTime());
      } else if (key === "l") {
        e.preventDefault();
        toggleLineLock(currentIndex);
      } else if (e.key === "[") {
        e.preventDefault();
        adjustLineTime(currentIndex, -0.1);
      } else if (e.key === "]") {
        e.preventDefault();
        adjustLineTime(currentIndex, 0.1);
      }
    };
    window.addEventListener("keydown", onDevKeyDown);
    return () => window.removeEventListener("keydown", onDevKeyDown);
  }, [devMode, currentIndex, getExactTime, setLineEnd, toggleLineLock, adjustLineTime]);

  return {
    lyrics: alignment.lyrics as LyricLine[],
    currentIndex,
    lockedSet,
    ouenPoints,
    saveError,
    draftOuenRange,
    ouenEditorOpen,
    lyricModal,
    closeLyricModal: useCallback(() => setLyricModal(null), []),
    openOuenEditor,
    closeOuenEditor,
    seekAndCloseOuenEditor,
    quickAddOuenForLine,
    updateLyricText,
    openEditModal,
    confirmEdit,
    openSplitModal,
    openMergeModal,
    openInsertModal,
    requestRemoveLine,
    adjustLineTime,
    setLineStart,
    setLineEnd,
    preserveFollowingDurations,
    togglePreserveFollowingDurations,
    addOuen: session.addOuen,
    removeOuen: session.removeOuen,
    updateOuen: session.updateOuen,
    updateOuenTime: session.updateOuenTime,
    toggleLineLock: session.toggleLineLock,
    toggleLineOverlap: session.toggleLineOverlap,
    splitLine: session.splitLine,
    mergeLines: session.mergeLines,
    insertLine: session.insertLine,
    deleteLine: session.deleteLine,
  };
}

export type DevAlignmentWorkspace = ReturnType<typeof useDevAlignmentWorkspace>;
