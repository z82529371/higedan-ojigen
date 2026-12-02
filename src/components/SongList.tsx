import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { LoadedSong } from "../data/load";
import type { SetlistMode, UserPreferences } from "../data/preferences";

interface SongListProps {
  songs: LoadedSong[];
  devMode: boolean;
  lastSelectedId?: string | null;
  prefs?: UserPreferences;
  onTogglePracticed?: (id: string) => void;
  onToggleMySetlist?: (id: string) => void;
  onMoveMySetlist?: (id: string, direction: -1 | 1) => void;
  onSetSetlistMode?: (mode: SetlistMode) => void;
  onOpenGuide?: () => void;
  onToggleDevMode: () => void;
  onSelect: (id: string) => void;
}

type DevFilter = "all" | "wip" | "done";
type FanFilter = "all" | "ouen" | "my" | "practiced";

export function SongList({
  songs,
  devMode,
  lastSelectedId,
  prefs,
  onTogglePracticed,
  onToggleMySetlist,
  onMoveMySetlist,
  onSetSetlistMode,
  onOpenGuide,
  onToggleDevMode,
  onSelect,
}: SongListProps) {
  const [query, setQuery] = useState("");
  const [devFilter, setDevFilter] = useState<DevFilter>("all");
  const [fanFilter, setFanFilter] = useState<FanFilter>("all");
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!lastSelectedId) {
      window.scrollTo(0, 0);
      return;
    }
    const target = document.querySelector<HTMLElement>(
      `.song-item[data-song-id="${CSS.escape(lastSelectedId)}"]`,
    );
    if (target) {
      target.scrollIntoView({ block: "center", behavior: "instant" });
      target.focus({ preventScroll: true });
    } else {
      window.scrollTo(0, 0);
    }
  }, [lastSelectedId]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (e.key === "/" && tag !== "INPUT" && tag !== "TEXTAREA") {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === "Escape" && document.activeElement === searchInputRef.current) {
        setQuery("");
        searchInputRef.current?.blur();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const ouenStats = useMemo(() => {
    let withOuen = 0;
    const playable: LoadedSong[] = [];
    for (const item of songs) {
      if (item.song.ouenPoints.length > 0) withOuen++;
      if (!item.audioMissing) playable.push(item);
    }
    return { withOuen, playable };
  }, [songs]);

  const handleRandomPick = () => {
    const pool = ouenStats.playable.length > 0 ? ouenStats.playable : songs;
    if (pool.length === 0) return;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    onSelect(pick.meta.id);
  };

  const devStats = useMemo(() => {
    if (!devMode) return null;
    let emptyCount = 0;
    let doneCount = 0;
    let wipCount = 0;
    for (const { song } of songs) {
      const total = song.lyrics.length;
      const locked = song.lockedLines?.length ?? 0;
      if (total === 0) emptyCount++;
      else if (locked >= total) doneCount++;
      else wipCount++;
    }
    return { emptyCount, doneCount, wipCount };
  }, [devMode, songs]);

  const practicedSet = useMemo(() => new Set(prefs?.practicedIds ?? []), [prefs?.practicedIds]);
  const mySetlistIds = useMemo(() => prefs?.mySetlistIds ?? [], [prefs?.mySetlistIds]);
  const mySetlistSet = useMemo(() => new Set(mySetlistIds), [mySetlistIds]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let base: LoadedSong[] = songs;
    if (!devMode && fanFilter === "my" && prefs) {
      const byId = new Map(songs.map((s) => [s.meta.id, s]));
      base = mySetlistIds.map((id) => byId.get(id)).filter((s): s is LoadedSong => Boolean(s));
    }
    return base.filter(({ meta, song }) => {
      if (q) {
        const matchTitle = meta.title.toLowerCase().includes(q);
        const matchAlias = meta.alias?.toLowerCase().includes(q) ?? false;
        if (!matchTitle && !matchAlias) return false;
      }
      if (!devMode) {
        if (fanFilter === "ouen" && song.ouenPoints.length === 0) return false;
        if (fanFilter === "practiced" && !practicedSet.has(meta.id)) return false;
      }
      if (devMode && devFilter !== "all") {
        const total = song.lyrics.length;
        const locked = song.lockedLines?.length ?? 0;
        const isDone = total > 0 && locked >= total;
        if (devFilter === "done" && !isDone) return false;
        if (devFilter === "wip" && isDone) return false;
      }
      return true;
    });
  }, [songs, query, devMode, devFilter, fanFilter, prefs, mySetlistIds, practicedSet]);

  const isFiltering =
    query.trim().length > 0 ||
    (devMode ? devFilter !== "all" : fanFilter !== "all");

  return (
    <div className="setlist-page">
      <div className="setlist-sticky-wrap">
        <section className="setlist-header">
          <div className="setlist-spectrum" aria-hidden="true">
            {songs.map(({ meta }) => (
              <span
                key={meta.id}
                className="setlist-spectrum-seg"
                style={{ backgroundColor: meta.themeColor ?? "#d19f00" }}
              />
            ))}
          </div>
          <div className="setlist-top-row">
            <p className="setlist-kicker">
              <svg className="mustache-icon" viewBox="0 0 36 14" aria-hidden="true">
                <path
                  d="M18 5.5C15.5 1.5 10.5 0.5 7 3.5C4.5 5.6 2.5 6.2 0.5 5.2C1.2 9 4.8 12.2 9.5 11.5C13.2 11 16 8.5 18 7C20 8.5 22.8 11 26.5 11.5C31.2 12.2 34.8 9 35.5 5.2C33.5 6.2 31.5 5.6 29 3.5C25.5 0.5 20.5 1.5 18 5.5Z"
                  fill="currentColor"
                />
              </svg>
              <span>OFFICIAL HIGE DANDISM // LIVE OUEN</span>
            </p>
            <div className="setlist-top-actions">
              {onOpenGuide && (
                <button
                  type="button"
                  className="guide-trigger-btn"
                  onClick={onOpenGuide}
                  aria-label="開啟使用說明與圖例"
                  title="使用說明與應援圖例"
                >
                  ?
                </button>
              )}
              <button
                type="button"
                className="random-song-btn"
                onClick={handleRandomPick}
                disabled={songs.length === 0}
                title="隨機挑選一首歌曲開始練習"
              >
                隨機一首
              </button>
              {import.meta.env.DEV && (
                <button
                  type="button"
                  className={`dev-toggle-btn${devMode ? " active" : ""}`}
                  onClick={onToggleDevMode}
                >
                  {devMode ? "對齊模式：開" : "對齊模式"}
                </button>
              )}
            </div>
          </div>
          <h1>Official髭男dism 完整歌單</h1>
          <p className="setlist-subtitle">歌詞節奏同步 × 合唱・拍手・手勢應援練習本</p>
          <div className="song-search-wrap">
            <input
              ref={searchInputRef}
              type="search"
              className="song-search"
              placeholder="搜尋曲名或英文別名..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="setlist-ledger">
            <span className="setlist-ledger-count">
              {isFiltering
                ? `MATCHED ${filtered.length} / ${songs.length} TRACKS`
                : `${songs.length} TRACKS · ${ouenStats.withOuen} 首含應援`}
              {devStats && ` · 已完成 ${devStats.doneCount} · 待對齊 ${devStats.wipCount + devStats.emptyCount}`}
            </span>
            <div className="setlist-ledger-actions">
              {!devMode && (
                <div className="dev-filter-pills" role="group" aria-label="歌單篩選">
                  {(
                    [
                      ["all", "全部"],
                      ["ouen", "有應援"],
                      ["my", `我的歌單(${mySetlistIds.length})`],
                      ["practiced", `已練熟(${practicedSet.size})`],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      className={`dev-filter-pill${fanFilter === key ? " active" : ""}`}
                      onClick={() => setFanFilter(key)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
              {!devMode && mySetlistIds.length > 0 && onSetSetlistMode && (
                <button
                  type="button"
                  className={`dev-filter-pill${prefs?.activeSetlistMode === "my" ? " active" : ""}`}
                  onClick={() =>
                    onSetSetlistMode(prefs?.activeSetlistMode === "my" ? "default" : "my")
                  }
                  title="切換上一首／下一首與曲目抽屜所使用的歌單順序"
                >
                  {prefs?.activeSetlistMode === "my" ? "播放順序：我的歌單" : "播放順序：預設"}
                </button>
              )}
              {devMode && (
                <div className="dev-filter-pills" role="group" aria-label="對齊狀態篩選">
                  {(
                    [
                      ["all", "全部"],
                      ["wip", "待對齊"],
                      ["done", "已完成"],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      className={`dev-filter-pill${devFilter === key ? " active" : ""}`}
                      onClick={() => setDevFilter(key)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
              {isFiltering && (
                <button
                  type="button"
                  className="ledger-clear-btn"
                  onClick={() => {
                    setQuery("");
                    setDevFilter("all");
                    setFanFilter("all");
                  }}
                >
                  清除 ×
                </button>
              )}
            </div>
          </div>
        </section>
      </div>

      {filtered.length === 0 ? (
        <div className="song-empty-slip">找不到符合條件的歌曲。</div>
      ) : (
        <div className="song-list">
          {filtered.map(({ meta, song, audioMissing }, i) => {
            const total = song.lyrics.length;
            const locked = song.lockedLines?.length ?? 0;
            const pct = total > 0 ? Math.round((locked / total) * 100) : 0;
            const isPracticed = practicedSet.has(meta.id);
            const inMySetlist = mySetlistSet.has(meta.id);
            const myIndex = fanFilter === "my" ? mySetlistIds.indexOf(meta.id) : -1;

            return (
              <div
                key={meta.id}
                className="song-item-row"
                style={
                  {
                    "--song-accent": meta.themeColor ?? "#d19f00",
                    "--song-ink": meta.themeInk ?? "#ffffff",
                  } as CSSProperties
                }
              >
                <button
                  type="button"
                  data-song-id={meta.id}
                  className="song-item"
                  onClick={() => onSelect(meta.id)}
                >
                  <span className="song-accent-bar" aria-hidden="true" />
                  <span className="song-number">{String(i + 1).padStart(2, "0")}</span>
                  <span className="song-cover-wrap" aria-hidden="true">
                    <span className="song-cover-fallback">♪</span>
                    {meta.coverUrl && (
                      <img
                        className="song-cover"
                        src={meta.coverUrl}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        onError={(e) => {
                          e.currentTarget.style.display = "none";
                        }}
                      />
                    )}
                  </span>
                  <span className="song-title-stack">
                    <span className="song-name">{meta.title}</span>
                    {meta.alias && <span className="song-alias">{meta.alias}</span>}
                  </span>
                  <span className="song-item-badges">
                    {devMode &&
                      (total === 0 ? (
                        <span className="song-dev-badge empty">空歌詞</span>
                      ) : locked >= total ? (
                        <span className="song-dev-badge done">
                          100% ({locked}/{total})
                        </span>
                      ) : (
                        <span className="song-dev-badge wip">
                          {pct}% ({locked}/{total})
                        </span>
                      ))}
                    {!devMode && song.ouenPoints.length === 0 && (
                      <span className="song-status wip-ouen">應援編寫中</span>
                    )}
                    {audioMissing && <span className="song-status missing">缺音檔</span>}
                    {!devMode && !audioMissing && (
                      <span className="song-arrow" aria-hidden="true">
                        →
                      </span>
                    )}
                  </span>
                </button>
                {!devMode && (onTogglePracticed || onToggleMySetlist) && (
                  <div className="song-item-actions">
                    {fanFilter === "my" && onMoveMySetlist && myIndex >= 0 && (
                      <>
                        <button
                          type="button"
                          className="song-row-action-btn"
                          disabled={myIndex === 0}
                          onClick={() => onMoveMySetlist(meta.id, -1)}
                          aria-label={`上移 ${meta.title}`}
                          title="上移"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          className="song-row-action-btn"
                          disabled={myIndex === mySetlistIds.length - 1}
                          onClick={() => onMoveMySetlist(meta.id, 1)}
                          aria-label={`下移 ${meta.title}`}
                          title="下移"
                        >
                          ↓
                        </button>
                      </>
                    )}
                    {onTogglePracticed && (
                      <button
                        type="button"
                        className={`song-row-action-btn${isPracticed ? " active" : ""}`}
                        aria-pressed={isPracticed}
                        onClick={() => onTogglePracticed(meta.id)}
                        aria-label={isPracticed ? `取消已練熟 ${meta.title}` : `標記已練熟 ${meta.title}`}
                        title={isPracticed ? "已練熟（點擊取消）" : "標記已練熟"}
                      >
                        ✓
                      </button>
                    )}
                    {onToggleMySetlist && (
                      <button
                        type="button"
                        className={`song-row-action-btn${inMySetlist ? " active" : ""}`}
                        aria-pressed={inMySetlist}
                        onClick={() => onToggleMySetlist(meta.id)}
                        aria-label={inMySetlist ? `從我的歌單移除 ${meta.title}` : `加入我的歌單 ${meta.title}`}
                        title={inMySetlist ? "已加入我的歌單（點擊移除）" : "加入我的歌單"}
                      >
                        {inMySetlist ? "★" : "☆"}
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
