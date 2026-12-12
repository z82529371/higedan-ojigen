// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useWakeLock } from "./wakeLock";

describe("useWakeLock", () => {
  const originalWakeLock = Object.getOwnPropertyDescriptor(navigator, "wakeLock");
  let releaseMock: ReturnType<typeof vi.fn>;
  let requestMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    releaseMock = vi.fn().mockResolvedValue(undefined);
    requestMock = vi.fn().mockResolvedValue({ release: releaseMock });
    Object.defineProperty(navigator, "wakeLock", {
      configurable: true,
      value: { request: requestMock },
    });
  });

  afterEach(() => {
    if (originalWakeLock) {
      Object.defineProperty(navigator, "wakeLock", originalWakeLock);
    } else {
      Reflect.deleteProperty(navigator, "wakeLock");
    }
    vi.restoreAllMocks();
  });

  it("acquires wake lock when active and releases when deactivated or unmounted", async () => {
    const { rerender, unmount } = renderHook(({ active }) => useWakeLock(active), {
      initialProps: { active: false },
    });

    expect(requestMock).not.toHaveBeenCalled();

    await act(async () => {
      rerender({ active: true });
    });
    expect(requestMock).toHaveBeenCalledWith("screen");
    expect(releaseMock).not.toHaveBeenCalled();

    await act(async () => {
      rerender({ active: false });
    });
    expect(releaseMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      rerender({ active: true });
    });
    expect(requestMock).toHaveBeenCalledTimes(2);

    unmount();
    expect(releaseMock).toHaveBeenCalledTimes(2);
  });

  it("re-acquires wake lock when tab becomes visible again while active", async () => {
    await act(async () => {
      renderHook(() => useWakeLock(true));
    });
    expect(requestMock).toHaveBeenCalledTimes(1);

    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "visible",
    });
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(requestMock).toHaveBeenCalledTimes(2);
  });

  it("silently ignores unsupported browsers and rejected wake lock requests", async () => {
    Object.defineProperty(navigator, "wakeLock", {
      configurable: true,
      value: undefined,
    });
    expect(() => renderHook(() => useWakeLock(true))).not.toThrow();

    Object.defineProperty(navigator, "wakeLock", {
      configurable: true,
      value: { request: vi.fn().mockRejectedValue(new Error("NotAllowedError")) },
    });
    await act(async () => {
      renderHook(() => useWakeLock(true));
    });
  });
});
