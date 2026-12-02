// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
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

  it("shows WIP badge and filters songs with ouen points in fan mode", () => {
    vi.stubEnv("DEV", false);
    window.scrollTo = vi.fn();

    const songs: LoadedSong[] = [
      ...sampleSongs,
      {
        meta: {
          id: "tattoo",
          title: "TATTOO",
          data: "/data/tattoo.json",
        },
        song: {
          id: "tattoo",
          title: "TATTOO",
          audio: "/audio/tattoo.mp3",
          lyrics: [{ start: 0, end: 5, text: "TATTOO" }],
          ouenPoints: [{ start: 1, end: 3, actions: [{ type: "clap", pattern: "xx" }] }],
        },
        audioMissing: false,
      },
    ];

    render(
      <SongList
        songs={songs}
        devMode={false}
        onToggleDevMode={vi.fn()}
        onSelect={vi.fn()}
      />,
    );

    expect(screen.getByText("應援編寫中")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "有應援" }));
    expect(screen.queryByText("Pretender")).toBeNull();
    expect(screen.getByText("TATTOO")).toBeTruthy();
  });
});
