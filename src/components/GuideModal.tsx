import { useEffect } from "react";
import { DisclaimerFooter } from "./DisclaimerFooter";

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
            </div>
            <div className="guide-legend-grid">
              <div className="guide-legend-row">
                <span className="ouen-legend-item chorus">
                  <span className="ouen-legend-dot" aria-hidden="true" />
                  合唱
                </span>
                <span className="guide-legend-text">跟著唱、接唱或喊口號（部分附拼音）</span>
              </div>
              <div className="guide-legend-row">
                <span className="ouen-legend-item gesture">
                  <span className="ouen-legend-dot" aria-hidden="true" />
                  手勢
                </span>
                <span className="guide-legend-text">比出對應手勢，命中字詞會標在上方</span>
              </div>
              <div className="guide-legend-row">
                <span className="ouen-legend-item clap">
                  <span className="ouen-legend-dot" aria-hidden="true" />
                  拍手
                </span>
                <span className="guide-legend-text">依節奏拍手，重疊時以合唱色彩優先</span>
              </div>
            </div>
          </section>

          <section className="guide-block">
            <div className="guide-block-head">
              <span className="guide-block-title">播放與練習</span>
            </div>
            <div className="guide-tips-grid">
              <div className="guide-tip">
                <span className="guide-tip-tag">準備 3s</span>
                <span>應援開始前 3 秒跳出準備倒數</span>
              </div>
              <div className="guide-tip">
                <span className="guide-tip-tag">&lt; / ↻ / &gt;</span>
                <span>跳至上／下段應援，或重複這段</span>
              </div>
              <div className="guide-tip">
                <span className="guide-tip-tag">點歌詞</span>
                <span>點任一句歌詞直接從該處播放</span>
              </div>
              <div className="guide-tip">
                <span className="guide-tip-tag">回到目前歌詞</span>
                <span>手動滑離目前歌詞時，點此快速跳回</span>
              </div>
              <div className="guide-tip">
                <span className="guide-tip-tag">1x / ±5</span>
                <span>0.5x–1.5x 調速與 5 秒快轉／倒退</span>
              </div>
              <div className="guide-tip">
                <span className="guide-tip-tag" aria-label="循環接播">
                  <svg className="controls-play-svg" viewBox="0 0 16 16" aria-hidden="true">
                    <path
                      d="M12.5 5.5A4.8 4.8 0 0 0 3.7 5M3.5 10.5A4.8 4.8 0 0 0 12.3 11"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.7"
                      strokeLinecap="round"
                    />
                    <path
                      d="M10.5 5.8H13V3.3M5.5 10.2H3V12.7"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.7"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </span>
                <span>切換清單循環、單首循環或播完即停</span>
              </div>
            </div>
          </section>

          <section className="guide-block">
            <div className="guide-block-head">
              <span className="guide-block-title">歌單與選曲</span>
            </div>
            <div className="guide-tips-grid">
              <div className="guide-tip">
                <span className="guide-tip-tag">☆ / ★</span>
                <span>收藏曲目至「我的歌單」，方便快速篩選</span>
              </div>
              <div className="guide-tip">
                <span className="guide-tip-tag">☰</span>
                <span>播放時展開歌單抽屜，隨時切換曲目</span>
              </div>
            </div>
          </section>

          <DisclaimerFooter className="guide-footer-note" />
        </div>
      </div>
    </div>
  );
}
