// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import App from "./App";

const mockLoadAppData = vi.fn();
const mockProbeAllAudio = vi.fn();

vi.mock("./data/load", () => ({
  loadAppData: () => mockLoadAppData(),
  probeAllAudio: (...args: unknown[]) => mockProbeAllAudio(...args),
}));

beforeEach(() => {
  window.scrollTo = vi.fn();
  window.location.hash = "#/";
  window.history.replaceState(null, "", "/#/");
  mockLoadAppData.mockResolvedValue({
    songs: [
      {
        meta: { id: "pretender", title: "Pretender", data: "/data/pretender.json" },
        song: {
          id: "pretender",
          title: "Pretender",
          audio: "/audio/pretender.mp3",
          lyrics: [{ start: 0, end: 5, text: "君とのラブストーリー" }],
          ouenPoints: [],
        },
        audioMissing: false,
      },
    ],
    gestures: [],
  });
  mockProbeAllAudio.mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("App alignment mode shortcut", () => {
  it("toggles alignment mode with D key in dev builds and ignores inputs", async () => {
    vi.stubEnv("DEV", true);
    render(<App />);

    const toggleBtn = await screen.findByRole("button", { name: "對齊模式" });
    expect(toggleBtn.getAttribute("aria-pressed")).toBe("false");

    fireEvent.keyDown(window, { key: "d" });
    expect(screen.getByRole("button", { name: "對齊模式：開" }).getAttribute("aria-pressed")).toBe("true");
    expect(window.location.hash).toBe("#/?dev=1");

    const input = document.createElement("input");
    document.body.appendChild(input);
    fireEvent.keyDown(input, { key: "d" });
    input.remove();
    expect(screen.getByRole("button", { name: "對齊模式：開" }).getAttribute("aria-pressed")).toBe("true");

    fireEvent.keyDown(window, { key: "D" });
    expect(screen.getByRole("button", { name: "對齊模式" }).getAttribute("aria-pressed")).toBe("false");
  });

  it("does not enable alignment mode with D key in production builds", async () => {
    vi.stubEnv("DEV", false);
    render(<App />);

    await screen.findByText("Pretender");
    fireEvent.keyDown(window, { key: "d" });
    expect(screen.queryByRole("button", { name: /對齊模式/ })).toBeNull();
    expect(window.location.hash).toBe("#/");
  });
});
