export interface VisibleCenterInput {
  elementTop: number;
  elementHeight: number;
  currentScrollY: number;
  viewportHeight: number;
  topObstacleBottom: number;
  bottomObstacleTop: number;
}

export function easeOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - clamped, 3);
}

/**
 * Computes the `window.scrollY` target that centers an element within the
 * unobstructed vertical band between the sticky header and bottom control bar.
 */
export function computeVisibleCenterScrollTop({
  elementTop,
  elementHeight,
  currentScrollY,
  viewportHeight,
  topObstacleBottom,
  bottomObstacleTop,
}: VisibleCenterInput): number {
  const topBound = Math.max(0, topObstacleBottom);
  const bottomBound = Math.min(viewportHeight, bottomObstacleTop);
  const visibleCenter =
    bottomBound - topBound > 40 ? (topBound + bottomBound) / 2 : viewportHeight / 2;
  const elementCenter = elementTop + elementHeight / 2;
  return Math.max(0, currentScrollY + elementCenter - visibleCenter);
}

export interface SmoothScrollOptions {
  durationMs?: number;
  onFrame?: () => void;
  onComplete?: () => void;
}

/**
 * Smoothly scrolls `window` to center `el` in the visible lyrics area using
 * an interruptible `requestAnimationFrame` ease-out curve. Returns a cancel fn.
 */
export function smoothScrollToElement(
  el: HTMLElement,
  { durationMs = 420, onFrame, onComplete }: SmoothScrollOptions = {},
): () => void {
  const rect = el.getBoundingClientRect();
  const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
  const stickyBottom =
    document.querySelector(".player-sticky-wrap")?.getBoundingClientRect().bottom ?? 0;
  const bottomBarTop =
    document.querySelector(".song-bottom-bar")?.getBoundingClientRect().top ?? viewportHeight;

  const startTop = window.scrollY;
  const targetTop = computeVisibleCenterScrollTop({
    elementTop: rect.top,
    elementHeight: rect.height,
    currentScrollY: startTop,
    viewportHeight,
    topObstacleBottom: stickyBottom,
    bottomObstacleTop: bottomBarTop,
  });

  if (Math.abs(targetTop - startTop) < 1) {
    onComplete?.();
    return () => {};
  }

  let rafId = 0;
  let cancelled = false;
  const startTime = performance.now();

  const step = (now: number) => {
    if (cancelled) return;
    const progress = durationMs <= 0 ? 1 : Math.min(1, (now - startTime) / durationMs);
    const nextTop = startTop + (targetTop - startTop) * easeOutCubic(progress);
    window.scrollTo({ top: nextTop, behavior: "auto" });
    onFrame?.();
    if (progress < 1) {
      rafId = window.requestAnimationFrame(step);
    } else {
      onComplete?.();
    }
  };

  rafId = window.requestAnimationFrame(step);
  return () => {
    cancelled = true;
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
  };
}
