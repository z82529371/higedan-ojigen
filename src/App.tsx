import { useCallback, useEffect, useState } from "react";
import { resolveSetlistNavigation, findNextPlayableSongId } from "./data/setlist";
import { useAppSongs } from "./data/useAppSongs";
import {
  cycleRepeatMode,
  loadPreferences,
  savePreferences,
  toggleMySetlistId,
  type UserPreferences,
} from "./data/preferences";
import { GuideModal } from "./components/GuideModal";
import { Player } from "./components/Player";
import { SongList } from "./components/SongList";
import { UpdatePrompt } from "./components/UpdatePrompt";
import { useRouteState } from "./routing";
import { canHandleGlobalShortcut } from "./time/playback";

export default function App() {
  const { selectedId, devMode, navigateSong, toggleDevMode } = useRouteState();
  const { data, error, updateSong: handleSongUpdated, moveSong: handleMoveSong, reorderSong: handleReorderSong } = useAppSongs(selectedId);

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (!canHandleGlobalShortcut(e, { allowRangeInput: true })) return;
      if (e.key.toLowerCase() === "d") {
        e.preventDefault();
        toggleDevMode();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggleDevMode]);
  const [lastSongId, setLastSongId] = useState<string | null>(null);
  const [prefs, setPrefs] = useState<UserPreferences>(() => loadPreferences());
  const [guideOpen, setGuideOpen] = useState(() => !loadPreferences().hasSeenGuide);
  const [playFromMySetlist, setPlayFromMySetlist] = useState(false);
  const [autoPlayNext, setAutoPlayNext] = useState(false);

  const updatePrefs = useCallback((updater: (prev: UserPreferences) => UserPreferences) => {
    setPrefs((prev) => {
      const next = updater(prev);
      savePreferences(next);
      return next;
    });
  }, []);

  const handleCloseGuide = useCallback(() => {
    setGuideOpen(false);
    updatePrefs((prev) => (prev.hasSeenGuide ? prev : { ...prev, hasSeenGuide: true }));
  }, [updatePrefs]);

  const handleToggleMySetlist = useCallback(
    (songId: string) => updatePrefs((prev) => toggleMySetlistId(prev, songId)),
    [updatePrefs],
  );

  const handleCycleRepeatMode = useCallback(
    () => updatePrefs((prev) => ({ ...prev, repeatMode: cycleRepeatMode(prev.repeatMode) })),
    [updatePrefs],
  );

  useEffect(() => {
    if (selectedId) {
      setLastSongId(selectedId);
      window.scrollTo(0, 0);
    }
  }, [selectedId]);

  if (error) {
    return (
      <div className="setlist-page">
        <div className="song-notice">資料載入失敗：{error}</div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="setlist-page loading-page" aria-busy="true" aria-live="polite">
        <section className="loading-slip">
          <div className="loading-slip-top">
            <span className="setlist-kicker">
              <svg className="mustache-icon" viewBox="0 0 36 14" aria-hidden="true">
                <path
                  d="M18 5.5C15.5 1.5 10.5 0.5 7 3.5C4.5 5.6 2.5 6.2 0.5 5.2C1.2 9 4.8 12.2 9.5 11.5C13.2 11 16 8.5 18 7C20 8.5 22.8 11 26.5 11.5C31.2 12.2 34.8 9 35.5 5.2C33.5 6.2 31.5 5.6 29 3.5C25.5 0.5 20.5 1.5 18 5.5Z"
                  fill="currentColor"
                />
              </svg>
              <span>LOADING SETLIST</span>
            </span>
            <span className="loading-eq" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
          </div>
          <p className="loading-title">
            {selectedId ? "正在載入歌曲與應援時間軸…" : "正在準備歌單與應援資料…"}
          </p>
          <div className="loading-skeleton-list" aria-hidden="true">
            <div className="loading-skeleton-row">
              <span className="loading-skeleton-cover" />
              <span className="loading-skeleton-lines">
                <span className="loading-skeleton-line wide" />
                <span className="loading-skeleton-line short" />
              </span>
            </div>
            <div className="loading-skeleton-row">
              <span className="loading-skeleton-cover" />
              <span className="loading-skeleton-lines">
                <span className="loading-skeleton-line mid" />
                <span className="loading-skeleton-line short" />
              </span>
            </div>
            <div className="loading-skeleton-row">
              <span className="loading-skeleton-cover" />
              <span className="loading-skeleton-lines">
                <span className="loading-skeleton-line wide" />
                <span className="loading-skeleton-line short" />
              </span>
            </div>
          </div>
        </section>
      </div>
    );
  }

  const selected = data.songs.find((s) => s.meta.id === selectedId);
  if (selected) {
    const { navSongs, index, entries } = resolveSetlistNavigation(
      data.songs,
      selectedId!,
      prefs.mySetlistIds,
      playFromMySetlist,
    );
    const nextPlayableId = findNextPlayableSongId(navSongs, selected.meta.id);
    return (
      <>
        <Player
          key={selected.song.id}
          song={selected.song}
          meta={selected.meta}
          gestures={data.gestures}
          devMode={devMode}
          onToggleDevMode={toggleDevMode}
          audioMissing={selected.audioMissing}
          songList={entries}
          inMySetlist={prefs.mySetlistIds.includes(selected.meta.id)}
          onToggleMySetlist={() => handleToggleMySetlist(selected.meta.id)}
          repeatMode={prefs.repeatMode}
          onCycleRepeatMode={handleCycleRepeatMode}
          autoPlay={autoPlayNext}
          onAutoNext={
            nextPlayableId && nextPlayableId !== selected.meta.id
              ? () => {
                  setAutoPlayNext(true);
                  navigateSong(nextPlayableId);
                }
              : undefined
          }
          onOpenGuide={() => setGuideOpen(true)}
          onPrev={
            index > 0
              ? (preservePlaying) => {
                  setAutoPlayNext(Boolean(preservePlaying));
                  navigateSong(navSongs[index - 1].meta.id);
                }
              : undefined
          }
          onNext={
            index < navSongs.length - 1
              ? (preservePlaying) => {
                  setAutoPlayNext(Boolean(preservePlaying));
                  navigateSong(navSongs[index + 1].meta.id);
                }
              : undefined
          }
          onSongUpdated={handleSongUpdated}
          onSelectSong={(id) => {
            setAutoPlayNext(false);
            navigateSong(id);
          }}
          onBack={() => {
            setAutoPlayNext(false);
            setPlayFromMySetlist(false);
            navigateSong(null);
          }}
        />
        <GuideModal open={guideOpen} onClose={handleCloseGuide} />
        <UpdatePrompt />
      </>
    );
  }

  return (
    <>
      <SongList
        songs={data.songs}
        devMode={devMode}
        lastSelectedId={lastSongId}
        prefs={prefs}
        onToggleMySetlist={handleToggleMySetlist}
        onMoveSong={devMode ? handleMoveSong : undefined}
        onReorderSong={devMode ? handleReorderSong : undefined}
        onOpenGuide={() => setGuideOpen(true)}
        onToggleDevMode={toggleDevMode}
        onSelect={(id, fromMySetlist) => {
          setPlayFromMySetlist(Boolean(fromMySetlist));
          navigateSong(id);
        }}
      />
      <GuideModal open={guideOpen} onClose={handleCloseGuide} />
      <UpdatePrompt />
    </>
  );
}
