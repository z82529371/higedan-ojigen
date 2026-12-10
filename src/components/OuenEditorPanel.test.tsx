// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { OuenEditorPanel } from "./OuenEditorPanel";

afterEach(() => {
  cleanup();
});

describe("OuenEditorPanel", () => {
  it("auto-matches an overlapping ouenPoint from draftRange and submits updates", () => {
    const onUpdateOuen = vi.fn(() => null);
    const onClose = vi.fn();

    render(
      <OuenEditorPanel
        open
        ouenPoints={[
          { start: 10, end: 15, actions: [{ type: "chorus", text: "Yeah", romaji: "ie" }] },
        ]}
        gestures={["🙌"]}
        currentTime={11}
        draftRange={{ start: 10, end: 15, lineIndex: 0, text: "Sing Yeah" }}
        onClose={onClose}
        onAddOuen={vi.fn(() => null)}
        onRemoveOuen={vi.fn()}
        onUpdateOuen={onUpdateOuen}
        onUpdateOuenTime={vi.fn(() => null)}
        onSeek={vi.fn()}
      />,
    );

    expect(screen.getByRole("button", { name: "儲存修改" })).toBeTruthy();
    const chorusInput = screen.getByPlaceholderText(/消えない/) as HTMLInputElement;
    expect(chorusInput.value).toBe("Yeah");

    fireEvent.change(chorusInput, { target: { value: "Oh" } });
    fireEvent.click(screen.getByRole("button", { name: "儲存修改" }));

    expect(onUpdateOuen).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("shows clap echo-append checkbox when eligible and passes appendClap on submit", () => {
    const onAddOuen = vi.fn(() => null);
    const onClose = vi.fn();

    render(
      <OuenEditorPanel
        open
        ouenPoints={[]}
        gestures={["🙌"]}
        currentTime={5}
        draftRange={{ start: 4, end: 8, lineIndex: 0, text: "君と" }}
        onClose={onClose}
        onAddOuen={onAddOuen}
        onRemoveOuen={vi.fn()}
        onUpdateOuen={vi.fn(() => null)}
        onUpdateOuenTime={vi.fn(() => null)}
        onSeek={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "拍手" }));
    fireEvent.click(screen.getByRole("button", { name: "✓ 合唱" }));

    const checkbox = screen.getByRole("checkbox", { name: /加在歌詞後方/ }) as HTMLInputElement;
    fireEvent.click(checkbox);
    expect(checkbox.checked).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "+ 新增應援點" }));
    expect(onAddOuen).toHaveBeenCalledWith(
      {
        start: 4,
        end: 8,
        actions: [{ type: "clap", pattern: "👏 👏👏", text: "(👏 👏👏)" }],
      },
      { editedLyric: undefined, appendChorus: false, appendClap: true },
    );
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("commits inline row timestamp edits and reverts on error", () => {
    const onUpdateOuenTime = vi.fn(() => "時間範圍重疊");

    render(
      <OuenEditorPanel
        open
        ouenPoints={[{ start: 10, end: 15, actions: [{ type: "chorus" }] }]}
        gestures={["🙌"]}
        currentTime={0}
        draftRange={null}
        onClose={vi.fn()}
        onAddOuen={vi.fn(() => null)}
        onRemoveOuen={vi.fn()}
        onUpdateOuen={vi.fn(() => null)}
        onUpdateOuenTime={onUpdateOuenTime}
        onSeek={vi.fn()}
      />,
    );

    const startInput = screen.getByLabelText("應援開始時間（分:秒）") as HTMLInputElement;
    fireEvent.change(startInput, { target: { value: "0:12.00" } });
    fireEvent.blur(startInput);

    expect(onUpdateOuenTime).toHaveBeenCalledWith(10, 15, 12, 15);
    expect(screen.getByText("時間範圍重疊")).toBeTruthy();
    expect(startInput.value).toBe("0:10.00");
  });
});
