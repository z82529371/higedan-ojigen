// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ACTION_COLOR, buildBarBackground, getLineSeekTarget } from "../lyrics/projection";
import { LyricsArea } from "./LyricsArea";

afterEach(cleanup);

describe("LyricsArea", () => {
  it("computes seek target slightly inside line start and builds multi-action gradient bars", () => {
    expect(getLineSeekTarget({ start: 10, end: 14 })).toBe(10.02);
    expect(getLineSeekTarget({ start: 10, end: 10.02 })).toBe(10.01);

    expect(buildBarBackground([])).toBeUndefined();
    expect(buildBarBackground(["chorus"])).toBe(ACTION_COLOR.chorus);
    expect(buildBarBackground(["chorus", "clap"])).toBe(
      `linear-gradient(to bottom, ${ACTION_COLOR.chorus} 0.00%, ${ACTION_COLOR.chorus} 50.00%, ${ACTION_COLOR.clap} 50.00%, ${ACTION_COLOR.clap} 100.00%)`,
    );
  });

  it("seeks slightly inside clicked line and highlights active lines", () => {
    const onSeek = vi.fn();
    render(
      <LyricsArea
        lyrics={[
          { start: 1, end: 5, text: "first line" },
          { start: 5, end: 9, text: "second line" },
        ]}
        ouenPoints={[]}
        currentIndex={1}
        activeIndices={new Set([1])}
        currentTime={6}
        onSeek={onSeek}
      />,
    );

    const firstRow = screen.getByRole("button", { name: /first line/ });
    const secondRow = screen.getByRole("button", { name: /second line/ });
    expect(firstRow.className).toContain("dimmed");
    expect(secondRow.className).toContain("active");

    fireEvent.click(firstRow);
    expect(onSeek).toHaveBeenCalledWith(1.02);
  });

  it("uses instant scrollIntoView when prefers-reduced-motion is reduce", () => {
    const scrollSpy = vi.fn();
    Element.prototype.scrollIntoView = scrollSpy;
    const originalMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query === "(prefers-reduced-motion: reduce)",
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));

    try {
      render(
        <LyricsArea
          lyrics={[
            { start: 1, end: 5, text: "first line" },
            { start: 5, end: 9, text: "second line" },
          ]}
          ouenPoints={[]}
          currentIndex={1}
          activeIndices={new Set([1])}
          currentTime={6}
          onSeek={vi.fn()}
        />,
      );

      expect(scrollSpy).toHaveBeenCalledWith({ block: "center", behavior: "auto" });
    } finally {
      window.matchMedia = originalMatchMedia;
    }
  });

  it("pauses auto-scroll on manual scroll while playing and resumes via pill, lyric click, or followSignal", () => {
    const rafSpy = vi.spyOn(window, "requestAnimationFrame").mockImplementation(() => 1);
    const cancelRafSpy = vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});
    const rectSpy = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
      top: 900,
      bottom: 948,
      left: 0,
      right: 300,
      width: 300,
      height: 48,
      x: 0,
      y: 900,
      toJSON: () => ({}),
    });
    const onSeek = vi.fn();

    try {
      const { rerender } = render(
        <LyricsArea
          lyrics={[
            { start: 1, end: 5, text: "first line" },
            { start: 5, end: 9, text: "second line" },
            { start: 9, end: 13, text: "third line" },
          ]}
          ouenPoints={[]}
          currentIndex={0}
          activeIndices={new Set([0])}
          currentTime={2}
          isPlaying={true}
          followSignal={0}
          onSeek={onSeek}
        />,
      );

      rafSpy.mockClear();

      // User manually scrolls with wheel while playing
      fireEvent.wheel(window);
      const jumpBtn = screen.getByRole("button", { name: "回到目前歌詞" });
      expect(jumpBtn).toBeTruthy();

      // Advancing to next line while paused should NOT auto-scroll
      rerender(
        <LyricsArea
          lyrics={[
            { start: 1, end: 5, text: "first line" },
            { start: 5, end: 9, text: "second line" },
            { start: 9, end: 13, text: "third line" },
          ]}
          ouenPoints={[]}
          currentIndex={1}
          activeIndices={new Set([1])}
          currentTime={6}
          isPlaying={true}
          followSignal={0}
          onSeek={onSeek}
        />,
      );
      expect(rafSpy).not.toHaveBeenCalled();

      // Clicking the jump-back button resumes auto-scroll and hides the button
      fireEvent.click(jumpBtn);
      expect(screen.queryByRole("button", { name: "回到目前歌詞" })).toBeNull();
      expect(rafSpy).toHaveBeenCalledTimes(1);

      // Pause again, then click a lyric line -> resumes and hides button
      fireEvent.wheel(window);
      expect(screen.getByRole("button", { name: "回到目前歌詞" })).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: /third line/ }));
      expect(onSeek).toHaveBeenCalledWith(9.02);
      expect(screen.queryByRole("button", { name: "回到目前歌詞" })).toBeNull();

      // Pause again, then increment followSignal -> resumes and hides button
      fireEvent.wheel(window);
      expect(screen.getByRole("button", { name: "回到目前歌詞" })).toBeTruthy();
      rafSpy.mockClear();
      rerender(
        <LyricsArea
          lyrics={[
            { start: 1, end: 5, text: "first line" },
            { start: 5, end: 9, text: "second line" },
            { start: 9, end: 13, text: "third line" },
          ]}
          ouenPoints={[]}
          currentIndex={2}
          activeIndices={new Set([2])}
          currentTime={10}
          isPlaying={true}
          followSignal={1}
          onSeek={onSeek}
        />,
      );
      expect(screen.queryByRole("button", { name: "回到目前歌詞" })).toBeNull();
      expect(rafSpy).toHaveBeenCalledTimes(1);
    } finally {
      rafSpy.mockRestore();
      cancelRafSpy.mockRestore();
      rectSpy.mockRestore();
    }
  });

  it("hides jump-back pill while active line stays in view, and reveals it once active line leaves view", () => {
    const rafSpy = vi.spyOn(window, "requestAnimationFrame").mockImplementation(() => 1);
    const cancelRafSpy = vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});
    let activeTop = 300;
    const rectSpy = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(() => ({
      top: activeTop,
      bottom: activeTop + 48,
      left: 0,
      right: 300,
      width: 300,
      height: 48,
      x: 0,
      y: activeTop,
      toJSON: () => ({}),
    }));

    try {
      const lyrics = [
        { start: 1, end: 5, text: "first line" },
        { start: 5, end: 9, text: "second line" },
      ];
      const { rerender } = render(
        <LyricsArea
          lyrics={lyrics}
          ouenPoints={[]}
          currentIndex={0}
          activeIndices={new Set([0])}
          currentTime={2}
          isPlaying={true}
          followSignal={0}
          onSeek={vi.fn()}
        />,
      );

      rafSpy.mockClear();

      // User nudges scroll, but active line is still fully visible inside viewport -> pill stays hidden
      fireEvent.wheel(window);
      expect(screen.queryByRole("button", { name: "回到目前歌詞" })).toBeNull();

      // Advancing to next line while still visible does NOT auto-scroll (pause state preserved)
      rerender(
        <LyricsArea
          lyrics={lyrics}
          ouenPoints={[]}
          currentIndex={1}
          activeIndices={new Set([1])}
          currentTime={6}
          isPlaying={true}
          followSignal={0}
          onSeek={vi.fn()}
        />,
      );
      expect(rafSpy).not.toHaveBeenCalled();
      expect(screen.queryByRole("button", { name: "回到目前歌詞" })).toBeNull();

      // User scrolls further so active line is clipped/off-screen -> pill appears
      activeTop = 900;
      fireEvent.scroll(window);
      expect(screen.getByRole("button", { name: "回到目前歌詞" })).toBeTruthy();

      // User scrolls back so active line is fully visible again -> pill hides again
      activeTop = 300;
      fireEvent.scroll(window);
      expect(screen.queryByRole("button", { name: "回到目前歌詞" })).toBeNull();
    } finally {
      rafSpy.mockRestore();
      cancelRafSpy.mockRestore();
      rectSpy.mockRestore();
    }
  });

  it("scrolls to standalone ouen row when followSignal fires during an interlude (currentIndex null)", () => {
    const originalScrollTo = window.scrollTo;
    window.scrollTo = vi.fn();
    const rafSpy = vi.spyOn(window, "requestAnimationFrame").mockImplementation(() => 1);
    const cancelRafSpy = vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});
    const rectSpy = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
      top: 900,
      bottom: 948,
      left: 0,
      right: 300,
      width: 300,
      height: 48,
      x: 0,
      y: 900,
      toJSON: () => ({}),
    });

    try {
      const lyrics = [
        { start: 1, end: 5, text: "first line" },
        { start: 20, end: 25, text: "after interlude" },
      ];
      const ouenPoints = [{ start: 12, end: 16, actions: [{ type: "clap" as const, pattern: "xx" }] }];

      const { rerender } = render(
        <LyricsArea
          lyrics={lyrics}
          ouenPoints={ouenPoints}
          currentIndex={0}
          activeIndices={new Set([0])}
          currentTime={2}
          followSignal={0}
          onSeek={vi.fn()}
        />,
      );

      // Settle the initial mount scroll before triggering followSignal
      let now = performance.now();
      let cursor = 0;
      for (let i = 0; i < 120 && cursor < rafSpy.mock.calls.length; i++) {
        const step = rafSpy.mock.calls[cursor]?.[0];
        cursor = rafSpy.mock.calls.length;
        now += 16;
        step?.(now);
      }

      rafSpy.mockClear();

      rerender(
        <LyricsArea
          lyrics={lyrics}
          ouenPoints={ouenPoints}
          currentIndex={null}
          activeIndices={new Set()}
          currentTime={9}
          followSignal={1}
          onSeek={vi.fn()}
        />,
      );

      expect(rafSpy).toHaveBeenCalledTimes(1);
    } finally {
      window.scrollTo = originalScrollTo;
      rafSpy.mockRestore();
      cancelRafSpy.mockRestore();
      rectSpy.mockRestore();
    }
  });
});
