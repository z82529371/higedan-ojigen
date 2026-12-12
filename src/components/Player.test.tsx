// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Player } from "./Player";
import type { Song, SongMeta } from "../types";

const sampleMeta: SongMeta = {
  id: "pretender",
  title: "Pretender",
  data: "/data/pretender.json",
};

const sampleSong: Song = {
  id: "pretender",
  title: "Pretender",
  audio: "/audio/pretender.mp3",
  lyrics: [{ start: 0, end: 5, text: "君とのラブストーリー" }],
  ouenPoints: [],
};

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  HTMLMediaElement.prototype.pause = vi.fn();
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

describe("Player", () => {
  it("hides the align mode button in production builds", () => {
    vi.stubEnv("DEV", false);

    render(
      <Player
        song={sampleSong}
        meta={sampleMeta}
        gestures={[]}
        devMode={false}
        onToggleDevMode={vi.fn()}
        audioMissing={false}
        songList={[{ id: "pretender", title: "Pretender", audioMissing: false }]}
        onSelectSong={vi.fn()}
        onBack={vi.fn()}
      />,
    );

    expect(screen.queryByRole("button", { name: /對齊模式/ })).toBeNull();
  });

  it("shows the align mode button in dev builds", () => {
    vi.stubEnv("DEV", true);

    render(
      <Player
        song={sampleSong}
        meta={sampleMeta}
        gestures={[]}
        devMode={false}
        onToggleDevMode={vi.fn()}
        audioMissing={false}
        songList={[{ id: "pretender", title: "Pretender", audioMissing: false }]}
        onSelectSong={vi.fn()}
        onBack={vi.fn()}
      />,
    );

    expect(screen.getByRole("button", { name: "對齊模式" })).toBeTruthy();
  });

  it("renders local audio picker when missing and ouen practice controls when song has ouenPoints", () => {
    vi.stubEnv("DEV", false);
    const onOpenGuide = vi.fn();

    const songWithOuen: Song = {
      ...sampleSong,
      ouenPoints: [{ start: 1, end: 4, actions: [{ type: "chorus", text: "Hey" }] }],
    };

    render(
      <Player
        song={songWithOuen}
        meta={sampleMeta}
        gestures={[]}
        devMode={false}
        onToggleDevMode={vi.fn()}
        audioMissing={true}
        songList={[{ id: "pretender", title: "Pretender", audioMissing: true, hasOuen: true }]}
        onOpenGuide={onOpenGuide}
        onSelectSong={vi.fn()}
        onBack={vi.fn()}
      />,
    );

    expect(screen.getByRole("button", { name: "選擇本機音檔" })).toBeTruthy();
    expect(screen.getByText("第 1/1 段應援")).toBeTruthy();
    expect(screen.getByRole("button", { name: "重複這段" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "開啟使用說明與圖例" }));
    expect(onOpenGuide).toHaveBeenCalledTimes(1);
  });

  it("toggles repeat-segment state when audio is ready", () => {
    vi.stubEnv("DEV", false);
    const songWithOuen: Song = {
      ...sampleSong,
      ouenPoints: [{ start: 1, end: 4, actions: [{ type: "chorus", text: "Hey" }] }],
    };

    render(
      <Player
        song={songWithOuen}
        meta={sampleMeta}
        gestures={[]}
        devMode={false}
        onToggleDevMode={vi.fn()}
        audioMissing={false}
        songList={[{ id: "pretender", title: "Pretender", audioMissing: false, hasOuen: true }]}
        onSelectSong={vi.fn()}
        onBack={vi.fn()}
      />,
    );

    const repeatBtn = screen.getByRole("button", { name: "重複這段" });
    fireEvent.click(repeatBtn);
    expect(screen.getByRole("button", { name: "重複中" })).toBeTruthy();
  });

  it("toggles preserve-following-durations shift mode in dev mode", () => {
    vi.stubEnv("DEV", true);

    render(
      <Player
        song={sampleSong}
        meta={sampleMeta}
        gestures={[]}
        devMode={true}
        onToggleDevMode={vi.fn()}
        audioMissing={false}
        songList={[{ id: "pretender", title: "Pretender", audioMissing: false }]}
        onSelectSong={vi.fn()}
        onBack={vi.fn()}
      />,
    );

    const toggleBtn = screen.getByRole("button", { name: "不重新計算歌詞秒數：關" });
    expect(toggleBtn.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(toggleBtn);
    const activeBtn = screen.getByRole("button", { name: "不重新計算歌詞秒數：開" });
    expect(activeBtn.getAttribute("aria-pressed")).toBe("true");
  });
});
