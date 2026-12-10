// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { LyricLineModal } from "./LyricLineModal";
import { DevLineToolbar } from "./DevLineToolbar";
import { LyricsArea } from "./LyricsArea";

afterEach(() => {
  cleanup();
});

describe("LyricLineModal", () => {
  it("defaults merge input to full-width space and calls onConfirmMerge on submit", () => {
    const onClose = vi.fn();
    const onConfirmMerge = vi.fn(() => null);

    render(
      <LyricLineModal
        modal={{
          mode: "merge",
          lineIndex: 0,
          firstLine: { start: 1, end: 3, text: "Lie and lie" },
          secondLine: { start: 3, end: 6, text: "知るよしもない　完璧な" },
        }}
        currentTime={2}
        onClose={onClose}
        onConfirmSplit={vi.fn(() => null)}
        onConfirmMerge={onConfirmMerge}
        onConfirmInsert={vi.fn(() => null)}
        onConfirmDelete={vi.fn()}
      />,
    );

    const input = screen.getByRole("textbox") as HTMLInputElement;
    expect(input.value).toBe("Lie and lie\u3000知るよしもない　完璧な");

    fireEvent.change(input, { target: { value: "custom\u3000merged" } });
    expect(input.value).toBe("custom\u3000merged");

    fireEvent.click(screen.getByRole("button", { name: "重設" }));
    expect(input.value).toBe("Lie and lie\u3000知るよしもない　完璧な");

    fireEvent.click(screen.getByRole("button", { name: "確認合併" }));
    expect(onConfirmMerge).toHaveBeenCalledWith(0, "Lie and lie\u3000知るよしもない　完璧な");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("displays error and keeps modal open when onConfirmMerge returns an error", () => {
    const onClose = vi.fn();
    const onConfirmMerge = vi.fn(() => "合併失敗：兩行中有已鎖定的句子");

    render(
      <LyricLineModal
        modal={{
          mode: "merge",
          lineIndex: 1,
          firstLine: { start: 3, end: 5, text: "a" },
          secondLine: { start: 5, end: 7, text: "b" },
        }}
        currentTime={4}
        onClose={onClose}
        onConfirmSplit={vi.fn(() => null)}
        onConfirmMerge={onConfirmMerge}
        onConfirmInsert={vi.fn(() => null)}
        onConfirmDelete={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "確認合併" }));
    expect(screen.getByText("合併失敗：兩行中有已鎖定的句子")).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("allocates neighbor time proportionally when inserting after or before without a gap", () => {
    const onConfirmInsert = vi.fn(() => null);
    const onClose = vi.fn();

    render(
      <LyricLineModal
        modal={{
          mode: "insert",
          anchorIndex: 1,
          anchorText: "anchor",
          anchorRange: { start: 10, end: 14 },
          beforeRange: { start: 10, end: 13 },
          afterRange: { start: 14, end: 17 },
          hasBeforeGap: false,
          hasAfterGap: false,
          prevNeighbor: { text: "prev66", start: 6, end: 10, canAllocate: true },
          nextNeighbor: { text: "next66", start: 14, end: 18, canAllocate: true },
          defaultPosition: "after",
        }}
        currentTime={11}
        onClose={onClose}
        onConfirmSplit={vi.fn(() => null)}
        onConfirmMerge={vi.fn(() => null)}
        onConfirmInsert={onConfirmInsert}
        onConfirmDelete={vi.fn()}
      />,
    );

    const textInput = screen.getByPlaceholderText(/例如：/);
    // Inserting after anchor: 2 chars new vs 6 chars nextNeighbor ("next66") on [14, 18] (4.00s) => [14.00, 15.00]
    fireEvent.change(textInput, { target: { value: "xy" } });

    const [startInput, endInput] = screen.getAllByRole("spinbutton") as HTMLInputElement[];
    expect(startInput.value).toBe("14.00");
    expect(endInput.value).toBe("15.00");

    // Switch to before: 6 chars prevNeighbor ("prev66") vs 2 chars new on [6, 10] (4.00s) => [9.00, 10.00]
    fireEvent.click(screen.getByRole("button", { name: "插入於這行之前" }));
    expect(startInput.value).toBe("9.00");
    expect(endInput.value).toBe("10.00");

    fireEvent.click(screen.getByRole("button", { name: "確認新增" }));
    expect(onConfirmInsert).toHaveBeenCalledWith(
      1,
      { start: 9, end: 10, text: "xy" },
      true,
    );
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("edits lyric text and toggles parentheses in edit mode", () => {
    const onClose = vi.fn();
    const onConfirmEdit = vi.fn(() => null);

    render(
      <LyricLineModal
        modal={{
          mode: "edit",
          lineIndex: 2,
          line: { start: 121.79, end: 128.3, text: "ずっとこのままでいようよ", overlap: true },
        }}
        currentTime={122}
        onClose={onClose}
        onConfirmEdit={onConfirmEdit}
        onConfirmSplit={vi.fn(() => null)}
        onConfirmMerge={vi.fn(() => null)}
        onConfirmInsert={vi.fn(() => null)}
        onConfirmDelete={vi.fn()}
      />,
    );

    const input = screen.getByRole("textbox") as HTMLInputElement;
    expect(input.value).toBe("ずっとこのままでいようよ");

    fireEvent.click(screen.getByRole("button", { name: "切換括號 ()" }));
    expect(input.value).toBe("(ずっとこのままでいようよ)");

    fireEvent.click(screen.getByRole("button", { name: "確認修改" }));
    expect(onConfirmEdit).toHaveBeenCalledWith(2, "(ずっとこのままでいようよ)");
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("LyricsArea dev merge button", () => {
  it("renders merge button on non-last lines only and edit button on all lines", () => {
    const onOpenMergeModal = vi.fn();
    const onOpenEditModal = vi.fn();

    render(
      <LyricsArea
        lyrics={[
          { start: 0, end: 2, text: "first" },
          { start: 2, end: 4, text: "second" },
        ]}
        ouenPoints={[]}
        currentIndex={null}
        currentTime={0}
        onSeek={vi.fn()}
        devMode
        renderDevLineToolbar={({ line, lineIndex, isLocked, hasOuen }) => (
          <DevLineToolbar
            line={line}
            lineIndex={lineIndex}
            currentTime={0}
            isLocked={isLocked}
            onAdjustLineTime={vi.fn()}
            onOpenEditModal={onOpenEditModal}
            onOpenMergeModal={onOpenMergeModal}
            canMergeNext={lineIndex + 1 < 2}
            hasOuen={hasOuen}
          />
        )}
      />,
    );

    const moreButtons = screen.getAllByRole("button", { name: "更多歌詞操作" });
    expect(moreButtons).toHaveLength(2);

    fireEvent.click(moreButtons[1]);
    fireEvent.click(screen.getByRole("menuitem", { name: "編輯這行歌詞文字" }));
    expect(onOpenEditModal).toHaveBeenCalledWith(1);
    expect(screen.queryByRole("menuitem", { name: "與下一行合併為一行" })).toBeNull();

    fireEvent.click(moreButtons[0]);
    fireEvent.click(screen.getByRole("menuitem", { name: "與下一行合併為一行" }));
    expect(onOpenMergeModal).toHaveBeenCalledWith(0);
  });

  it("seeks slightly inside the clicked lyric line to avoid boundary rounding back to previous line", () => {
    Element.prototype.scrollIntoView = vi.fn();
    const onSeek = vi.fn();
    render(
      <LyricsArea
        lyrics={[
          { start: 0, end: 2, text: "first" },
          { start: 2, end: 5, text: "second" },
        ]}
        ouenPoints={[]}
        currentIndex={0}
        currentTime={1}
        onSeek={onSeek}
      />,
    );

    fireEvent.click(screen.getByText("second"));
    expect(onSeek).toHaveBeenCalledWith(2.02);
  });
});
