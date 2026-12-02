// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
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
});
