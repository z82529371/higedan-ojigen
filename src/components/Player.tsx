import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { SetlistEntry, Song, SongMeta } from "../types";
import type { RepeatMode } from "../data/preferences";
import type { OnSongUpdated } from "../data/save";
import { getSongLockProgress } from "../data/setlist";
import { useOuenPracticeLoop } from "../lyrics/ouenPractice";
import { useDevAlignmentWorkspace } from "../lyrics/useDevAlignmentWorkspace";
import { activeLineIndices, useAudioPlayer } from "../time/playback";
import { useLocalAudioFallback } from "../time/useLocalAudioFallback";
import { useWakeLock } from "../time/wakeLock";
import { Controls } from "./Controls";
import { DevLineToolbar } from "./DevLineToolbar";
import { LyricLineModal } from "./LyricLineModal";
import { LyricsArea, type DevLineToolbarContext } from "./LyricsArea";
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
  repeatMode?: RepeatMode;
  onCycleRepeatMode?: () => void;
  autoPlay?: boolean;
  onAutoNext?: () => void;
  onOpenGuide?: () => void;
  onPrev?: (preservePlaying?: boolean) => void;
  onNext?: (preservePlaying?: boolean) => void;
  onSongUpdated?: OnSongUpdated;
  onSelectSong: (id: string) => void;
  onBack: () => void;
}

function MediaLinks({
  youtubeId,
  spotifyTrackId,
  verbose = false,
}: {
  youtubeId?: string;
  spotifyTrackId?: string;
  verbose?: boolean;
}) {
  return (
    <>
      {youtubeId && (
        <a
          href={`https://www.youtube.com/watch?v=${youtubeId}`}
          target="_blank"
          rel="noopener noreferrer"
          className="media-link-btn"
        >
          {verbose ? "前往 YouTube 官方影音 ↗" : "YouTube ↗"}
        </a>
      )}
      {spotifyTrackId && (
        <a
          href={`https://open.spotify.com/track/${spotifyTrackId}`}
          target="_blank"
          rel="noopener noreferrer"
          className="media-link-btn"
        >
          {verbose ? "前往 Spotify 聆聽 ↗" : "Spotify ↗"}
        </a>
      )}
    </>
  );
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
  repeatMode = "list-loop",
  onCycleRepeatMode,
  autoPlay = false,
  onAutoNext,
  onOpenGuide,
  onPrev,
  onNext,
  onSongUpdated,
  onSelectSong,
  onBack,
}: PlayerProps) {
  const audio = useLocalAudioFallback(audioMissing);
  const onEndedHandlerRef = useRef<(() => void) | null>(null);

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
  } = useAudioPlayer(audio.localAudio?.url ?? song.audio, {
    autoPlay,
    onEnded: () => onEndedHandlerRef.current?.(),
  });

  useWakeLock(isPlaying);

  const [setlistOpen, setSetlistOpen] = useState(false);
  const [followSignal, setFollowSignal] = useState(0);
  const wasPlayingRef = useRef(isPlaying);

  useEffect(() => {
    if (!wasPlayingRef.current && isPlaying) {
      setFollowSignal((n) => n + 1);
    }
    wasPlayingRef.current = isPlaying;
  }, [isPlaying]);

  const triggerFollow = useCallback(() => {
    setFollowSignal((n) => n + 1);
  }, []);

  const workspace = useDevAlignmentWorkspace({
    devMode,
    song,
    currentTime,
    duration,
    getExactTime,
    seekTo,
    onSongUpdated,
  });

  const activeIndices = useMemo(
    () => activeLineIndices(currentTime, workspace.lyrics),
    [currentTime, workspace.lyrics],
  );

  const {
    isLoopingOuen,
    activeOuenNumber,
    ouenCount,
    prevOuen: handlePrevOuen,
    nextOuen: handleNextOuen,
    toggleLoopOuen: handleToggleLoopOuen,
  } = useOuenPracticeLoop(workspace.ouenPoints, currentTime, isPlaying, seekTo, triggerFollow);

  onEndedHandlerRef.current = () => {
    if (devMode || isLoopingOuen) return;
    if (repeatMode === "song-loop") {
      triggerFollow();
      replay();
    } else if (repeatMode === "list-loop") {
      if (onAutoNext) {
        onAutoNext();
      } else {
        triggerFollow();
        replay();
      }
    }
  };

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
              aria-label="開啟歌單"
              title="開啟歌單"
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
            {audio.effectiveAudioMissing && <span className="status-chip missing">缺音檔</span>}
            {audio.localAudio && (
              <span className="status-chip local-audio">
                本機音檔：{audio.localAudio.name}
                <button
                  type="button"
                  className="status-chip-clear"
                  onClick={audio.clear}
                  aria-label="移除本機音檔"
                  title="移除本機音檔"
                >
                  ×
                </button>
              </span>
            )}
            {workspace.ouenPoints.length === 0 && !devMode && (
              <span className="status-chip wip-ouen">應援編寫中</span>
            )}
            {devMode && !audio.effectiveAudioMissing && <span className="status-chip">音檔就緒</span>}
            {devMode && (() => {
              const lockProgress = getSongLockProgress(workspace.lyrics.length, workspace.lockedSet.size);
              return (
                <span className="status-chip" style={{ background: "#e3f2fd", color: "#0288d1" }}>
                  已鎖定 {lockProgress.locked}/{lockProgress.total} 句 (完成率 {lockProgress.pct}%)
                </span>
              );
            })()}
          </div>
        </div>
        {song.note && <p className="song-note">{song.note}</p>}
        {devMode && (
          <div className="dev-shortcut-bar">
            <span>
              快捷鍵：<code>D</code> 切換對齊模式　<code>E</code> 以目前時間設為本句結尾　<code>L</code> 鎖定／解鎖本句　<code>[</code> / <code>]</code> 結尾 ±0.1s
            </span>
            <div className="dev-shortcut-actions">
              <button
                type="button"
                className="dev-btn dev-btn-stamp"
                onClick={workspace.openOuenEditor}
              >
                應援點（{workspace.ouenPoints.length}）
              </button>
              <button
                type="button"
                className="dev-btn"
                title="在第一句之前插入前奏歌詞行"
                onClick={() => workspace.openInsertModal(0, "before")}
              >
                + 前奏行
              </button>
              <button
                type="button"
                className={`dev-btn dev-btn-toggle${workspace.preserveFollowingDurations ? " active" : ""}`}
                aria-pressed={workspace.preserveFollowingDurations}
                title="開啟後調整本句結尾時，後續未鎖定歌詞維持原句長整段前後推移，不重新平分秒數"
                onClick={workspace.togglePreserveFollowingDurations}
              >
                <span className="dev-toggle-dot" aria-hidden="true" />
                {workspace.preserveFollowingDurations
                  ? "不重新計算歌詞秒數：開"
                  : "不重新計算歌詞秒數：關"}
              </button>
            </div>
          </div>
        )}
        {(workspace.ouenPoints.length > 0 || meta.youtubeId || meta.spotifyTrackId) && (
          <div className="player-top-footer">
            {workspace.ouenPoints.length > 0 && (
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
                <MediaLinks youtubeId={meta.youtubeId} spotifyTrackId={meta.spotifyTrackId} />
              </div>
            )}
          </div>
        )}
        </div>
      </div>

      <div className="song-sheet-body">
      {workspace.saveError && (
        <div className="ouen-editor-error" role="alert" style={{ marginBottom: "12px" }}>
          {workspace.saveError}
        </div>
      )}
      {(song.note || meta.youtubeId || meta.spotifyTrackId) && (
        <div className="mobile-sheet-intro">
          {song.note && <p className="song-note">{song.note}</p>}
          {(meta.youtubeId || meta.spotifyTrackId) && (
            <div className="mobile-sheet-links">
              <span className="mobile-sheet-links-label">原曲參考</span>
              <div className="song-media-links">
                <MediaLinks youtubeId={meta.youtubeId} spotifyTrackId={meta.spotifyTrackId} />
              </div>
            </div>
          )}
        </div>
      )}
      {audio.effectiveAudioMissing && (
        <div
          className={`song-notice${audio.isDragging ? " dragging" : ""}`}
          {...audio.dropHandlers}
        >
          <div>
            找不到預載音檔：<code>{song.audio}</code>（可選取或拖放本機 <code>.m4a</code>／<code>.mp3</code> 即時播放，或透過官方影音對照）
          </div>
          <div className="song-notice-links">
            <input
              ref={audio.inputRef}
              type="file"
              accept="audio/*,.m4a,.mp3,.wav,.aac,.ogg"
              style={{ display: "none" }}
              onChange={(e) => {
                audio.selectFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              className="media-link-btn local-audio-pick-btn"
              onClick={audio.openPicker}
            >
              選擇本機音檔
            </button>
            <MediaLinks youtubeId={meta.youtubeId} spotifyTrackId={meta.spotifyTrackId} verbose />
          </div>
        </div>
      )}

      <LyricsArea
        lyrics={workspace.lyrics}
        ouenPoints={workspace.ouenPoints}
        currentIndex={workspace.currentIndex}
        activeIndices={activeIndices}
        currentTime={currentTime}
        isPlaying={isPlaying}
        followSignal={followSignal}
        onSeek={seekTo}
        lockedLines={workspace.lockedSet}
        devMode={devMode}
        renderDevLineToolbar={
          devMode
            ? ({ line, lineIndex, isLocked, hasOuen }: DevLineToolbarContext) => (
                <DevLineToolbar
                  line={line}
                  lineIndex={lineIndex}
                  currentTime={currentTime}
                  isLocked={isLocked}
                  onToggleLock={workspace.toggleLineLock}
                  onToggleOverlap={workspace.toggleLineOverlap}
                  onAdjustLineTime={workspace.adjustLineTime}
                  onSetLineStart={workspace.setLineStart}
                  onSetLineEnd={workspace.setLineEnd}
                  onQuickAddOuen={workspace.quickAddOuenForLine}
                  onOpenEditModal={workspace.openEditModal}
                  onOpenSplitModal={workspace.openSplitModal}
                  onOpenMergeModal={workspace.openMergeModal}
                  canMergeNext={lineIndex + 1 < workspace.lyrics.length}
                  onOpenInsertModal={workspace.openInsertModal}
                  onRemoveLine={workspace.requestRemoveLine}
                  canRemoveLine={workspace.lyrics.length > 1}
                  hasOuen={hasOuen}
                />
              )
            : undefined
        }
      />
      </div>

      <Controls
        isPlaying={isPlaying}
        currentTime={currentTime}
        duration={duration}
        speed={speed}
        disabled={audio.effectiveAudioMissing}
        hasOuen={ouenCount > 0}
        ouenCount={ouenCount}
        activeOuenNumber={activeOuenNumber}
        isLoopingOuen={isLoopingOuen}
        onPrev={onPrev ? () => onPrev(isPlaying) : undefined}
        onNext={onNext ? () => onNext(isPlaying) : undefined}
        onPrevOuen={() => {
          triggerFollow();
          handlePrevOuen();
        }}
        onNextOuen={() => {
          triggerFollow();
          handleNextOuen();
        }}
        onToggleLoopOuen={() => {
          triggerFollow();
          handleToggleLoopOuen();
        }}
        onTogglePlay={togglePlay}
        onSeekTo={seekTo}
        onSeekBy={seekBy}
        onSpeedChange={setSpeed}
        repeatMode={repeatMode}
        onCycleRepeatMode={onCycleRepeatMode}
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
            open={workspace.ouenEditorOpen}
            ouenPoints={workspace.ouenPoints}
            gestures={gestures}
            currentTime={currentTime}
            draftRange={workspace.draftOuenRange}
            onClose={workspace.closeOuenEditor}
            onAddOuen={workspace.addOuen}
            onRemoveOuen={workspace.removeOuen}
            onUpdateOuen={workspace.updateOuen}
            onUpdateOuenTime={workspace.updateOuenTime}
            onUpdateLyricText={workspace.updateLyricText}
            onSeek={workspace.seekAndCloseOuenEditor}
          />
          <LyricLineModal
            modal={workspace.lyricModal}
            currentTime={currentTime}
            onClose={workspace.closeLyricModal}
            onConfirmEdit={workspace.confirmEdit}
            onConfirmSplit={workspace.splitLine}
            onConfirmMerge={workspace.mergeLines}
            onConfirmInsert={workspace.insertLine}
            onConfirmDelete={workspace.deleteLine}
          />
        </>
      )}
    </div>
  );
}
