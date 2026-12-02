import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { LoadedSong } from "../data/load";

interface SongListProps {
  songs: LoadedSong[];
  devMode: boolean;
  lastSelectedId?: string | null;
  onToggleDevMode: () => void;
  onSelect: (id: string) => void;
}

type DevFilter = "all" | "wip" | "done";

export function SongList({ songs, devMode, lastSelectedId, onToggleDevMode, onSelect }: SongListProps) {
  const [query, setQuery] = useState("");
  const [devFilter, setDevFilter] = useState<DevFilter>("all");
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

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return songs.filter(({ meta, song }) => {
      if (q) {
        const matchTitle = meta.title.toLowerCase().includes(q);
        const matchAlias = meta.alias?.toLowerCase().includes(q) ?? false;
        if (!matchTitle && !matchAlias) return false;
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
  }, [songs, query, devMode, devFilter]);

  const isFiltering = query.trim().length > 0 || (devMode && devFilter !== "all");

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
              placeholder="搜尋歌曲（支援日文／英文別名，按 / 快速搜尋）..."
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

            return (
              <button
                key={meta.id}
                type="button"
                data-song-id={meta.id}
                className="song-item"
                style={
                  {
                    "--song-accent": meta.themeColor ?? "#d19f00",
                    "--song-ink": meta.themeInk ?? "#ffffff",
                  } as CSSProperties
                }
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
                  {audioMissing && <span className="song-status missing">缺音檔</span>}
                  {!devMode && !audioMissing && (
                    <span className="song-arrow" aria-hidden="true">
                      →
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
