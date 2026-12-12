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

  it("hides the ouen-only filter pill when every song has ouen points", () => {
    vi.stubEnv("DEV", false);
    window.scrollTo = vi.fn();

    const allWithOuen: LoadedSong[] = [
      {
        ...sampleSongs[0],
        song: {
          ...sampleSongs[0].song,
          ouenPoints: [{ start: 1, end: 3, actions: [{ type: "clap", pattern: "xx" }] }],
        },
      },
    ];

    render(
      <SongList
        songs={allWithOuen}
        devMode={false}
        onToggleDevMode={vi.fn()}
        onSelect={vi.fn()}
      />,
    );

    expect(screen.queryByRole("button", { name: "有應援" })).toBeNull();
    expect(screen.getByRole("button", { name: "全部" })).toBeTruthy();
  });

  it("renders up/down and drag-and-drop reorder controls in dev mode", () => {
    vi.stubEnv("DEV", true);
    window.scrollTo = vi.fn();
    const onMoveSong = vi.fn();
    const onReorderSong = vi.fn();

    const twoSongs: LoadedSong[] = [
      sampleSongs[0],
      {
        meta: { id: "tattoo", title: "TATTOO", data: "/data/tattoo.json" },
        song: {
          id: "tattoo",
          title: "TATTOO",
          audio: "/audio/tattoo.mp3",
          lyrics: [{ start: 0, end: 5, text: "TATTOO" }],
          ouenPoints: [],
        },
        audioMissing: false,
      },
    ];

    render(
      <SongList
        songs={twoSongs}
        devMode={true}
        onToggleDevMode={vi.fn()}
        onMoveSong={onMoveSong}
        onReorderSong={onReorderSong}
        onSelect={vi.fn()}
      />,
    );

    const firstUp = screen.getByRole("button", { name: "上移 Pretender" });
    const firstDown = screen.getByRole("button", { name: "下移 Pretender" });
    const secondUp = screen.getByRole("button", { name: "上移 TATTOO" });
    const secondDown = screen.getByRole("button", { name: "下移 TATTOO" });

    expect((firstUp as HTMLButtonElement).disabled).toBe(true);
    expect((secondDown as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(firstDown);
    fireEvent.click(secondUp);
    expect(onMoveSong).toHaveBeenNthCalledWith(1, "pretender", "down");
    expect(onMoveSong).toHaveBeenNthCalledWith(2, "tattoo", "up");

    const firstRow = screen.getByText("Pretender").closest(".song-item-row")!;
    const secondRow = screen.getByText("TATTOO").closest(".song-item-row")!;
    const dataTransfer = { effectAllowed: "", dropEffect: "", setData: vi.fn(), getData: vi.fn(() => "pretender") };
    fireEvent.dragStart(firstRow, { dataTransfer });
    fireEvent.dragOver(secondRow, { dataTransfer });
    fireEvent.drop(secondRow, { dataTransfer });
    expect(onReorderSong).toHaveBeenCalledWith("pretender", "tattoo");
  });
});
