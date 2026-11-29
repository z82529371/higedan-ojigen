import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import type { ResolvedOuenPoint, SetlistEntry, Song, SongMeta } from "../types";
import { saveSongData } from "../data/save";
import {
  adjustLineEnd,
  setLineEnd,
  setLineStart,
  toggleLock,
  type AlignmentState,
} from "../lyrics/alignment";
import { addOuenPoint, removeOuenPoint, updateOuenPoint, updateOuenPointTime } from "../lyrics/ouenEditor";
import { activeLineIndices, currentLineIndex, shouldHandlePlaybackShortcut, useAudioPlayer } from "../time/playback";
import { Controls } from "./Controls";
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
  onPrev?: () => void;
  onNext?: () => void;
  onSelectSong: (id: string) => void;
  onBack: () => void;
}

function insertChorusEchoes(lyricText: string, chorusParts: readonly string[]): string {
  let result = lyricText;
  for (const part of chorusParts) {
    if (!part || result.includes(part)) continue;
    const inner = part.replace(/^[(\uFF08]\s*|\s*[)\uFF09]$/g, "").trim();
    if (inner && result.includes(inner)) {
      result = result.split(inner).join(`${inner} ${part}`);
    } else {
      result = `${result} ${part}`;
    }
  }
  return result;
}

function removeChorusEchoes(lyricText: string, echoParts: readonly string[]): string {
  let result = lyricText;
  for (const part of echoParts) {
    if (!part || !result.includes(part)) continue;
    const escaped = part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    result = result
      .replace(new RegExp(`\\s*${escaped}`, "g"), "")
      .replace(/\s{2,}/g, " ")
      .trim();
  }
  return result;
}

export function Player({
  song,
  meta,
  gestures,
  devMode,
  onToggleDevMode,
  audioMissing,
  songList,
  onPrev,
  onNext,
  onSelectSong,
  onBack,
}: PlayerProps) {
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
  } = useAudioPlayer(song.audio);

  const [setlistOpen, setSetlistOpen] = useState(false);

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

  useEffect(() => {
    setAlignment({
      lyrics: song.lyrics,
      lockedLines: song.lockedLines ?? [],
    });
    setOuenPoints(song.ouenPoints);
    setDraftOuenRange(null);
    setOuenEditorOpen(false);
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

  const persist = useCallback(
    (next: AlignmentState, nextOuen: readonly ResolvedOuenPoint[] = ouenPoints) => {
      saveSongData(song.id, next.lyrics, next.lockedLines, nextOuen).catch((err) =>
        console.error("Save error:", err),
      );
    },
    [song.id, ouenPoints],
  );

  const handleAddOuen = useCallback(
    (
      point: ResolvedOuenPoint,
      appendToLyric?: boolean,
      editedLyric?: { lineIndex: number; text: string },
    ): string | null => {
      const res = addOuenPoint(ouenPoints, point);
      if (!res.ok) return res.error;

      let nextAlignment = alignment;
      if (editedLyric && editedLyric.text.trim() && alignment.lyrics[editedLyric.lineIndex]) {
        const trimmedLyric = editedLyric.text.trim();
        const updatedLyrics = alignment.lyrics.map((l, idx) =>
          idx === editedLyric.lineIndex ? { ...l, text: trimmedLyric } : l,
        );
        nextAlignment = { ...alignment, lyrics: updatedLyrics };
      }

      const chorusParts = point.actions
        .filter((a): a is Extract<ResolvedOuenPoint["actions"][number], { type: "chorus" }> => a.type === "chorus" && Boolean(a.text))
        .map((a) => a.text!);
      if (appendToLyric && chorusParts.length > 0) {
        const targetIdx = nextAlignment.lyrics.findIndex(
          (l) => l.start < point.end && l.end > point.start && chorusParts.some((p) => !l.text.includes(p)),
        );
        if (targetIdx >= 0) {
          const updatedLyrics = nextAlignment.lyrics.map((l, idx) =>
            idx === targetIdx ? { ...l, text: insertChorusEchoes(l.text, chorusParts) } : l,
          );
          nextAlignment = { ...nextAlignment, lyrics: updatedLyrics };
        }
      }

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

      let nextAlignment = alignment;
      if (removed) {
        const echoParts = removed.actions
          .map((a) => a.text)
          .filter((t): t is string => typeof t === "string" && /^[(\uFF08].*[)\uFF09]$/.test(t));
        if (echoParts.length > 0) {
          let changed = false;
          const updatedLyrics = alignment.lyrics.map((l) => {
            if (!(l.start < removed.end && l.end > removed.start)) return l;
            const cleaned = removeChorusEchoes(l.text, echoParts);
            if (cleaned === l.text) return l;
            changed = true;
            return { ...l, text: cleaned };
          });
          if (changed) {
            nextAlignment = { ...alignment, lyrics: updatedLyrics };
            setAlignment(nextAlignment);
          }
        }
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
    ): string | null => {
      const res = updateOuenPoint(ouenPoints, oldStart, oldEnd, updated);
      if (!res.ok) return res.error;

      let nextAlignment = alignment;
      if (editedLyric && editedLyric.text.trim() && alignment.lyrics[editedLyric.lineIndex]) {
        const trimmedLyric = editedLyric.text.trim();
        const updatedLyrics = alignment.lyrics.map((l, idx) =>
          idx === editedLyric.lineIndex ? { ...l, text: trimmedLyric } : l,
        );
        nextAlignment = { ...alignment, lyrics: updatedLyrics };
      }

      const chorusParts = updated.actions
        .filter((a): a is Extract<ResolvedOuenPoint["actions"][number], { type: "chorus" }> => a.type === "chorus" && Boolean(a.text))
        .map((a) => a.text!);
      if (appendToLyric && chorusParts.length > 0) {
        const targetIdx = nextAlignment.lyrics.findIndex(
          (l) => l.start < updated.end && l.end > updated.start && chorusParts.some((p) => !l.text.includes(p)),
        );
        if (targetIdx >= 0) {
          const updatedLyrics = nextAlignment.lyrics.map((l, idx) =>
            idx === targetIdx ? { ...l, text: insertChorusEchoes(l.text, chorusParts) } : l,
          );
          nextAlignment = { ...nextAlignment, lyrics: updatedLyrics };
        }
      }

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

  const songPositionLabel = useMemo(() => {
    const idx = songList.findIndex((entry) => entry.id === song.id);
    if (idx < 0 || songList.length === 0) return null;
    return `${String(idx + 1).padStart(2, "0")}/${String(songList.length).padStart(2, "0")}`;
  }, [songList, song.id]);

  return (
    <div className="song-page" style={pageStyle}>
      <div className="player-sticky-wrap">
        <div className="player-sticky-top">
        <header className="song-header-row">
          <button type="button" className="back-btn" onClick={onBack}>
            ‹ 返回歌單
          </button>
          <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
            <button
              type="button"
              className={`dev-toggle-btn${devMode ? " active" : ""}`}
              onClick={onToggleDevMode}
            >
              {devMode ? "對齊模式：開" : "對齊模式"}
            </button>
            <button
              type="button"
              className="setlist-btn"
              onClick={() => setSetlistOpen(true)}
              aria-expanded={setlistOpen}
              aria-label="開啟曲目清單"
            >
              <svg className="setlist-btn-icon" viewBox="0 0 16 12" aria-hidden="true">
                <path
                  d="M1 1.5h14M1 6h14M1 10.5h14"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
              <span>曲目</span>
              {songPositionLabel && <span className="setlist-btn-count">{songPositionLabel}</span>}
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
            {audioMissing && <span className="status-chip missing">缺音檔</span>}
            {devMode && !audioMissing && <span className="status-chip">音檔就緒</span>}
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
      {song.note && (
        <div className="mobile-sheet-intro">
          <p className="song-note">{song.note}</p>
        </div>
      )}
      {audioMissing && (
        <div className="song-notice">
          <div>
            找不到本機音檔：<code>{song.audio}</code>（可先透過官方影音對照練習）
          </div>
          {(meta.youtubeId || meta.spotifyTrackId) && (
            <div className="song-notice-links">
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
          )}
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
        disabled={audioMissing}
        onPrev={onPrev}
        onNext={onNext}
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
      )}
    </div>
  );
}
