// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import { useLocalAudioFallback } from "./useLocalAudioFallback";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("useLocalAudioFallback", () => {
  it("creates and revokes Object URLs when selecting, clearing, or unmounting local audio", () => {
    const createSpy = vi.fn(() => "blob:local-1");
    const revokeSpy = vi.fn();
    const origCreate = URL.createObjectURL;
    const origRevoke = URL.revokeObjectURL;
    URL.createObjectURL = createSpy;
    URL.revokeObjectURL = revokeSpy;

    try {
      const { result, unmount } = renderHook(() => useLocalAudioFallback(true));
      expect(result.current.effectiveAudioMissing).toBe(true);

      const file = new File(["audio"], "demo.mp3", { type: "audio/mpeg" });
      act(() => {
        result.current.selectFile(file);
      });

      expect(createSpy).toHaveBeenCalledWith(file);
      expect(result.current.localAudio).toEqual({ url: "blob:local-1", name: "demo.mp3" });
      expect(result.current.effectiveAudioMissing).toBe(false);

      act(() => {
        result.current.clear();
      });
      expect(revokeSpy).toHaveBeenCalledWith("blob:local-1");
      expect(result.current.effectiveAudioMissing).toBe(true);

      unmount();
    } finally {
      URL.createObjectURL = origCreate;
      URL.revokeObjectURL = origRevoke;
    }
  });
});
