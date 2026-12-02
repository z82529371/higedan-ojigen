// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { UpdatePrompt } from "./UpdatePrompt";

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  window.history.replaceState(null, "", "/");
});

describe("UpdatePrompt", () => {
  it("renders nothing in dev mode without previewUpdate=1", () => {
    vi.stubEnv("DEV", true);
    vi.stubEnv("PROD", false);

    const { container } = render(<UpdatePrompt />);
    expect(container.firstChild).toBeNull();
  });

  it("renders themed update prompt in dev mode when previewUpdate=1", () => {
    vi.stubEnv("DEV", true);
    vi.stubEnv("PROD", false);
    window.history.replaceState(null, "", "/?previewUpdate=1");

    render(<UpdatePrompt />);

    const status = screen.getByRole("status");
    expect(status.className).toBe("update-prompt");
    expect(status.getAttribute("style")).toBeNull();
    expect(screen.getByRole("button", { name: "立即更新" }).className).toBe("update-prompt-btn");
    expect(screen.getByRole("button", { name: "稍後再說" }).className).toBe("update-prompt-close");
  });

  it("posts SKIP_WAITING when clicking update and dismisses on close", async () => {
    vi.stubEnv("DEV", false);
    vi.stubEnv("PROD", true);

    const postMessage = vi.fn();
    const waitingWorker = { postMessage } as unknown as ServiceWorker;
    const registration = {
      waiting: waitingWorker,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    } as unknown as ServiceWorkerRegistration;

    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: {
        controller: {},
        register: vi.fn().mockResolvedValue(registration),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      },
    });

    render(<UpdatePrompt />);

    const updateBtn = await waitFor(() => screen.getByRole("button", { name: "立即更新" }));
    fireEvent.click(updateBtn);
    expect(postMessage).toHaveBeenCalledWith({ type: "SKIP_WAITING" });

    fireEvent.click(screen.getByRole("button", { name: "稍後再說" }));
    expect(screen.queryByRole("status")).toBeNull();
  });
});
