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

export function readClampedVisibleCenterScrollTop(el: HTMLElement): number {
  const metrics = readLyricsViewportMetrics(el);
  const rawTarget = computeVisibleCenterScrollTop({
    ...metrics,
    currentScrollY: window.scrollY,
  });
  const docHeight = document.documentElement?.scrollHeight ?? 0;
  const maxScrollY = Math.max(0, docHeight - metrics.viewportHeight);
  return maxScrollY > 0 ? Math.min(rawTarget, maxScrollY) : rawTarget;
}

export interface SpringScrollController {
  scrollTo: (targetTop: number) => void;
  cancel: () => void;
  isAnimating: () => boolean;
}

export interface SpringScrollOptions {
  omega?: number;
  minDeltaPx?: number;
  onFrame?: () => void;
  onComplete?: () => void;
}

/**
 * Creates an interruptible, critically-damped spring scroll controller for
 * `window`. Updating the target mid-flight preserves current position and
 * velocity so consecutive lyric switches glide continuously without braking.
 */
export function createSpringScrollController({
  omega = 10.5,
  minDeltaPx = 4,
  onFrame,
  onComplete,
}: SpringScrollOptions = {}): SpringScrollController {
  let rafId = 0;
  let animating = false;
  let pos = 0;
  let vel = 0;
  let target = 0;
  let lastTime = 0;

  const stop = () => {
    animating = false;
    vel = 0;
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
  };

  const step = (now: number) => {
    if (!animating) return;
    const dt = lastTime > 0 ? Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000)) : 1 / 60;
    lastTime = now;

    const disp = pos - target;
    const exp = Math.exp(-omega * dt);
    const term = vel + omega * disp;
    const newDisp = (disp + term * dt) * exp;
    const newVel = (vel - term * omega * dt) * exp;

    pos = target + newDisp;
    vel = newVel;

    if (Math.abs(newDisp) < 0.5 && Math.abs(vel) < 2) {
      window.scrollTo({ top: target, behavior: "auto" });
      onFrame?.();
      stop();
      onComplete?.();
      return;
    }

    window.scrollTo({ top: pos, behavior: "auto" });
    onFrame?.();
    rafId = window.requestAnimationFrame(step);
  };

  return {
    scrollTo(targetTop: number) {
      target = Math.max(0, targetTop);
      if (animating) return;

      pos = window.scrollY;
      if (Math.abs(target - pos) < minDeltaPx) {
        onComplete?.();
        return;
      }

      vel = 0;
      animating = true;
      lastTime = performance.now();
      rafId = window.requestAnimationFrame(step);
    },
    cancel() {
      stop();
    },
    isAnimating() {
      return animating;
    },
  };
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
