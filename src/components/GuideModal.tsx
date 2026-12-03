import { useEffect } from "react";

interface GuideModalProps {
  open: boolean;
  onClose: () => void;
}

export function GuideModal({ open, onClose }: GuideModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="ouen-modal-backdrop" onClick={onClose}>
      <div
        className="ouen-editor-panel ouen-modal guide-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="guide-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="guide-modal-header">
          <div className="setlist-drawer-title-group">
            <span className="setlist-drawer-kicker">LIVE GUIDE</span>
            <h2 id="guide-modal-title">使用說明</h2>
          </div>
          <button
            type="button"
            className="setlist-drawer-close"
            onClick={onClose}
            aria-label="關閉說明"
          >
            ×
          </button>
        </div>

        <div className="guide-modal-body">
          <section className="guide-block">
            <div className="guide-block-head">
              <span className="guide-block-title">應援色條與圖例</span>
              <span className="guide-block-meta">合唱 &gt; 手勢 &gt; 拍手</span>
            </div>
            <div className="guide-legend-grid">
              <div className="guide-legend-row">
                <span className="ouen-legend-item chorus">
                  <span className="ouen-legend-dot" aria-hidden="true" />
                  合唱
                </span>
                <span className="guide-legend-text">跟著唱、接唱或喊口號（附拼音）</span>
              </div>
              <div className="guide-legend-row">
                <span className="ouen-legend-item gesture">
                  <span className="ouen-legend-dot" aria-hidden="true" />
                  手勢
                </span>
                <span className="guide-legend-text">現場揮手，命中字詞會標在上方</span>
              </div>
              <div className="guide-legend-row">
                <span className="ouen-legend-item clap">
                  <span className="ouen-legend-dot" aria-hidden="true" />
                  拍手
                </span>
                <span className="guide-legend-text">依節奏拍手，間奏會獨立成列</span>
              </div>
            </div>
          </section>

          <section className="guide-block">
            <div className="guide-block-head">
              <span className="guide-block-title">播放與練習</span>
            </div>
            <div className="guide-tips-grid">
              <div className="guide-tip">
                <span className="guide-tip-tag">倒數 3 秒</span>
                <span>快到應援前 3 秒會跳出倒數準備</span>
              </div>
              <div className="guide-tip">
                <span className="guide-tip-tag">‹ / ↻ / ›</span>
                <span>跳去練上／下個應援，或重複這段</span>
              </div>
              <div className="guide-tip">
                <span className="guide-tip-tag">點歌詞</span>
                <span>點任一句歌詞就能直接從那裡播</span>
              </div>
            </div>
          </section>

          <section className="guide-block">
            <div className="guide-block-head">
              <span className="guide-block-title">個人歌單</span>
            </div>
            <div className="guide-tips-grid">
              <div className="guide-tip">
                <span className="guide-tip-tag">☆ / ★</span>
                <span>收藏曲目至「我的歌單」，方便快速篩選練習</span>
              </div>
            </div>
          </section>

          <footer className="guide-footer-note">
            <p>Official 髭男 dism 歌迷非官方非營利應援練習工具 · 資料整理自演出現場一手記錄與公開查證</p>
            <p>
              資料勘誤與作者 IG：
              <a
                href="https://www.instagram.com/higedan_live/"
                target="_blank"
                rel="noopener noreferrer"
              >
                @higedan_live
              </a>
            </p>
          </footer>
        </div>
      </div>
    </div>
  );
}
