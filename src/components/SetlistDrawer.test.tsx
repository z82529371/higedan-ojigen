// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { SetlistDrawer } from "./SetlistDrawer";
import type { SetlistEntry } from "../types";

const ENTRIES: SetlistEntry[] = [
  { id: "song-1", title: "Song One", audioMissing: false },
  { id: "song-2", title: "Song Two", audioMissing: false },
  { id: "song-3", title: "Song Three", audioMissing: false },
];

function makeRect(top: number, height: number): DOMRect {
  return {
    top,
    bottom: top + height,
    left: 0,
    right: 300,
    width: 300,
    height,
    x: 0,
    y: top,
    toJSON: () => ({}),
  } as DOMRect;
}

function renderDrawer(open: boolean, onClose = vi.fn()) {
  return <SetlistDrawer open={open} entries={ENTRIES} currentId="song-2" onClose={onClose} onSelect={vi.fn()} />;
}

afterEach(() => {
  cleanup();
  document.documentElement.style.overflow = "";
  document.body.style.overflow = "";
  document.body.style.paddingRight = "";
  vi.restoreAllMocks();
});

describe("SetlistDrawer", () => {
  it("locks html and body scroll while open, compensates scrollbar width, and restores on close/unmount", () => {
    document.documentElement.style.overflow = "auto";
    document.body.style.overflow = "visible";
    document.body.style.paddingRight = "4px";
    vi.spyOn(window, "innerWidth", "get").mockReturnValue(1015);
    vi.spyOn(document.documentElement, "clientWidth", "get").mockReturnValue(1000);

    const { rerender, unmount } = render(renderDrawer(true));

    expect(document.documentElement.style.overflow).toBe("hidden");
    expect(document.body.style.overflow).toBe("hidden");
    expect(document.body.style.paddingRight).toBe("19px");

    rerender(renderDrawer(false));

    expect(document.documentElement.style.overflow).toBe("auto");
    expect(document.body.style.overflow).toBe("visible");
    expect(document.body.style.paddingRight).toBe("4px");

    rerender(renderDrawer(true));
    expect(document.documentElement.style.overflow).toBe("hidden");
    expect(document.body.style.overflow).toBe("hidden");

    unmount();
    expect(document.documentElement.style.overflow).toBe("auto");
    expect(document.body.style.overflow).toBe("visible");
    expect(document.body.style.paddingRight).toBe("4px");
  });

  it("centers the active item using list scrollTop once on open without re-centering on onClose changes", () => {
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb: FrameRequestCallback) => {
      cb(0);
      return 1;
    });
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});

    const { container, rerender } = render(renderDrawer(false));

    const list = container.querySelector(".setlist-drawer-list") as HTMLUListElement;
    const activeButton = container.querySelector(".setlist-drawer-item.active") as HTMLButtonElement;
    const scrollIntoViewSpy = vi.fn();
    activeButton.scrollIntoView = scrollIntoViewSpy;

    Object.defineProperty(list, "clientHeight", { configurable: true, value: 400 });
    Object.defineProperty(list, "scrollHeight", { configurable: true, value: 1200 });
    list.scrollTop = 0;

    list.getBoundingClientRect = () => makeRect(100, 400);
    activeButton.getBoundingClientRect = () => makeRect(600, 54);

    rerender(renderDrawer(true, vi.fn()));

    expect(scrollIntoViewSpy).not.toHaveBeenCalled();
    // 500px offset from list top minus (400 - 54) / 2 = 173px centering margin
    expect(list.scrollTop).toBe(327);

    // User scrolls manually; parent re-render with a new onClose reference must not snap scrollTop back.
    list.scrollTop = 50;
    rerender(renderDrawer(true, vi.fn()));
    expect(list.scrollTop).toBe(50);
  });
});
