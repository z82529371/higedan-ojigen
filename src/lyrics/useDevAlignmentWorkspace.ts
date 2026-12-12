import { useCallback, useEffect, useMemo, useState } from "react";
import type { LyricLine, Song } from "../types";
import { useSongEditSession, type OnSongUpdated, type SaveSongAdapter } from "../data/save";
import { buildInsertLineContext } from "./alignment";
import type { OuenDraftRange } from "./useOuenEditor";
import { canHandleGlobalShortcut, currentLineIndex } from "../time/playback";
import type { LyricLineModalState } from "../components/LyricLineModal";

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
