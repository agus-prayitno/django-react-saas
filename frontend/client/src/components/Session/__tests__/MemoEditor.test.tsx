import { act, fireEvent, render, screen } from "@testing-library/react";
import { Provider } from "mobx-react";
import { SuggestionStore } from "_common/stores/SuggestionStore";
import { MemoEditor } from "../MemoEditor";

jest.mock("../MemoEditor.module.scss", () => ({}));
jest.mock("../CommentArea.module.scss", () => ({ focus: "focus" }));

const suggestions = [
  { uuid: "s1", suggestion: "How was your week?" },
  { uuid: "s2", suggestion: "Any blockers?" },
] as any;

async function setup(props: any = {}) {
  const service = { list: jest.fn().mockResolvedValue(suggestions) };
  const store = new SuggestionStore(service as any);
  const onChange = jest.fn();
  const ui = (p: any) => (
    <Provider suggestionStore={store}>
      <MemoEditor language="en" lastSaved={0} onChange={onChange} {...p} />
    </Provider>
  );
  const utils = render(ui(props));
  // let the suggestion load finish while still mounted, inside act
  await act(async () => {});
  return { ...utils, service, store, onChange, ui };
}

describe("MemoEditor", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("loads suggestions for the language on mount and shows the initial value", async () => {
    const { service } = await setup({ initialValue: "start" });
    await act(async () => {});
    expect(service.list).toHaveBeenCalledWith("en");
    expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe(
      "start",
    );
  });

  it("sends typed text once after one second", async () => {
    const { onChange } = await setup();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "a" } });
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "ab" } });
    expect(onChange).not.toHaveBeenCalled();
    await act(async () => {
      jest.advanceTimersByTime(1100);
    });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith("ab");
  });

  it("shows the saved time only when lastSaved is set", async () => {
    const first = await setup({ lastSaved: 0 });
    expect(screen.queryByText(/MEMO.WAS_SAVED/)).toBeNull();
    first.unmount();
    await setup({ lastSaved: new Date(2026, 0, 1, 10, 30).getTime() });
    expect(screen.getByText(/MEMO.WAS_SAVED/)).toBeTruthy();
  });

  it("hides the suggestion button unless asked", async () => {
    await setup();
    expect(screen.queryByText("SUGGESTIONS.ADD")).toBeNull();
  });

  it("opens suggestions, copies one into an empty memo, then appends on a new line", async () => {
    const { service } = await setup({ showSuggestionButton: true });
    await act(async () => {});
    await act(async () => {
      fireEvent.click(screen.getByText("SUGGESTIONS.ADD"));
    });
    expect(service.list).toHaveBeenCalledTimes(2);
    expect(screen.getByText("How was your week?")).toBeTruthy();

    const copies = Array.from(document.querySelectorAll(".modal-body a"));
    expect(copies).toHaveLength(2);
    fireEvent.click(copies[0]);
    expect(screen.getByText("SUGGESTIONS.DID_COPY")).toBeTruthy();
    const area = document.querySelector("textarea") as HTMLTextAreaElement;
    expect(area.value).toBe("How was your week?");
    fireEvent.click(copies[1]);
    expect(area.value).toBe("How was your week?\nAny blockers?");
  });

  it("refreshes suggestions and closes the dialog", async () => {
    const { service } = await setup({ showSuggestionButton: true });
    await act(async () => {});
    await act(async () => {
      fireEvent.click(screen.getByText("SUGGESTIONS.ADD"));
    });
    await act(async () => {
      fireEvent.click(screen.getByText("SUGGESTIONS.REFRESH"));
    });
    expect(service.list).toHaveBeenCalledTimes(3);
    // closing also reloads the suggestions, so wait for that too
    await act(async () => {
      fireEvent.click(document.querySelector(".modal-header button")!);
    });
    expect(screen.queryByText("SUGGESTIONS.TITLE")).toBeNull();
  });

  it("swaps the text and does not send the old one when the initial value changes", async () => {
    const { rerender, ui, onChange } = await setup({ initialValue: "one" });
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "typed" },
    });
    rerender(ui({ initialValue: "two" }));
    expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe(
      "two",
    );
    await act(async () => {
      jest.advanceTimersByTime(1100);
    });
    expect(onChange).not.toHaveBeenCalled();
  });

  it("styles the box while the memo is focused", async () => {
    await setup();
    const wrapper = () =>
      document.querySelector("textarea")!.parentElement!.parentElement!;
    expect(wrapper().className).not.toContain("focus");
    fireEvent.focus(screen.getByRole("textbox"));
    expect(wrapper().className).toContain("focus");
    fireEvent.blur(screen.getByRole("textbox"));
    expect(wrapper().className).not.toContain("focus");
  });
});
