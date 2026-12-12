import { useEffect, useRef, type CSSProperties } from "react";
import type { SetlistEntry } from "../types";

interface SetlistDrawerProps {
  open: boolean;
  entries: SetlistEntry[];
  currentId: string;
  onClose: () => void;
  onSelect: (id: string) => void;
}

export function SetlistDrawer({ open, entries, currentId, onClose, onSelect }: SetlistDrawerProps) {
  const activeItemRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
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

  return (
    <div
      className={`setlist-drawer-backdrop${open ? " open" : ""}`}
      onClick={onClose}
      aria-hidden={!open}
      inert={!open}
    >
      <aside className="setlist-drawer" onClick={(e) => e.stopPropagation()} aria-label="歌單">
        <div className="setlist-drawer-header">
          <div className="setlist-drawer-title-group">
            <span className="setlist-drawer-kicker">SETLIST</span>
            <div className="setlist-drawer-title-row">
              <h2>曲目</h2>
              <span className="setlist-drawer-total">{entries.length} 首</span>
            </div>
          </div>
          <button type="button" className="setlist-drawer-close" onClick={onClose} aria-label="關閉歌單">
            ×
          </button>
        </div>

        <ul className="setlist-drawer-list">
          {entries.map((entry, idx) => {
            const number = String(idx + 1).padStart(2, "0");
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
      </aside>
    </div>
  );
}
