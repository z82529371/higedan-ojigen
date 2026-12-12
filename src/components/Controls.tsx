import { memo } from "react";
import { formatTime } from "../time/format";

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5];

interface ControlsProps {
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  speed: number;
  disabled: boolean;
  hasOuen?: boolean;
  ouenCount?: number;
  activeOuenNumber?: number | null;
  isLoopingOuen?: boolean;
  onPrev?: () => void;
  onNext?: () => void;
  onPrevOuen?: () => void;
  onNextOuen?: () => void;
  onToggleLoopOuen?: () => void;
  onTogglePlay: () => void;
  onSeekTo: (time: number) => void;
  onSeekBy: (delta: number) => void;
  onReplay: () => void;
  onSpeedChange: (speed: number) => void;
}

function nextSpeed(current: number): number {
  const i = SPEEDS.indexOf(current);
  return SPEEDS[(i + 1) % SPEEDS.length];
}

export const Controls = memo(function Controls({
  isPlaying,
  currentTime,
  duration,
  speed,
  disabled,
  hasOuen = false,
  ouenCount = 0,
  activeOuenNumber = null,
  isLoopingOuen = false,
  onPrev,
  onNext,
  onPrevOuen,
  onNextOuen,
  onToggleLoopOuen,
  onTogglePlay,
  onSeekTo,
  onSeekBy,
  onReplay,
  onSpeedChange,
}: ControlsProps) {
  const max = duration || 0;
  const ouenStatusLabel =
    ouenCount > 0 && activeOuenNumber !== null
      ? isLoopingOuen
        ? `重複第 ${activeOuenNumber}/${ouenCount} 段`
        : `第 ${activeOuenNumber}/${ouenCount} 段應援`
      : "跳到應援處";

  return (
    <nav className="song-bottom-bar">
      {hasOuen && (
        <div className="controls-ouen-bar" role="group" aria-label="應援練習">
          <span className={`controls-ouen-label${isLoopingOuen ? " looping" : ""}`}>
            {ouenStatusLabel}
          </span>
          <div className="controls-ouen-actions">
            <button
              type="button"
              className="controls-ouen-btn"
              onClick={onPrevOuen}
              disabled={disabled || !onPrevOuen}
              aria-label="上個應援"
              title="跳到上個應援前 3 秒開始準備"
            >
              <svg className="controls-ouen-icon" viewBox="0 0 16 16" aria-hidden="true">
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
            <button
              type="button"
              className={`controls-ouen-btn${isLoopingOuen ? " active" : ""}`}
              aria-pressed={isLoopingOuen}
              aria-label={isLoopingOuen ? "重複中" : "重複這段"}
              onClick={onToggleLoopOuen}
              disabled={disabled || !onToggleLoopOuen}
              title="反覆重播目前這個應援點（含前 3 秒準備）"
            >
              <svg className="controls-ouen-icon" viewBox="0 0 16 16" aria-hidden="true">
                <path
                  d="M12.5 5.5A4.8 4.8 0 0 0 3.7 5M3.5 10.5A4.8 4.8 0 0 0 12.3 11"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
                <path
                  d="M10.5 5.8H13V3.3M5.5 10.2H3V12.7"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
            <button
              type="button"
              className="controls-ouen-btn"
              onClick={onNextOuen}
              disabled={disabled || !onNextOuen}
              aria-label="下個應援"
              title="跳到下個應援前 3 秒開始準備"
            >
              <svg className="controls-ouen-icon" viewBox="0 0 16 16" aria-hidden="true">
                <path
                  d="M6 3.5L10.5 8L6 12.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          </div>
        </div>
      )}
      <div className="controls-progress-row">
        <input
          type="range"
          className="controls-seek"
          min={0}
          max={max}
          step={0.1}
          value={Math.min(currentTime, max)}
          onChange={(e) => onSeekTo(Number(e.target.value))}
          onPointerUp={(e) => e.currentTarget.blur()}
          disabled={disabled}
          aria-label="播放進度"
        />
        <span className="controls-time">
          {formatTime(currentTime)} / {formatTime(duration)}
        </span>
      </div>
      <div className="controls-buttons">
        <button
          type="button"
          className="controls-icon-btn"
          onClick={onReplay}
          disabled={disabled}
          aria-label="從頭重播"
          title="從頭重播"
        >
          <svg className="controls-play-svg" viewBox="0 0 16 16" aria-hidden="true">
            <path
              d="M3.5 7.5A4.8 4.8 0 1 1 5 11.2"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
            <path
              d="M2.2 4.8V7.8H5.2"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
        <div className="controls-transport">
          <button
            type="button"
            className="controls-icon-btn"
            onClick={onPrev}
            disabled={disabled || !onPrev}
            aria-label="上一首"
            title="上一首"
          >
            ⏮
          </button>
          <button
            type="button"
            onClick={() => onSeekBy(-5)}
            disabled={disabled}
            aria-label="倒退 5 秒"
            title="倒退 5 秒 (←)"
          >
            −5
          </button>
          <button
            type="button"
            className="controls-play"
            onClick={onTogglePlay}
            disabled={disabled}
            aria-label={isPlaying ? "暫停" : "播放"}
            title={isPlaying ? "暫停 (空白鍵)" : "播放 (空白鍵)"}
          >
            {isPlaying ? (
              <svg className="controls-play-svg" viewBox="0 0 16 16" aria-hidden="true">
                <rect x="4" y="3" width="2.8" height="10" rx="0.6" fill="currentColor" />
                <rect x="9.2" y="3" width="2.8" height="10" rx="0.6" fill="currentColor" />
              </svg>
            ) : (
              <svg className="controls-play-svg" viewBox="0 0 16 16" aria-hidden="true">
                <polygon points="4.5,3 13,8 4.5,13" fill="currentColor" />
              </svg>
            )}
          </button>
          <button
            type="button"
            onClick={() => onSeekBy(5)}
            disabled={disabled}
            aria-label="前進 5 秒"
            title="前進 5 秒 (→)"
          >
            +5
          </button>
          <button
            type="button"
            className="controls-icon-btn"
            onClick={onNext}
            disabled={disabled || !onNext}
            aria-label="下一首"
            title="下一首"
          >
            ⏭
          </button>
        </div>
        <button
          type="button"
          className="controls-speed"
          onClick={() => onSpeedChange(nextSpeed(speed))}
          disabled={disabled}
          title="播放速度"
        >
          {speed}x
        </button>
      </div>
    </nav>
  );
});