import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { SetlistEntry } from "../types";

interface SetlistDrawerProps {
  open: boolean;
  entries: SetlistEntry[];
  currentId: string;
  onClose: () => void;
  onSelect: (id: string) => void;
}

export function SetlistDrawer({ open, entries, currentId, onClose, onSelect }: SetlistDrawerProps) {
  const [query, setQuery] = useState("");
  const activeItemRef = useRef<HTMLButtonElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }
    const rafId = requestAnimationFrame(() => {
      activeItemRef.current?.scrollIntoView({ block: "center" });
    });
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  const indexedEntries = useMemo(
    () => entries.map((entry, idx) => ({ entry, number: String(idx + 1).padStart(2, "0") })),
    [entries],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return indexedEntries;
    return indexedEntries.filter(({ entry }) => {
      const matchTitle = entry.title.toLowerCase().includes(q);
      const matchAlias = entry.alias?.toLowerCase().includes(q) ?? false;
      return matchTitle || matchAlias;
    });
  }, [indexedEntries, query]);

  return (
    <div
      className={`setlist-drawer-backdrop${open ? " open" : ""}`}
      onClick={onClose}
      aria-hidden={!open}
      inert={!open}
    >
      <aside className="setlist-drawer" onClick={(e) => e.stopPropagation()} aria-label="曲目清單">
        <div className="setlist-drawer-header">
          <div className="setlist-drawer-title-group">
            <span className="setlist-drawer-kicker">SETLIST</span>
            <div className="setlist-drawer-title-row">
              <h2>曲目</h2>
              <span className="setlist-drawer-total">
                {query.trim() ? `${filtered.length}/${entries.length}` : `${entries.length} 首`}
              </span>
            </div>
          </div>
          <button type="button" className="setlist-drawer-close" onClick={onClose} aria-label="關閉歌單">
            ×
          </button>
        </div>

        <div className="setlist-drawer-search-wrap">
          <input
            ref={searchRef}
            type="search"
            className="setlist-drawer-search"
            placeholder="快速篩選曲目（日文／英文別名）..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query.length > 0 && (
            <button
              type="button"
              className="setlist-drawer-search-clear"
              onClick={() => {
                setQuery("");
                searchRef.current?.focus();
              }}
              aria-label="清除搜尋"
            >
              ×
            </button>
          )}
        </div>

        {filtered.length === 0 ? (
          <div className="setlist-drawer-empty">找不到符合「{query.trim()}」的曲目</div>
        ) : (
          <ul className="setlist-drawer-list">
            {filtered.map(({ entry, number }) => {
              const isActive = entry.id === currentId;
              return (
                <li key={entry.id}>
                  <button
                    ref={isActive ? activeItemRef : undefined}
                    type="button"
                    className={`setlist-drawer-item${isActive ? " active" : ""}${entry.audioMissing ? " missing" : ""}`}
                    style={
                      {
                        "--drawer-accent": entry.themeColor ?? "#d19f00",
                        "--drawer-ink": entry.themeInk ?? "#ffffff",
                      } as CSSProperties
                    }
                    onClick={() => onSelect(entry.id)}
                  >
                    <span className="setlist-drawer-num">{number}</span>
                    <span className="setlist-drawer-cover-wrap" aria-hidden="true">
                      <span className="setlist-drawer-cover-fallback">♪</span>
                      {entry.coverUrl && (
                        <img
                          className="setlist-drawer-cover"
                          src={entry.coverUrl}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          onError={(e) => {
                            e.currentTarget.style.display = "none";
                          }}
                        />
                      )}
                    </span>
                    <span className="setlist-drawer-text">
                      <span className="setlist-drawer-name">{entry.title}</span>
                      {entry.alias && <span className="setlist-drawer-alias">{entry.alias}</span>}
                    </span>
                    <span className="setlist-drawer-right">
                      {isActive && <span className="setlist-drawer-playing">目前</span>}
                      {entry.audioMissing && <span className="setlist-drawer-status">缺音檔</span>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </aside>
    </div>
  );
}
