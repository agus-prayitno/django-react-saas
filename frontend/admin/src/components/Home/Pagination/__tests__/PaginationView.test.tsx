import { fireEvent, render } from "@testing-library/react";
import { PaginationView } from "../PaginationView";

const mount = (count: number, current: number) => {
  const onGotoPage = jest.fn();
  const showGotoPage = jest.fn();
  const view = render(
    <PaginationView
      count={count}
      current={current}
      onGotoPage={onGotoPage}
      showGotoPage={showGotoPage}
    />,
  );
  const item = (cls: string) =>
    view.container.querySelector(`.${cls}`) as HTMLElement;
  const click = (cls: string) => {
    const li = item(cls);
    fireEvent.click(li.querySelector("a,button,span") ?? li);
  };
  return { onGotoPage, showGotoPage, view, item, click };
};

describe("PaginationView", () => {
  it("disables first and previous on the first page", () => {
    const { item, onGotoPage, click } = mount(5, 1);
    expect(item("page-item").className).toContain("disabled");
    click("page-item");
    expect(onGotoPage).not.toHaveBeenCalled();
  });

  it("moves to first, previous, next and last from a middle page", () => {
    const { view, onGotoPage } = mount(9, 5);
    const arrows = Array.from(view.container.querySelectorAll("li")).filter(
      (li) => /«|‹|›|»|First|Previous|Next|Last/.test(li.textContent ?? ""),
    );
    expect(arrows).toHaveLength(4);
    arrows.forEach((li) =>
      fireEvent.click(li.querySelector("a,button,span") ?? li),
    );
    expect(onGotoPage.mock.calls.map((c) => c[0])).toEqual([1, 4, 6, 9]);
  });

  it("disables next and last on the last page", () => {
    const { view } = mount(9, 9);
    const items = Array.from(view.container.querySelectorAll("li"));
    expect(items[items.length - 1].className).toContain("disabled");
    expect(items[items.length - 2].className).toContain("disabled");
  });
});
