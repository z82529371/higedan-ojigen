// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import type { LyricLine } from "../types";
import {
  activeLineIndices,
  canHandleGlobalShortcut,
  clampTime,
  createAudioPlaybackController,
  currentLineIndex,
  type AudioElementLike,
} from "./playback";
import { formatTimestampInput, parseTimestampInput } from "./format";

const LYRICS: LyricLine[] = [
  { start: 0.5, end: 4.2, text: "君は涙零しながら" },
  { start: 4.2, end: 8.0, text: "笑顔で僕に言った" },
  { start: 12.0, end: 15.0, text: "大丈夫かい？" },
];

describe("currentLineIndex", () => {
  it("returns the line containing the time", () => {
    expect(currentLineIndex(2.0, LYRICS)).toBe(0);
    expect(currentLineIndex(6.0, LYRICS)).toBe(1);
    expect(currentLineIndex(14.0, LYRICS)).toBe(2);
  });

  it("returns null before, after, or in gaps between lines", () => {
    expect(currentLineIndex(0.1, LYRICS)).toBeNull();
    expect(currentLineIndex(9.0, LYRICS)).toBeNull();
    expect(currentLineIndex(99.0, LYRICS)).toBeNull();
  });

  it("treats the start time as inclusive and the end as exclusive", () => {
    expect(currentLineIndex(0.5, LYRICS)).toBe(0);
    expect(currentLineIndex(4.2, LYRICS)).toBe(1);
    expect(currentLineIndex(15.0, LYRICS)).toBeNull();
  });
});

describe("activeLineIndices", () => {
  it("returns all overlapping active line indices", () => {
    const overlapping: LyricLine[] = [
      { start: 0, end: 5, text: "main" },
      { start: 2, end: 7, text: "lead", overlap: true },
      { start: 5, end: 10, text: "next" },
    ];
    expect(Array.from(activeLineIndices(3, overlapping))).toEqual([0, 1]);
    expect(Array.from(activeLineIndices(6, overlapping))).toEqual([1, 2]);
  });
});

describe("clampTime", () => {
  it("clamps negative and over-duration times", () => {
    expect(clampTime(-5, 100)).toBe(0);
    expect(clampTime(120, 100)).toBe(100);
    expect(clampTime(42, 100)).toBe(42);
  });

  it("allows positive time when duration is not yet loaded (0)", () => {
    expect(clampTime(15, 0)).toBe(15);
    expect(clampTime(-3, 0)).toBe(0);
  });
});

describe("canHandleGlobalShortcut", () => {
  it("respects modifier keys, repeat, and editable targets", () => {
    expect(canHandleGlobalShortcut({ metaKey: true, ctrlKey: false, altKey: false, repeat: false, target: null })).toBe(
      false,
    );
    expect(canHandleGlobalShortcut({ metaKey: false, ctrlKey: false, altKey: false, repeat: true, target: null })).toBe(
      false,
    );
    expect(
      canHandleGlobalShortcut(
        { metaKey: false, ctrlKey: false, altKey: false, repeat: true, target: null },
        { allowRepeat: true },
      ),
    ).toBe(true);

    const textarea = { tagName: "TEXTAREA", isContentEditable: false } as unknown as HTMLElement;
    const select = { tagName: "SELECT", isContentEditable: false } as unknown as HTMLElement;
    const editable = { tagName: "DIV", isContentEditable: true } as unknown as HTMLElement;
    const rangeInput = Object.assign(document.createElement("input"), { type: "range" });
    const searchInput = Object.assign(document.createElement("input"), { type: "search" });

    expect(canHandleGlobalShortcut({ metaKey: false, ctrlKey: false, altKey: false, repeat: false, target: textarea })).toBe(
      false,
    );
    expect(canHandleGlobalShortcut({ metaKey: false, ctrlKey: false, altKey: false, repeat: false, target: select })).toBe(
      false,
    );
    expect(canHandleGlobalShortcut({ metaKey: false, ctrlKey: false, altKey: false, repeat: false, target: editable })).toBe(
      false,
    );
    expect(
      canHandleGlobalShortcut(
        { metaKey: false, ctrlKey: false, altKey: false, repeat: false, target: searchInput },
        { allowRangeInput: true },
      ),
    ).toBe(false);
    expect(
      canHandleGlobalShortcut(
        { metaKey: false, ctrlKey: false, altKey: false, repeat: false, target: rangeInput },
        { allowRangeInput: true },
      ),
    ).toBe(true);
    expect(
      canHandleGlobalShortcut({ metaKey: false, ctrlKey: false, altKey: false, repeat: false, target: rangeInput }),
    ).toBe(false);
  });
});

describe("timestamp input formatting", () => {
  it("formats seconds as m:ss.xx", () => {
    expect(formatTimestampInput(0)).toBe("0:00.00");
    expect(formatTimestampInput(97)).toBe("1:37.00");
    expect(formatTimestampInput(198.07)).toBe("3:18.07");
  });

  it("parses m:ss.xx and plain seconds", () => {
    expect(parseTimestampInput("1:37.00")).toBe(97);
    expect(parseTimestampInput("3:18.07")).toBe(198.07);
    expect(parseTimestampInput("97.5")).toBe(97.5);
    expect(parseTimestampInput("1:65")).toBeNull();
    expect(parseTimestampInput("")).toBeNull();
  });
});

function createFakeAudio(overrides: Partial<AudioElementLike> = {}) {
  const listeners = new Map<string, Set<() => void>>();
  let playPromise: Promise<void> = Promise.resolve();
  const audio: AudioElementLike & {
    emit: (type: string) => void;
    setPlayResult: (p: Promise<void>) => void;
    readyState: number;
    duration: number;
    seeking: boolean;
    paused: boolean;
  } = {
    preload: "metadata",
    readyState: 0,
    duration: Number.NaN,
    seeking: false,
    paused: true,
    currentTime: 0,
    playbackRate: 1,
    play() {
      audio.paused = false;
      return playPromise;
    },
    pause() {
      audio.paused = true;
    },
    addEventListener(type, listener) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(listener);
    },
    removeEventListener(type, listener) {
      listeners.get(type)?.delete(listener);
    },
    emit(type) {
      for (const fn of listeners.get(type) ?? []) fn();
    },
    setPlayResult(p) {
      playPromise = p;
    },
    ...overrides,
  };
  return audio;
}

describe("createAudioPlaybackController", () => {
  it("queues seek before metadata loads and applies it on loadedmetadata", () => {
    const audio = createFakeAudio();
    let time = 0;
    let duration = 0;
    const ctrl = createAudioPlaybackController(audio, {
      onTime: (t) => {
        time = t;
      },
      onDuration: (d) => {
        duration = d;
      },
      onPlayingChange: () => {},
      onEndedChange: () => {},
    });

    ctrl.seekTo(45);
    expect(time).toBe(45);
    expect(audio.currentTime).toBe(0);

    // Frame sync before metadata must not reset time back to 0
    ctrl.syncFrame();
    expect(time).toBe(45);

    audio.readyState = 1;
    audio.duration = 180;
    audio.emit("loadedmetadata");

    expect(duration).toBe(180);
    expect(audio.currentTime).toBe(45);
    expect(time).toBe(45);
    ctrl.dispose();
  });

  it("does not overwrite currentTime while audio.seeking is true", () => {
    const audio = createFakeAudio({ readyState: 4, duration: 200, currentTime: 0 });
    let time = 0;
    const ctrl = createAudioPlaybackController(audio, {
      onTime: (t) => {
        time = t;
      },
      onDuration: () => {},
      onPlayingChange: () => {},
      onEndedChange: () => {},
    });

    ctrl.seekTo(72.5);
    audio.seeking = true;
    audio.currentTime = 0; // simulate pre-seek stale read during network fetch

    ctrl.syncFrame();
    expect(time).toBe(72.5);

    audio.seeking = false;
    audio.currentTime = 72.5;
    audio.emit("seeked");
    expect(time).toBe(72.5);
    ctrl.dispose();
  });

  it("resets playing state when play() rejects", async () => {
    const audio = createFakeAudio({ readyState: 4, duration: 100 });
    audio.setPlayResult(Promise.reject(new Error("NotAllowedError")));
    const states: boolean[] = [];
    const ctrl = createAudioPlaybackController(audio, {
      onTime: () => {},
      onDuration: () => {},
      onPlayingChange: (p) => states.push(p),
      onEndedChange: () => {},
    });

    ctrl.togglePlay();
    await Promise.resolve();
    await Promise.resolve();

    expect(states).toEqual([true, false]);
    ctrl.dispose();
  });

  it("ignores stale play() rejection after dispose()", async () => {
    const audio = createFakeAudio({ readyState: 4, duration: 100 });
    let rejectPlay!: (err: Error) => void;
    audio.setPlayResult(
      new Promise<void>((_, reject) => {
        rejectPlay = reject;
      }),
    );
    const states: boolean[] = [];
    const ctrl = createAudioPlaybackController(audio, {
      onTime: () => {},
      onDuration: () => {},
      onPlayingChange: (p) => states.push(p),
      onEndedChange: () => {},
    });

    ctrl.play();
    ctrl.dispose();
    rejectPlay(new Error("AbortError"));
    await Promise.resolve();
    await Promise.resolve();

    expect(states).toEqual([true]);
  });
});
