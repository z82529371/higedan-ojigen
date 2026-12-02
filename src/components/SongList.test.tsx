// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { SongList } from "./SongList";
import type { LoadedSong } from "../data/load";

const sampleSongs: LoadedSong[] = [
  {
    meta: {
      id: "pretender",
      title: "Pretender",
      data: "/data/pretender.json",
    },
    song: {
      id: "pretender",
      title: "Pretender",
      audio: "/audio/pretender.mp3",
      lyrics: [{ start: 0, end: 5, text: "君とのラブストーリー" }],
      ouenPoints: [],
    },
    audioMissing: false,
  },
];

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

describe("SongList", () => {
  it("hides the align mode button in production builds", () => {
    vi.stubEnv("DEV", false);
    window.scrollTo = vi.fn();

    render(
      <SongList
        songs={sampleSongs}
        devMode={false}
        onToggleDevMode={vi.fn()}
        onSelect={vi.fn()}
      />,
    );

    expect(screen.queryByRole("button", { name: /對齊模式/ })).toBeNull();
  });

  it("shows the align mode button in dev builds", () => {
    vi.stubEnv("DEV", true);
    window.scrollTo = vi.fn();

    render(
      <SongList
        songs={sampleSongs}
        devMode={false}
        onToggleDevMode={vi.fn()}
        onSelect={vi.fn()}
      />,
    );

    expect(screen.getByRole("button", { name: "對齊模式" })).toBeTruthy();
  });
});
