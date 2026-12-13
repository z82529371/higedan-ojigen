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

export interface VisibleBounds {
  topBound: number;
  bottomBound: number;
}

/**
 * Resolves the unobstructed vertical band between the sticky header and bottom
 * control bar, falling back to the full viewport when the band is too narrow.
 */
export function getVisibleVerticalBounds(
  viewportHeight: number,
  topObstacleBottom: number,
  bottomObstacleTop: number,
): VisibleBounds {
  const rawTop = Math.max(0, topObstacleBottom);
  const rawBottom = Math.min(viewportHeight, bottomObstacleTop);
  if (rawBottom - rawTop > 40) {
    return { topBound: rawTop, bottomBound: rawBottom };
  }
  return { topBound: 0, bottomBound: viewportHeight };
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
  const { topBound, bottomBound } = getVisibleVerticalBounds(
    viewportHeight,
    topObstacleBottom,
    bottomObstacleTop,
  );
  const visibleCenter = (topBound + bottomBound) / 2;
  const elementCenter = elementTop + elementHeight / 2;
  return Math.max(0, currentScrollY + elementCenter - visibleCenter);
}

/**
 * Returns true when an element's entire vertical span lies within the
 * unobstructed lyrics band (with a 1px tolerance for subpixel layout).
 */
export function isElementFullyInBounds({
  elementTop,
  elementHeight,
  viewportHeight,
  topObstacleBottom,
  bottomObstacleTop,
}: Omit<VisibleCenterInput, "currentScrollY">): boolean {
  const { topBound, bottomBound } = getVisibleVerticalBounds(
    viewportHeight,
    topObstacleBottom,
    bottomObstacleTop,
  );
  const elementBottom = elementTop + elementHeight;
  return elementTop >= topBound - 1 && elementBottom <= bottomBound + 1;
}

/**
 * Reads the visible vertical bounds between `.player-sticky-wrap` and `.song-bottom-bar`.
 */
export function getVisibleLyricsBounds(): {
  topBound: number;
  bottomBound: number;
  viewportHeight: number;
  stickyBottom: number;
  bottomBarTop: number;
} {
  const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
  const stickyBottom =
    document.querySelector(".player-sticky-wrap")?.getBoundingClientRect().bottom ?? 0;
  const bottomBarTop =
    document.querySelector(".song-bottom-bar")?.getBoundingClientRect().top ?? viewportHeight;
  const { topBound, bottomBound } = getVisibleVerticalBounds(
    viewportHeight,
    stickyBottom,
    bottomBarTop,
  );
  return { topBound, bottomBound, viewportHeight, stickyBottom, bottomBarTop };
}

function readLyricsViewportMetrics(el: HTMLElement) {
  const rect = el.getBoundingClientRect();
  const { viewportHeight, stickyBottom, bottomBarTop } = getVisibleLyricsBounds();
  return {
    elementTop: rect.top,
    elementHeight: rect.height,
    viewportHeight,
    topObstacleBottom: stickyBottom,
    bottomObstacleTop: bottomBarTop,
  };
}

/**
 * Returns true if `el` is completely visible between `.player-sticky-wrap`
 * and `.song-bottom-bar` in the current viewport.
 */
export function isElementInVisibleLyricsArea(el: HTMLElement): boolean {
  return isElementFullyInBounds(readLyricsViewportMetrics(el));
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
  const metrics = readLyricsViewportMetrics(el);
  const startTop = window.scrollY;
  const targetTop = computeVisibleCenterScrollTop({
    ...metrics,
    currentScrollY: startTop,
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
