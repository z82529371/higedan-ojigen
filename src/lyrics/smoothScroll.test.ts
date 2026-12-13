// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import {
  computeVisibleCenterScrollTop,
  easeOutCubic,
  isElementFullyInBounds,
  smoothScrollToElement,
} from "./smoothScroll";

describe("smoothScroll", () => {
  it("computes scrollTop centered between top sticky header and bottom control bar", () => {
    // Viewport 800px, sticky header ends at y=160, bottom bar starts at y=660 -> visible center = 410
    // Element top=500, height=60 -> element center = 530 -> delta = +120 from scrollY=200 => 320
    const target = computeVisibleCenterScrollTop({
      elementTop: 500,
      elementHeight: 60,
      currentScrollY: 200,
      viewportHeight: 800,
      topObstacleBottom: 160,
      bottomObstacleTop: 660,
    });
    expect(target).toBe(320);

    // Clamps to 0 when target would be negative
    expect(
      computeVisibleCenterScrollTop({
        elementTop: 20,
        elementHeight: 40,
        currentScrollY: 10,
        viewportHeight: 800,
        topObstacleBottom: 160,
        bottomObstacleTop: 660,
      }),
    ).toBe(0);
  });

  it("checks whether an element is completely inside the unobstructed lyrics band", () => {
    const base = {
      viewportHeight: 800,
      topObstacleBottom: 160,
      bottomObstacleTop: 660,
    };

    expect(isElementFullyInBounds({ ...base, elementTop: 200, elementHeight: 48 })).toBe(true);
    expect(isElementFullyInBounds({ ...base, elementTop: 159.5, elementHeight: 48 })).toBe(true);
    expect(isElementFullyInBounds({ ...base, elementTop: 140, elementHeight: 48 })).toBe(false);
    expect(isElementFullyInBounds({ ...base, elementTop: 620, elementHeight: 48 })).toBe(false);
    expect(isElementFullyInBounds({ ...base, elementTop: 700, elementHeight: 48 })).toBe(false);
  });

  it("uses easeOutCubic curve and supports cancelling mid-animation", () => {
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(1)).toBe(1);
    expect(easeOutCubic(0.5)).toBeGreaterThan(0.5);

    const scrollToSpy = vi.fn();
    const originalScrollTo = window.scrollTo;
    window.scrollTo = scrollToSpy;

    const rafSpy = vi.spyOn(window, "requestAnimationFrame").mockImplementation(() => 42);
    const cancelRafSpy = vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});

    try {
      const el = document.createElement("div");
      el.getBoundingClientRect = () => ({
        top: 500,
        bottom: 560,
        left: 0,
        right: 300,
        width: 300,
        height: 60,
        x: 0,
        y: 500,
        toJSON: () => ({}),
      });

      const onTick = vi.fn();
      const cancel = smoothScrollToElement(el, { durationMs: 400, onFrame: onTick });

      expect(rafSpy).toHaveBeenCalledTimes(1);
      // Mid-animation frame
      const step = rafSpy.mock.calls[0]?.[0];
      step?.(performance.now() + 200);
      expect(onTick).toHaveBeenCalled();
      expect(scrollToSpy).toHaveBeenCalled();

      cancel();
      expect(cancelRafSpy).toHaveBeenCalledWith(42);
    } finally {
      window.scrollTo = originalScrollTo;
      rafSpy.mockRestore();
      cancelRafSpy.mockRestore();
    }
  });
});
