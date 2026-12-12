// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Controls } from "./Controls";

function baseProps() {
  return {
    isPlaying: false,
    currentTime: 30,
    duration: 120,
    speed: 1,
    disabled: false,
    onTogglePlay: vi.fn(),
    onSeekTo: vi.fn(),
    onSeekBy: vi.fn(),
    onReplay: vi.fn(),
    onSpeedChange: vi.fn(),
  };
}

describe("Controls", () => {
  it("cycles playback speed in order", () => {
    const props = baseProps();
    const { rerender } = render(<Controls {...props} speed={1} />);

    fireEvent.click(screen.getByRole("button", { name: "1x" }));
    expect(props.onSpeedChange).toHaveBeenCalledWith(1.25);

    rerender(<Controls {...props} speed={1.5} />);
    fireEvent.click(screen.getByRole("button", { name: "1.5x" }));
    expect(props.onSpeedChange).toHaveBeenLastCalledWith(0.5);
  });

  it("renders ouen practice status label and triggers jump/loop callbacks", () => {
    const onPrevOuen = vi.fn();
    const onNextOuen = vi.fn();
    const onToggleLoopOuen = vi.fn();
    const props = {
      ...baseProps(),
      hasOuen: true,
      ouenCount: 5,
      activeOuenNumber: null as number | null,
      isLoopingOuen: false,
      onPrevOuen,
      onNextOuen,
      onToggleLoopOuen,
    };

    const { rerender } = render(<Controls {...props} />);
    expect(screen.getByText("跳到應援處")).toBeTruthy();

    rerender(<Controls {...props} activeOuenNumber={2} isLoopingOuen={false} />);
    expect(screen.getByText("第 2/5 段應援")).toBeTruthy();

    rerender(<Controls {...props} activeOuenNumber={2} isLoopingOuen />);
    expect(screen.getByText("重複第 2/5 段")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "上個應援" }));
    fireEvent.click(screen.getByRole("button", { name: "下個應援" }));
    fireEvent.click(screen.getByRole("button", { name: "重複中" }));
    expect(onPrevOuen).toHaveBeenCalledTimes(1);
    expect(onNextOuen).toHaveBeenCalledTimes(1);
    expect(onToggleLoopOuen).toHaveBeenCalledTimes(1);
  });

  it("renders repeat mode button states and triggers onCycleRepeatMode", () => {
    const onCycleRepeatMode = vi.fn();
    const { rerender } = render(
      <Controls {...baseProps()} repeatMode="list-loop" onCycleRepeatMode={onCycleRepeatMode} />,
    );
    const listBtn = screen.getByRole("button", { name: "循環接播：清單循環" });
    expect(listBtn.className).toContain("active");
    fireEvent.click(listBtn);
    expect(onCycleRepeatMode).toHaveBeenCalledTimes(1);

    rerender(
      <Controls {...baseProps()} repeatMode="song-loop" onCycleRepeatMode={onCycleRepeatMode} />,
    );
    expect(screen.getByRole("button", { name: "循環接播：單首循環" }).className).toContain("active");

    rerender(<Controls {...baseProps()} repeatMode="stop" onCycleRepeatMode={onCycleRepeatMode} />);
    expect(screen.getByRole("button", { name: "循環接播：播完即停" }).className).not.toContain(
      "active",
    );
  });
});
