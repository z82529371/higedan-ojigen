import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { loadAppData, probeAllAudio, type AppData } from "./data/load";
import {
  loadPreferences,
  moveMySetlistId,
  resolveOrderedSongs,
  savePreferences,
  toggleMySetlistId,
  togglePracticedId,
  type SetlistMode,
  type UserPreferences,
} from "./data/preferences";
import { GuideModal } from "./components/GuideModal";
import { Player } from "./components/Player";
import { SongList } from "./components/SongList";
import { UpdatePrompt } from "./components/UpdatePrompt";
import { useRouteState } from "./routing";

export default function App() {
  const [data, setData] = useState<AppData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { selectedId, devMode, navigateSong, toggleDevMode } = useRouteState();
  const [lastSongId, setLastSongId] = useState<string | null>(null);
  const [prefs, setPrefs] = useState<UserPreferences>(() => loadPreferences());
  const [guideOpen, setGuideOpen] = useState(() => !loadPreferences().hasSeenGuide);
  const initialSelectedIdRef = useRef(selectedId);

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

  const handleTogglePracticed = useCallback(
    (songId: string) => updatePrefs((prev) => togglePracticedId(prev, songId)),
    [updatePrefs],
  );

  const handleToggleMySetlist = useCallback(
    (songId: string) => updatePrefs((prev) => toggleMySetlistId(prev, songId)),
    [updatePrefs],
  );

  const handleMoveMySetlist = useCallback(
    (songId: string, direction: -1 | 1) => updatePrefs((prev) => moveMySetlistId(prev, songId, direction)),
    [updatePrefs],
  );

  const handleSetSetlistMode = useCallback(
    (mode: SetlistMode) =>
      updatePrefs((prev) => ({
        ...prev,
        activeSetlistMode: mode === "my" && prev.mySetlistIds.length > 0 ? "my" : "default",
      })),
    [updatePrefs],
  );

  const activeSongs = useMemo(
    () => (data ? resolveOrderedSongs(data.songs, prefs) : []),
    [data, prefs],
  );

  useEffect(() => {
    if (selectedId) {
      setLastSongId(selectedId);
      window.scrollTo(0, 0);
    }
  }, [selectedId]);

  useEffect(() => {
    let cancelled = false;
    loadAppData()
      .then((loaded) => {
        if (!cancelled) {
          setData(loaded);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : String(err));
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const hasLoaded = data !== null;
  useEffect(() => {
    if (!hasLoaded) return;
    let cancelled = false;
    void probeAllAudio(
      data.songs,
      initialSelectedIdRef.current,
      (results) => {
        const byId = new Map(results.map((r) => [r.id, r]));
        setData((prev) => {
          if (!prev) return prev;
          let changed = false;
          const nextSongs = prev.songs.map((entry) => {
            const res = byId.get(entry.meta.id);
            if (!res) return entry;
            if (entry.audioMissing === res.audioMissing && entry.song.audio === res.audio) {
              return entry;
            }
            changed = true;
            return {
              ...entry,
              audioMissing: res.audioMissing,
              song: entry.song.audio === res.audio ? entry.song : { ...entry.song, audio: res.audio },
            };
          });
          return changed ? { ...prev, songs: nextSongs } : prev;
        });
      },
      () => cancelled,
    );
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasLoaded]);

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
    const navSongs = activeSongs.some((s) => s.meta.id === selectedId) ? activeSongs : data.songs;
    const index = navSongs.findIndex((s) => s.meta.id === selectedId);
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
          songList={navSongs.map(({ meta, song: entrySong, audioMissing: missing }) => ({
            id: meta.id,
            title: meta.title,
            alias: meta.alias,
            coverUrl: meta.coverUrl,
            themeColor: meta.themeColor,
            themeInk: meta.themeInk,
            audioMissing: missing,
            hasOuen: entrySong.ouenPoints.length > 0,
          }))}
          isPracticed={prefs.practicedIds.includes(selected.meta.id)}
          inMySetlist={prefs.mySetlistIds.includes(selected.meta.id)}
          onTogglePracticed={() => handleTogglePracticed(selected.meta.id)}
          onToggleMySetlist={() => handleToggleMySetlist(selected.meta.id)}
          onOpenGuide={() => setGuideOpen(true)}
          onPrev={index > 0 ? () => navigateSong(navSongs[index - 1].meta.id) : undefined}
          onNext={index < navSongs.length - 1 ? () => navigateSong(navSongs[index + 1].meta.id) : undefined}
          onSelectSong={(id) => navigateSong(id)}
          onBack={() => navigateSong(null)}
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
        onTogglePracticed={handleTogglePracticed}
        onToggleMySetlist={handleToggleMySetlist}
        onMoveMySetlist={handleMoveMySetlist}
        onSetSetlistMode={handleSetSetlistMode}
        onOpenGuide={() => setGuideOpen(true)}
        onToggleDevMode={toggleDevMode}
        onSelect={(id) => navigateSong(id)}
      />
      <GuideModal open={guideOpen} onClose={handleCloseGuide} />
      <UpdatePrompt />
    </>
  );
}
