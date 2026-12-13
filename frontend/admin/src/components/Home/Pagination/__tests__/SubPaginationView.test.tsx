import { fireEvent, render, screen } from "@testing-library/react";
import { SubPaginationView } from "../SubPaginationView";

const mount = (count: number, current: number) => {
  const onGotoPage = jest.fn();
  const showGotoPage = jest.fn();
  const view = render(
    <ul>
      <SubPaginationView
        count={count}
        current={current}
        onGotoPage={onGotoPage}
        showGotoPage={showGotoPage}
      />
    </ul>,
  );
  return { onGotoPage, showGotoPage, view };
};

const labels = (view: ReturnType<typeof render>) =>
  Array.from(view.container.querySelectorAll("li")).map((li) =>
    li.textContent!.replace(/\s|More/g, "").trim(),
  );

describe("SubPaginationView", () => {
  it("shows every page for five pages or fewer and only moves to other pages", () => {
    const { onGotoPage, view } = mount(4, 2);
    expect(labels(view)).toEqual(["1", "2", "3", "4"]);
    fireEvent.click(screen.getByText("3"));
    expect(onGotoPage).toHaveBeenCalledWith(3);
    onGotoPage.mockClear();
    fireEvent.click(screen.getByText("2"));
    expect(onGotoPage).not.toHaveBeenCalled();
  });

  it("shows a trailing ellipsis near the start", () => {
    const { showGotoPage, view } = mount(9, 1);
    expect(view.container.querySelectorAll("li")).toHaveLength(5);
    expect(screen.getByText("9")).toBeTruthy();
    fireEvent.click(screen.getByText("More"));
    expect(showGotoPage).toHaveBeenCalled();
  });

  it("shows ellipses on both sides in the middle and jumps to the ends", () => {
    const { onGotoPage, showGotoPage } = mount(20, 10);
    expect(screen.getAllByText("More")).toHaveLength(2);
    fireEvent.click(screen.getAllByText("More")[0]);
    fireEvent.click(screen.getAllByText("More")[1]);
    expect(showGotoPage).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByText("1"));
    fireEvent.click(screen.getByText("20"));
    fireEvent.click(screen.getByText("11"));
    expect(onGotoPage.mock.calls.map((c) => c[0])).toEqual([1, 20, 11]);
  });

  it("does not move when the current first or last page is clicked", () => {
    const first = mount(9, 1);
    fireEvent.click(screen.getAllByText("1")[0]);
    expect(first.onGotoPage).not.toHaveBeenCalled();
    first.view.unmount();
    const last = mount(9, 9);
    fireEvent.click(screen.getByText("9"));
    expect(last.onGotoPage).not.toHaveBeenCalled();
    expect(screen.getAllByText("More")).toHaveLength(1);
  });
});
