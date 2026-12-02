import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { LyricLine, ResolvedOuenPoint, SetlistEntry, Song, SongMeta } from "../types";
import { saveSongData } from "../data/save";
import { computeSongSnapshotHash } from "../data/snapshotHash";
import {
  adjustLineEnd,
  insertLyricLine,
  mergeLyricLines,
  removeLyricLine,
  setLineEnd,
  setLineStart,
  splitLineCustom,
  toggleLock,
  type AlignmentState,
} from "../lyrics/alignment";
import {
  addOuenPoint,
  applyOuenLyricUpdates,
  extractEchoParts,
  removeOuenPoint,
  stripEchoesFromAlignment,
  updateOuenPoint,
  updateOuenPointTime,
} from "../lyrics/ouenEditor";
import {
  findNextOuenTarget,
  findPrevOuenTarget,
  findTargetOuenIndex,
  getOuenLoopBounds,
} from "../lyrics/ouenPractice";
import { activeLineIndices, currentLineIndex, shouldHandlePlaybackShortcut, useAudioPlayer } from "../time/playback";
import { Controls } from "./Controls";
import { LyricLineModal, type LyricLineModalState } from "./LyricLineModal";
import { LyricsArea } from "./LyricsArea";
import { OuenEditorPanel } from "./OuenEditorPanel";
import { SetlistDrawer } from "./SetlistDrawer";

interface PlayerProps {
  song: Song;
  meta: SongMeta;
  gestures: string[];
  devMode: boolean;
  onToggleDevMode: () => void;
  audioMissing: boolean;
  songList: SetlistEntry[];
  isPracticed?: boolean;
  inMySetlist?: boolean;
  onTogglePracticed?: () => void;
  onToggleMySetlist?: () => void;
  onOpenGuide?: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  onSelectSong: (id: string) => void;
  onBack: () => void;
}

export function Player({
  song,
  meta,
  gestures,
  devMode,
  onToggleDevMode,
  audioMissing,
  songList,
  isPracticed = false,
  inMySetlist = false,
  onTogglePracticed,
  onToggleMySetlist,
  onOpenGuide,
  onPrev,
  onNext,
  onSelectSong,
  onBack,
}: PlayerProps) {
  const [localAudio, setLocalAudio] = useState<{ url: string; name: string } | null>(null);
  const [isDraggingAudio, setIsDraggingAudio] = useState(false);
  const localAudioInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const url = localAudio?.url;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [localAudio?.url]);

  const effectiveAudioMissing = audioMissing && !localAudio;

  const {
    isPlaying,
    currentTime,
    duration,
    speed,
    setSpeed,
    seekTo,
    togglePlay,
    seekBy,
    replay,
    getExactTime,
  } = useAudioPlayer(localAudio?.url ?? song.audio);

  const [setlistOpen, setSetlistOpen] = useState(false);
  const [loopOuenIndex, setLoopOuenIndex] = useState<number | null>(null);

  const [alignment, setAlignment] = useState<AlignmentState>(() => ({
    lyrics: song.lyrics,
    lockedLines: song.lockedLines ?? [],
  }));
  const [ouenPoints, setOuenPoints] = useState<ResolvedOuenPoint[]>(song.ouenPoints);
  const [draftOuenRange, setDraftOuenRange] = useState<{
    start: number;
    end: number;
    lineIndex?: number;
    text?: string;
  } | null>(null);
  const [ouenEditorOpen, setOuenEditorOpen] = useState(false);
  const [lyricModal, setLyricModal] = useState<LyricLineModalState | null>(null);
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
    setDraftOuenRange(null);
    setOuenEditorOpen(false);
    setLyricModal(null);
    setSaveError(null);
    expectedHashRef.current = computeSongSnapshotHash(
      song.lyrics,
      song.lockedLines ?? [],
      song.ouenPoints,
    );
  }, [song.lyrics, song.lockedLines, song.ouenPoints]);

  const lockedSet = useMemo(() => new Set(alignment.lockedLines), [alignment.lockedLines]);
  const currentIndex = useMemo(
    () => currentLineIndex(currentTime, alignment.lyrics),
    [currentTime, alignment.lyrics],
  );
  const activeIndices = useMemo(
    () => activeLineIndices(currentTime, alignment.lyrics),
    [currentTime, alignment.lyrics],
  );

  useEffect(() => {
    if (loopOuenIndex === null || !isPlaying) return;
    const point = ouenPoints[loopOuenIndex];
    if (!point) {
      setLoopOuenIndex(null);
      return;
    }
    const bounds = getOuenLoopBounds(point);
    if (currentTime >= bounds.end) {
      seekTo(bounds.start);
    }
  }, [loopOuenIndex, isPlaying, currentTime, ouenPoints, seekTo]);

  const handlePrevOuen = useCallback(() => {
    const target = findPrevOuenTarget(ouenPoints, currentTime);
    if (target !== null) {
      setLoopOuenIndex(null);
      seekTo(target);
    }
  }, [ouenPoints, currentTime, seekTo]);

  const handleNextOuen = useCallback(() => {
    const target = findNextOuenTarget(ouenPoints, currentTime);
    if (target !== null) {
      setLoopOuenIndex(null);
      seekTo(target);
    }
  }, [ouenPoints, currentTime, seekTo]);

  const handleToggleLoopOuen = useCallback(() => {
    if (loopOuenIndex !== null) {
      setLoopOuenIndex(null);
      return;
    }
    const idx = findTargetOuenIndex(ouenPoints, currentTime);
    if (idx === null) return;
    setLoopOuenIndex(idx);
    const bounds = getOuenLoopBounds(ouenPoints[idx]);
    if (currentTime < bounds.start || currentTime >= bounds.end) {
      seekTo(bounds.start);
    }
  }, [loopOuenIndex, ouenPoints, currentTime, seekTo]);

  const activeOuenNumber = useMemo(() => {
    if (loopOuenIndex !== null && ouenPoints[loopOuenIndex]) {
      return loopOuenIndex + 1;
    }
    const idx = findTargetOuenIndex(ouenPoints, currentTime);
    return idx !== null ? idx + 1 : null;
  }, [loopOuenIndex, ouenPoints, currentTime]);

  const handleLocalAudioFile = useCallback((file: File | null | undefined) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setLocalAudio({ url, name: file.name });
  }, []);

  const persist = useCallback(
    (next: AlignmentState, nextOuen: readonly ResolvedOuenPoint[] = ouenPoints) => {
      saveSongData(song.id, next.lyrics, next.lockedLines, nextOuen, expectedHashRef.current)
        .then((nextHash) => {
          if (nextHash) {
            expectedHashRef.current = nextHash;
          } else {
            expectedHashRef.current = computeSongSnapshotHash(next.lyrics, next.lockedLines, nextOuen);
          }
          setSaveError(null);
        })
        .catch((err: unknown) => {
          const msg = err instanceof Error ? err.message : String(err);
          console.error("Save error:", err);
          setSaveError(msg);
        });
    },
    [song.id, ouenPoints],
  );

  const handleAddOuen = useCallback(
    (
      point: ResolvedOuenPoint,
      appendToLyric?: boolean,
      editedLyric?: { lineIndex: number; text: string },
      appendClapToLyric?: boolean,
    ): string | null => {
      const res = addOuenPoint(ouenPoints, point);
      if (!res.ok) return res.error;

      const nextAlignment = applyOuenLyricUpdates(alignment, point, editedLyric, appendToLyric, appendClapToLyric);
      if (nextAlignment !== alignment) {
        setAlignment(nextAlignment);
      }
      setOuenPoints(res.ouenPoints);
      persist(nextAlignment, res.ouenPoints);
      return null;
    },
    [ouenPoints, alignment, persist],
  );

  const handleRemoveOuen = useCallback(
    (start: number, end: number) => {
      const removed = ouenPoints.find((p) => p.start === start && p.end === end);
      const next = removeOuenPoint(ouenPoints, start, end);
      setOuenPoints(next);

      const nextAlignment = removed
        ? stripEchoesFromAlignment(alignment, removed, extractEchoParts(removed))
        : alignment;
      if (nextAlignment !== alignment) {
        setAlignment(nextAlignment);
      }

      persist(nextAlignment, next);
    },
    [ouenPoints, alignment, persist],
  );

  const handleUpdateOuenTime = useCallback(
    (oldStart: number, oldEnd: number, newStart: number, newEnd: number): string | null => {
      const res = updateOuenPointTime(ouenPoints, oldStart, oldEnd, newStart, newEnd);
      if (!res.ok) return res.error;
      setOuenPoints(res.ouenPoints);
      persist(alignment, res.ouenPoints);
      return null;
    },
    [ouenPoints, alignment, persist],
  );

  const handleUpdateOuen = useCallback(
    (
      oldStart: number,
      oldEnd: number,
      updated: ResolvedOuenPoint,
      editedLyric?: { lineIndex: number; text: string },
      appendToLyric?: boolean,
      appendClapToLyric?: boolean,
    ): string | null => {
      const oldPoint = ouenPoints.find((p) => p.start === oldStart && p.end === oldEnd);
      const res = updateOuenPoint(ouenPoints, oldStart, oldEnd, updated);
      if (!res.ok) return res.error;

      const nextAlignment = applyOuenLyricUpdates(
        alignment,
        updated,
        editedLyric,
        appendToLyric,
        appendClapToLyric,
        oldPoint,
      );
      if (nextAlignment !== alignment) {
        setAlignment(nextAlignment);
      }
      setOuenPoints(res.ouenPoints);
      persist(nextAlignment, res.ouenPoints);
      return null;
    },
    [ouenPoints, alignment, persist],
  );

  const handleQuickAddOuenForLine = useCallback(
    (lineIndex: number) => {
      const line = alignment.lyrics[lineIndex];
      if (line) {
        setDraftOuenRange({ start: line.start, end: line.end, lineIndex, text: line.text });
        setOuenEditorOpen(true);
      }
    },
    [alignment.lyrics],
  );

  const handleUpdateLyricText = useCallback(
    (lineIndex: number, newText: string) => {
      const trimmed = newText.trim();
      if (!trimmed || !alignment.lyrics[lineIndex]) return;
      const updatedLyrics = alignment.lyrics.map((l, idx) =>
        idx === lineIndex ? { ...l, text: trimmed } : l,
      );
      const next = { ...alignment, lyrics: updatedLyrics };
      setAlignment(next);
      setDraftOuenRange((prev) =>
        prev && prev.lineIndex === lineIndex ? { ...prev, text: trimmed } : prev,
      );
      persist(next);
    },
    [alignment, persist],
  );

  const handleToggleLock = useCallback(
    (lineIndex: number) => {
      const next = toggleLock(alignment, lineIndex);
      if (next !== alignment) {
        setAlignment(next);
        persist(next);
      }
    },
    [alignment, persist],
  );

  const handleOpenSplitModal = useCallback(
    (lineIndex: number) => {
      const line = alignment.lyrics[lineIndex];
      if (!line) return;
      setLyricModal({ mode: "split", lineIndex, line });
    },
    [alignment.lyrics],
  );

  const handleOpenMergeModal = useCallback(
    (lineIndex: number) => {
      const firstLine = alignment.lyrics[lineIndex];
      const secondLine = alignment.lyrics[lineIndex + 1];
      if (!firstLine || !secondLine) return;
      setLyricModal({ mode: "merge", lineIndex, firstLine, secondLine });
    },
    [alignment.lyrics],
  );

  const handleOpenInsertModal = useCallback(
    (anchorIndex: number, defaultPosition: "before" | "after" = "after") => {
      const anchor = alignment.lyrics[anchorIndex];
      if (!anchor) return;
      const prev = alignment.lyrics[anchorIndex - 1];
      const nextLine = alignment.lyrics[anchorIndex + 1];

      const beforeStart = prev
        ? prev.end
        : anchor.start > 0.6
          ? 0.5
          : 0;
      const beforeEnd =
        anchor.start - beforeStart >= 0.1 ? anchor.start : Number((beforeStart + 3).toFixed(2));

      const afterStart = anchor.end;
      const afterEnd =
        nextLine && nextLine.start - afterStart >= 0.1
          ? nextLine.start
          : Number((afterStart + 3).toFixed(2));

      let prevMainIdx = -1;
      for (let i = anchorIndex - 1; i >= 0; i--) {
        if (!alignment.lyrics[i].overlap) {
          prevMainIdx = i;
          break;
        }
      }
      let nextMainIdx = -1;
      for (let i = anchorIndex + 1; i < alignment.lyrics.length; i++) {
        if (!alignment.lyrics[i].overlap) {
          nextMainIdx = i;
          break;
        }
      }
      const prevMain = prevMainIdx >= 0 ? alignment.lyrics[prevMainIdx] : undefined;
      const nextMain = nextMainIdx >= 0 ? alignment.lyrics[nextMainIdx] : undefined;

      const hasBeforeGap = prevMain ? anchor.start - prevMain.end >= 0.1 : anchor.start >= 0.1;
      const hasAfterGap = nextMain ? nextMain.start - anchor.end >= 0.1 : true;

      setLyricModal({
        mode: "insert",
        anchorIndex,
        anchorText: anchor.text,
        anchorRange: { start: anchor.start, end: anchor.end },
        beforeRange: { start: Number(beforeStart.toFixed(2)), end: Number(beforeEnd.toFixed(2)) },
        afterRange: { start: Number(afterStart.toFixed(2)), end: Number(afterEnd.toFixed(2)) },
        hasBeforeGap,
        hasAfterGap,
        prevNeighbor: prevMain
          ? {
              text: prevMain.text,
              start: prevMain.start,
              end: prevMain.end,
              canAllocate: !lockedSet.has(prevMainIdx) && anchor.start - prevMain.start >= 0.2,
            }
          : undefined,
        nextNeighbor: nextMain
          ? {
              text: nextMain.text,
              start: nextMain.start,
              end: nextMain.end,
              canAllocate: !lockedSet.has(nextMainIdx) && nextMain.end - anchor.end >= 0.2,
            }
          : undefined,
        defaultPosition,
      });
    },
    [alignment.lyrics, lockedSet],
  );

  const handleConfirmSplit = useCallback(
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

  const handleConfirmMerge = useCallback(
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

  const handleConfirmInsert = useCallback(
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

  const handleRequestRemoveLine = useCallback(
    (lineIndex: number) => {
      const target = alignment.lyrics[lineIndex];
      if (!target) return;
      setLyricModal({ mode: "confirm-delete", lineIndex, line: target });
    },
    [alignment.lyrics],
  );

  const handleConfirmDelete = useCallback(
    (lineIndex: number) => {
      const next = removeLyricLine(alignment, lineIndex);
      if (!next) return;
      setAlignment(next);
      persist(next);
    },
    [alignment, persist],
  );

  const handleToggleOverlap = useCallback(
    (lineIndex: number) => {
      const target = alignment.lyrics[lineIndex];
      if (!target) return;
      const nextLyrics = alignment.lyrics.map((line, i) => {
        if (i !== lineIndex) return line;
        if (!line.overlap) {
          return { ...line, overlap: true };
        }
        const { overlap: _removed, ...rest } = line;
        const nextMain = alignment.lyrics.slice(i + 1).find((l) => !l.overlap);
        if (nextMain && rest.end > nextMain.start) {
          return { ...rest, end: Math.max(rest.start + 0.1, nextMain.start) };
        }
        return rest;
      });
      const next = { ...alignment, lyrics: nextLyrics };
      setAlignment(next);
      persist(next);
    },
    [alignment, persist],
  );

  const handleAdjustLineTime = useCallback(
    (idx: number, delta: number) => {
      const next = adjustLineEnd(alignment, idx, delta, duration);
      if (next !== alignment) {
        setAlignment(next);
        persist(next);
      }
    },
    [alignment, duration, persist],
  );

  const handleSetLineStart = useCallback(
    (idx: number, targetStart: number) => {
      const next = setLineStart(alignment, idx, targetStart);
      if (next !== alignment) {
        setAlignment(next);
        persist(next);
      }
    },
    [alignment, persist],
  );

  const handleSetLineEnd = useCallback(
    (idx: number, targetEnd: number) => {
      const next = setLineEnd(alignment, idx, targetEnd, duration);
      if (next !== alignment) {
        setAlignment(next);
        persist(next);
      }
    },
    [alignment, duration, persist],
  );

  useEffect(() => {
    if (!devMode) return;
    const onDevKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (!shouldHandlePlaybackShortcut(tag)) return;
      if (currentIndex === null) return;

      const key = e.key.toLowerCase();
      if (key === "e") {
        e.preventDefault();
        handleSetLineEnd(currentIndex, getExactTime());
      } else if (key === "l") {
        e.preventDefault();
        handleToggleLock(currentIndex);
      } else if (e.key === "[") {
        e.preventDefault();
        handleAdjustLineTime(currentIndex, -0.1);
      } else if (e.key === "]") {
        e.preventDefault();
        handleAdjustLineTime(currentIndex, 0.1);
      }
    };
    window.addEventListener("keydown", onDevKeyDown);
    return () => window.removeEventListener("keydown", onDevKeyDown);
  }, [devMode, currentIndex, getExactTime, handleSetLineEnd, handleToggleLock, handleAdjustLineTime]);

  const pageStyle = useMemo(
    () =>
      ({
        "--brand": meta.themeColor ?? "#d19f00",
        "--brand-ink": meta.themeInk ?? "#000000",
      }) as CSSProperties,
    [meta.themeColor, meta.themeInk],
  );

  return (
    <div className="song-page" style={pageStyle}>
      <div className="player-sticky-wrap">
        <div className="player-sticky-top">
        <header className="song-header-row">
          <button
            type="button"
            className="back-btn header-icon-btn"
            onClick={onBack}
            aria-label="返回歌單"
            title="返回歌單"
          >
            <svg className="header-btn-svg" viewBox="0 0 16 16" aria-hidden="true">
              <path
                d="M10 3.5L5.5 8L10 12.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
          <div className="song-header-actions">
            {!devMode && onTogglePracticed && (
              <button
                type="button"
                className={`pref-chip-btn header-icon-btn${isPracticed ? " active" : ""}`}
                onClick={onTogglePracticed}
                aria-pressed={isPracticed}
                aria-label={isPracticed ? "已練熟（點擊取消）" : "標記已練熟"}
                title={isPracticed ? "已練熟（點擊取消）" : "標記已練熟"}
              >
                <span aria-hidden="true">✓</span>
              </button>
            )}
            {!devMode && onToggleMySetlist && (
              <button
                type="button"
                className={`pref-chip-btn header-icon-btn${inMySetlist ? " active" : ""}`}
                onClick={onToggleMySetlist}
                aria-pressed={inMySetlist}
                aria-label={inMySetlist ? "從我的歌單移除" : "加入我的歌單"}
                title={inMySetlist ? "已加入我的歌單（點擊移除）" : "加入我的歌單"}
              >
                <span aria-hidden="true">{inMySetlist ? "★" : "☆"}</span>
              </button>
            )}
            {onOpenGuide && (
              <button
                type="button"
                className="guide-trigger-btn header-icon-btn"
                onClick={onOpenGuide}
                aria-label="開啟使用說明與圖例"
                title="使用說明與應援圖例"
              >
                ?
              </button>
            )}
            {import.meta.env.DEV && (
              <button
                type="button"
                className={`dev-toggle-btn header-icon-btn${devMode ? " active" : ""}`}
                onClick={onToggleDevMode}
                aria-pressed={devMode}
                aria-label={devMode ? "對齊模式：開" : "對齊模式"}
                title={devMode ? "對齊模式：開" : "對齊模式"}
              >
                <svg className="header-btn-svg" viewBox="0 0 16 16" aria-hidden="true">
                  <path
                    d="M3 4h10M3 8h10M3 12h10"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  />
                  <circle cx="6" cy="4" r="1.5" fill="currentColor" />
                  <circle cx="10.5" cy="8" r="1.5" fill="currentColor" />
                  <circle cx="7.5" cy="12" r="1.5" fill="currentColor" />
                </svg>
              </button>
            )}
            <button
              type="button"
              className="setlist-btn header-icon-btn"
              onClick={() => setSetlistOpen(true)}
              aria-expanded={setlistOpen}
              aria-label="開啟曲目清單"
              title="開啟曲目清單"
            >
              <svg className="setlist-btn-icon" viewBox="0 0 16 12" aria-hidden="true">
                <path
                  d="M1 1.5h14M1 6h14M1 10.5h14"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          </div>
        </header>

        <div className="song-title-row">
          <div className="song-title-main">
            {meta.coverUrl && (
              <img
                src={meta.coverUrl}
                alt={song.title}
                className="song-jacket"
                loading="lazy"
                decoding="async"
              />
            )}
            <div className="song-title-text">
              <h1>{song.title}</h1>
              {meta.alias && <p className="song-alias-sub">{meta.alias}</p>}
            </div>
          </div>
          <div className="song-title-meta">
            {effectiveAudioMissing && <span className="status-chip missing">缺音檔</span>}
            {localAudio && (
              <span className="status-chip local-audio">
                本機音檔：{localAudio.name}
                <button
                  type="button"
                  className="status-chip-clear"
                  onClick={() => setLocalAudio(null)}
                  aria-label="移除本機音檔"
                  title="移除本機音檔"
                >
                  ×
                </button>
              </span>
            )}
            {ouenPoints.length === 0 && !devMode && (
              <span className="status-chip wip-ouen">應援編寫中</span>
            )}
            {devMode && !effectiveAudioMissing && <span className="status-chip">音檔就緒</span>}
            {devMode && (
              <span className="status-chip" style={{ background: "#e3f2fd", color: "#0288d1" }}>
                已鎖定 {lockedSet.size}/{alignment.lyrics.length} 句 (完成率{" "}
                {alignment.lyrics.length > 0 ? Math.round((lockedSet.size / alignment.lyrics.length) * 100) : 0}%)
              </span>
            )}
          </div>
        </div>
        {song.note && <p className="song-note">{song.note}</p>}
        {devMode && (
          <div className="dev-shortcut-bar">
            <span>
              快捷鍵：<code>E</code> 以目前時間設為本句結尾　<code>L</code> 鎖定／解鎖本句　<code>[</code> / <code>]</code> 結尾 ±0.1s
            </span>
            <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
              <button
                type="button"
                className="dev-btn dev-btn-stamp"
                onClick={() => {
                  setDraftOuenRange(null);
                  setOuenEditorOpen(true);
                }}
              >
                應援點（{ouenPoints.length}）
              </button>
              <button
                type="button"
                className="dev-btn"
                title="在第一句之前插入前奏歌詞行"
                onClick={() => handleOpenInsertModal(0, "before")}
              >
                + 前奏行
              </button>
            </div>
          </div>
        )}
        {(ouenPoints.length > 0 || meta.youtubeId || meta.spotifyTrackId) && (
          <div className="player-top-footer">
            {ouenPoints.length > 0 && (
              <div className="ouen-legend" aria-label="應援顏色圖例">
                <span className="ouen-legend-label">應援圖例</span>
                <span className="ouen-legend-item chorus">
                  <span className="ouen-legend-dot" aria-hidden="true" />
                  合唱
                </span>
                <span className="ouen-legend-item gesture">
                  <span className="ouen-legend-dot" aria-hidden="true" />
                  手勢
                </span>
                <span className="ouen-legend-item clap">
                  <span className="ouen-legend-dot" aria-hidden="true" />
                  拍手
                </span>
              </div>
            )}
            {(meta.youtubeId || meta.spotifyTrackId) && (
              <div className="song-media-links">
                {meta.youtubeId && (
                  <a
                    href={`https://www.youtube.com/watch?v=${meta.youtubeId}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="media-link-btn"
                  >
                    YouTube ↗
                  </a>
                )}
                {meta.spotifyTrackId && (
                  <a
                    href={`https://open.spotify.com/track/${meta.spotifyTrackId}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="media-link-btn"
                  >
                    Spotify ↗
                  </a>
                )}
              </div>
            )}
          </div>
        )}
        </div>
      </div>

      <div className="song-sheet-body">
      {saveError && (
        <div className="ouen-editor-error" role="alert" style={{ marginBottom: "12px" }}>
          {saveError}
        </div>
      )}
      {song.note && (
        <div className="mobile-sheet-intro">
          <p className="song-note">{song.note}</p>
        </div>
      )}
      {effectiveAudioMissing && (
        <div
          className={`song-notice${isDraggingAudio ? " dragging" : ""}`}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDraggingAudio(true);
          }}
          onDragLeave={() => setIsDraggingAudio(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDraggingAudio(false);
            handleLocalAudioFile(e.dataTransfer.files?.[0]);
          }}
        >
          <div>
            找不到預載音檔：<code>{song.audio}</code>（可選取或拖放本機 <code>.m4a</code>／<code>.mp3</code> 即時播放，或透過官方影音對照）
          </div>
          <div className="song-notice-links">
            <input
              ref={localAudioInputRef}
              type="file"
              accept="audio/*,.m4a,.mp3,.wav,.aac,.ogg"
              style={{ display: "none" }}
              onChange={(e) => {
                handleLocalAudioFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              className="media-link-btn local-audio-pick-btn"
              onClick={() => localAudioInputRef.current?.click()}
            >
              選擇本機音檔
            </button>
            {meta.youtubeId && (
              <a
                href={`https://www.youtube.com/watch?v=${meta.youtubeId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="media-link-btn"
              >
                前往 YouTube 官方影音 ↗
              </a>
            )}
            {meta.spotifyTrackId && (
              <a
                href={`https://open.spotify.com/track/${meta.spotifyTrackId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="media-link-btn"
              >
                前往 Spotify 聆聽 ↗
              </a>
            )}
          </div>
        </div>
      )}

      <LyricsArea
        lyrics={alignment.lyrics}
        ouenPoints={ouenPoints}
        currentIndex={currentIndex}
        activeIndices={activeIndices}
        currentTime={currentTime}
        isPlaying={isPlaying}
        onSeek={seekTo}
        onAdjustLineTime={devMode ? handleAdjustLineTime : undefined}
        onSetLineStart={devMode ? handleSetLineStart : undefined}
        onSetLineEnd={devMode ? handleSetLineEnd : undefined}
        onQuickAddOuen={devMode ? handleQuickAddOuenForLine : undefined}
        onOpenSplitModal={devMode ? handleOpenSplitModal : undefined}
        onOpenMergeModal={devMode ? handleOpenMergeModal : undefined}
        onOpenInsertModal={devMode ? handleOpenInsertModal : undefined}
        onRemoveLine={devMode ? handleRequestRemoveLine : undefined}
        lockedLines={lockedSet}
        onToggleLock={devMode ? handleToggleLock : undefined}
        onToggleOverlap={devMode ? handleToggleOverlap : undefined}
        devMode={devMode}
      />
      {(meta.youtubeId || meta.spotifyTrackId) && (
        <div className="mobile-sheet-footer">
          {meta.youtubeId && (
            <a
              href={`https://www.youtube.com/watch?v=${meta.youtubeId}`}
              target="_blank"
              rel="noopener noreferrer"
              className="media-link-btn"
            >
              YouTube ↗
            </a>
          )}
          {meta.spotifyTrackId && (
            <a
              href={`https://open.spotify.com/track/${meta.spotifyTrackId}`}
              target="_blank"
              rel="noopener noreferrer"
              className="media-link-btn"
            >
              Spotify ↗
            </a>
          )}
        </div>
      )}
      </div>

      <Controls
        isPlaying={isPlaying}
        currentTime={currentTime}
        duration={duration}
        speed={speed}
        disabled={effectiveAudioMissing}
        hasOuen={ouenPoints.length > 0}
        ouenCount={ouenPoints.length}
        activeOuenNumber={activeOuenNumber}
        isLoopingOuen={loopOuenIndex !== null}
        onPrev={onPrev}
        onNext={onNext}
        onPrevOuen={handlePrevOuen}
        onNextOuen={handleNextOuen}
        onToggleLoopOuen={handleToggleLoopOuen}
        onTogglePlay={togglePlay}
        onSeekTo={seekTo}
        onSeekBy={seekBy}
        onReplay={replay}
        onSpeedChange={setSpeed}
      />

      <SetlistDrawer
        open={setlistOpen}
        entries={songList}
        currentId={song.id}
        onClose={() => setSetlistOpen(false)}
        onSelect={(id) => {
          setSetlistOpen(false);
          onSelectSong(id);
        }}
      />

      {devMode && (
        <>
          <OuenEditorPanel
            open={ouenEditorOpen}
            ouenPoints={ouenPoints}
            gestures={gestures}
            currentTime={currentTime}
            draftRange={draftOuenRange}
            onClose={() => setOuenEditorOpen(false)}
            onAddOuen={handleAddOuen}
            onRemoveOuen={handleRemoveOuen}
            onUpdateOuen={handleUpdateOuen}
            onUpdateOuenTime={handleUpdateOuenTime}
            onUpdateLyricText={handleUpdateLyricText}
            onSeek={(t) => {
              seekTo(t);
              setOuenEditorOpen(false);
            }}
          />
          <LyricLineModal
            modal={lyricModal}
            currentTime={currentTime}
            onClose={() => setLyricModal(null)}
            onConfirmSplit={handleConfirmSplit}
            onConfirmMerge={handleConfirmMerge}
            onConfirmInsert={handleConfirmInsert}
            onConfirmDelete={handleConfirmDelete}
          />
        </>
      )}
    </div>
  );
}
