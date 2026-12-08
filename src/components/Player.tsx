import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { SetlistEntry, Song, SongMeta } from "../types";
import { useSongEditSession, type OnSongUpdated } from "../data/save";
import { buildInsertLineContext } from "../lyrics/alignment";
import { useOuenPracticeLoop } from "../lyrics/ouenPractice";
import { activeLineIndices, currentLineIndex, shouldHandlePlaybackShortcut, useAudioPlayer } from "../time/playback";
import { Controls } from "./Controls";
import { LyricLineModal, type LyricLineModalState } from "./LyricLineModal";
import { DevLineToolbar, LyricsArea, type DevLineToolbarContext } from "./LyricsArea";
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
  inMySetlist?: boolean;
  onToggleMySetlist?: () => void;
  onOpenGuide?: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  onSongUpdated?: OnSongUpdated;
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
  inMySetlist = false,
  onToggleMySetlist,
  onOpenGuide,
  onPrev,
  onNext,
  onSongUpdated,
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
  const [draftOuenRange, setDraftOuenRange] = useState<{
    start: number;
    end: number;
    lineIndex?: number;
    text?: string;
  } | null>(null);
  const [ouenEditorOpen, setOuenEditorOpen] = useState(false);
  const [lyricModal, setLyricModal] = useState<LyricLineModalState | null>(null);

  const {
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
  } = useSongEditSession(song, onSongUpdated);

  useEffect(() => {
    setDraftOuenRange(null);
    setOuenEditorOpen(false);
    setLyricModal(null);
  }, [song.id, song.lyrics, song.lockedLines, song.ouenPoints]);

  const lockedSet = useMemo(() => new Set(alignment.lockedLines), [alignment.lockedLines]);
  const currentIndex = useMemo(
    () => currentLineIndex(currentTime, alignment.lyrics),
    [currentTime, alignment.lyrics],
  );
  const activeIndices = useMemo(
    () => activeLineIndices(currentTime, alignment.lyrics),
    [currentTime, alignment.lyrics],
  );

  const {
    isLoopingOuen,
    activeOuenNumber,
    prevOuen: handlePrevOuen,
    nextOuen: handleNextOuen,
    toggleLoopOuen: handleToggleLoopOuen,
  } = useOuenPracticeLoop(ouenPoints, currentTime, isPlaying, seekTo);

  const handleLocalAudioFile = useCallback((file: File | null | undefined) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setLocalAudio({ url, name: file.name });
  }, []);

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
      updateLyric(lineIndex, trimmed);
      setDraftOuenRange((prev) =>
        prev && prev.lineIndex === lineIndex ? { ...prev, text: trimmed } : prev,
      );
    },
    [alignment.lyrics, updateLyric],
  );

  const handleOpenEditModal = useCallback(
    (lineIndex: number) => {
      const line = alignment.lyrics[lineIndex];
      if (!line) return;
      setLyricModal({ mode: "edit", lineIndex, line });
    },
    [alignment.lyrics],
  );

  const handleConfirmEdit = useCallback(
    (lineIndex: number, newText: string): string | null => {
      const trimmed = newText.trim();
      if (!trimmed) return "請輸入歌詞內容";
      handleUpdateLyricText(lineIndex, trimmed);
      return null;
    },
    [handleUpdateLyricText],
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
      const context = buildInsertLineContext(alignment, anchorIndex, defaultPosition);
      if (context) {
        setLyricModal({ mode: "insert", ...context });
      }
    },
    [alignment],
  );

  const handleRequestRemoveLine = useCallback(
    (lineIndex: number) => {
      const target = alignment.lyrics[lineIndex];
      if (!target) return;
      setLyricModal({ mode: "confirm-delete", lineIndex, line: target });
    },
    [alignment.lyrics],
  );

  const handleAdjustLineTime = useCallback(
    (idx: number, delta: number) => adjustEnd(idx, delta, duration),
    [adjustEnd, duration],
  );

  const handleSetLineStart = useCallback(
    (idx: number, targetStart: number) => setStart(idx, targetStart),
    [setStart],
  );

  const handleSetLineEnd = useCallback(
    (idx: number, targetEnd: number) => setEnd(idx, targetEnd, duration),
    [setEnd, duration],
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
        toggleLineLock(currentIndex);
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
  }, [devMode, currentIndex, getExactTime, handleSetLineEnd, toggleLineLock, handleAdjustLineTime]);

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
              快捷鍵：<code>D</code> 切換對齊模式　<code>E</code> 以目前時間設為本句結尾　<code>L</code> 鎖定／解鎖本句　<code>[</code> / <code>]</code> 結尾 ±0.1s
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
        onSeek={seekTo}
        lockedLines={lockedSet}
        devMode={devMode}
        renderDevLineToolbar={
          devMode
            ? ({ line, lineIndex, isLocked, hasOuen }: DevLineToolbarContext) => (
                <DevLineToolbar
                  line={line}
                  lineIndex={lineIndex}
                  currentTime={currentTime}
                  isLocked={isLocked}
                  onToggleLock={toggleLineLock}
                  onToggleOverlap={toggleLineOverlap}
                  onAdjustLineTime={handleAdjustLineTime}
                  onSetLineStart={handleSetLineStart}
                  onSetLineEnd={handleSetLineEnd}
                  onQuickAddOuen={handleQuickAddOuenForLine}
                  onOpenEditModal={handleOpenEditModal}
                  onOpenSplitModal={handleOpenSplitModal}
                  onOpenMergeModal={handleOpenMergeModal}
                  canMergeNext={lineIndex + 1 < alignment.lyrics.length}
                  onOpenInsertModal={handleOpenInsertModal}
                  onRemoveLine={handleRequestRemoveLine}
                  canRemoveLine={alignment.lyrics.length > 1}
                  hasOuen={hasOuen}
                />
              )
            : undefined
        }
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
        isLoopingOuen={isLoopingOuen}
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
            onAddOuen={addOuen}
            onRemoveOuen={removeOuen}
            onUpdateOuen={updateOuen}
            onUpdateOuenTime={updateOuenTime}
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
            onConfirmEdit={handleConfirmEdit}
            onConfirmSplit={splitLine}
            onConfirmMerge={mergeLines}
            onConfirmInsert={insertLine}
            onConfirmDelete={deleteLine}
          />
        </>
      )}
    </div>
  );
}
