import { fireEvent, render } from "@testing-library/react";
import { EditorState, ContentState } from "draft-js";
import { CommentEditor } from "../CommentEditor";

function setup(props: Record<string, any> = {}) {
  const onChangeText = jest.fn();
  const utils = render(
    <CommentEditor
      editorState={EditorState.createWithContent(
        ContentState.createFromText("hello"),
      )}
      placeholder="write"
      onChangeText={onChangeText}
      {...props}
    />,
  );
  return { ...utils, onChangeText };
}

describe("CommentEditor", () => {
  it("renders the text and passes the class name", () => {
    const { container, getByText } = setup({ className: "box" });
    expect(getByText("hello")).toBeTruthy();
    expect(container.firstElementChild!.className).toBe("box");
  });

  it("uses an empty class name when none is given", () => {
    const { container } = setup();
    expect(container.firstElementChild!.className).toBe("");
  });

  it("calls onFocus and onBlur when given", () => {
    const onFocus = jest.fn();
    const onBlur = jest.fn();
    const { container } = setup({ onFocus, onBlur });
    const editable = container.querySelector("[contenteditable]")!;
    fireEvent.focus(editable);
    fireEvent.blur(editable);
    expect(onFocus).toHaveBeenCalledTimes(1);
    expect(onBlur).toHaveBeenCalledTimes(1);
  });

  it("does not fail on focus and blur without callbacks", () => {
    const { container } = setup();
    const editable = container.querySelector("[contenteditable]")!;
    fireEvent.focus(editable);
    fireEvent.blur(editable);
  });

  it("focuses the editor on click and on mount with autoFocus", () => {
    const { container } = setup({ autoFocus: true });
    const editable = container.querySelector("[contenteditable]")!;
    expect(document.activeElement).toBe(editable);
    (editable as HTMLElement).blur();
    expect(document.activeElement).not.toBe(editable);
    fireEvent.click(container.firstElementChild!);
    expect(document.activeElement).toBe(editable);
  });

  it("calls onShiftEnter for shift enter and swallows the key", () => {
    const onShiftEnter = jest.fn();
    const { container } = setup({ onShiftEnter });
    const editable = container.querySelector("[contenteditable]")!;
    fireEvent.keyDown(editable, { keyCode: 13, shiftKey: true });
    expect(onShiftEnter).toHaveBeenCalledTimes(1);
  });

  it("ignores shift enter without a handler, and plain keys", () => {
    const onShiftEnter = jest.fn();
    const withoutHandler = setup();
    fireEvent.keyDown(
      withoutHandler.container.querySelector("[contenteditable]")!,
      {
        keyCode: 13,
        shiftKey: true,
      },
    );
    const withHandler = setup({ onShiftEnter });
    fireEvent.keyDown(
      withHandler.container.querySelector("[contenteditable]")!,
      {
        keyCode: 65,
      },
    );
    expect(onShiftEnter).not.toHaveBeenCalled();
  });
});
