import { act, fireEvent, render, screen } from "@testing-library/react";
import { Provider } from "mobx-react";
import { DashboardView } from "../DashboardView";

jest.mock("../Dashboard.module.scss", () => ({}));
jest.mock("../../People/Search.module.scss", () => ({}));
jest.mock("../../Screen/NavigationBar", () => ({ NavigationBar: () => null }));
jest.mock("../StatisticView", () => ({
  StatisticView: (p: any) => (
    <button onClick={() => p.fetchData("day", 1)}>stats</button>
  ),
}));
jest.mock("../RatingView", () => ({
  RatingView: (p: any) => (
    <button onClick={() => p.fetchData("day", 1)}>ratings</button>
  ),
}));
jest.mock("../CountView", () => ({
  CountView: (p: any) => (
    <button onClick={() => p.fetchData("day", 1)}>counts</button>
  ),
}));
jest.mock("../UserDashboardView", () => ({
  UserDashboardView: (p: any) =>
    p.show ? (
      <div>
        <span>user dashboard open</span>
        <button onClick={() => p.fetchData("week", 2)}>user stats</button>
        <button onClick={p.onClose}>close user</button>
      </div>
    ) : null,
}));
jest.mock("../SearchCard", () => ({
  SearchCard: (p: any) => (
    <button onClick={p.openDashboard}>card {p.profile.uuid}</button>
  ),
}));
jest.mock("../../Search/FilterModal", () => ({
  FilterModal: (p: any) =>
    p.show ? (
      <form onSubmit={p.onChange}>
        <span>filter open, current={p.current || "none"}</span>
        <span>departments={(p.items || []).join(",")}</span>
        <input type="radio" name="d" value="Sales" defaultChecked />
        <button type="submit">apply filter</button>
        <button type="button" onClick={p.onClose}>
          close filter
        </button>
      </form>
    ) : null,
}));
jest.mock("_common/components/InfiniteScroll", () => ({
  InfiniteScroll: (p: any) => (
    <div>
      {p.children}
      {p.hasMore && <button onClick={p.onLoadMore}>load more</button>}
    </div>
  ),
}));

const person = (n: number) => ({ id: n, uuid: `u${n}` });
const result = (n: number, total = n, departments = ["Sales", "HR"]) => ({
  departments,
  result_count: total,
  results: Array.from({ length: n }, (_v, i) => person(i + 1)),
});

function setup(desktop = true, searchResult: any = result(2)) {
  const user = { search: jest.fn().mockResolvedValue(searchResult) };
  const graph = {
    getStats: jest.fn().mockResolvedValue({}),
    getRatings: jest.fn().mockResolvedValue({}),
    getCounts: jest.fn().mockResolvedValue({}),
    getUserStats: jest.fn().mockResolvedValue({}),
  };
  const viewStore = { desktop };
  const utils = render(
    <Provider user={user} graph={graph} viewStore={viewStore}>
      <DashboardView viewStore={viewStore as any} />
    </Provider>,
  );
  return { ...utils, user, graph };
}

const searchBox = () =>
  screen.getByPlaceholderText("Type a name, email or department");

const type = async (text: string) => {
  fireEvent.change(searchBox(), { target: { value: text } });
  // The search waits half a second after the last key press.
  await act(async () => {
    jest.advanceTimersByTime(500);
  });
};

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe("DashboardView", () => {
  it("shows the company report and wires each chart to the graph service", async () => {
    const { graph } = setup(true);
    expect(screen.getByText("Company Report")).toBeTruthy();
    expect(screen.getByText("Search Employee")).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByText("stats"));
      fireEvent.click(screen.getByText("ratings"));
      fireEvent.click(screen.getByText("counts"));
    });
    expect(graph.getStats).toHaveBeenCalledWith("day", 1);
    expect(graph.getRatings).toHaveBeenCalledWith("day", 1);
    expect(graph.getCounts).toHaveBeenCalledWith("day", 1);
  });

  it("shows the charts without the desktop titles on mobile", () => {
    setup(false);
    expect(screen.getByText("stats")).toBeTruthy();
    expect(screen.queryByText("Company Report")).toBeNull();
    expect(screen.queryByText("Search Employee")).toBeNull();
  });

  it("searches after typing, replacing the charts with the people found", async () => {
    const { user } = setup();
    await type("bert");
    expect(user.search).toHaveBeenCalledWith("bert", undefined, 1);
    expect(await screen.findByText("card u1")).toBeTruthy();
    expect(screen.getByText("card u2")).toBeTruthy();
    expect(screen.queryByText("stats")).toBeNull();
    expect((searchBox() as HTMLInputElement).value).toBe("bert");
  });

  it("does not search before the typing pause is over", async () => {
    const { user } = setup();
    fireEvent.change(searchBox(), { target: { value: "be" } });
    await act(async () => {
      jest.advanceTimersByTime(300);
    });
    expect(user.search).not.toHaveBeenCalled();
  });

  it("shows nothing for a search with no results", async () => {
    setup(true, result(0));
    await type("nobody");
    expect(screen.queryByText(/card u/)).toBeNull();
    expect(screen.queryByText("stats")).toBeNull();
  });

  it("goes back to the charts when the text is deleted", async () => {
    const { user } = setup();
    await type("bert");
    await screen.findByText("card u1");
    fireEvent.change(searchBox(), { target: { value: "" } });
    expect(screen.getByText("stats")).toBeTruthy();
    expect(screen.queryByText("card u1")).toBeNull();
    await act(async () => {
      jest.advanceTimersByTime(500);
    });
    expect(user.search).toHaveBeenCalledTimes(1);
  });

  it("goes back to the charts with the clear button", async () => {
    setup();
    await type("bert");
    await screen.findByText("card u1");
    fireEvent.click(document.querySelector("button.btn-outline-secondary")!);
    expect((searchBox() as HTMLInputElement).value).toBe("");
    expect(screen.getByText("stats")).toBeTruthy();
  });

  it("opens a person's dashboard and loads their stats by uuid", async () => {
    const { graph } = setup();
    await type("bert");
    fireEvent.click(await screen.findByText("card u2"));
    expect(screen.getByText("user dashboard open")).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByText("user stats"));
    });
    expect(graph.getUserStats).toHaveBeenCalledWith("u2", "week", 2);
    fireEvent.click(screen.getByText("close user"));
    expect(screen.queryByText("user dashboard open")).toBeNull();
  });

  it("enables the department filter only when there is more than one", async () => {
    const filterButton = () =>
      document.querySelector("button.filterButton") as HTMLButtonElement;

    const one = setup(true, result(2, 2, ["Sales"]));
    await type("bert");
    await screen.findByText("card u1");
    expect(filterButton().disabled).toBe(true);
    one.unmount();

    setup(true, result(2, 2, ["Sales", "HR"]));
    await type("bert");
    await screen.findByText("card u1");
    expect(filterButton().disabled).toBe(false);
  });

  it("filters the search by department and closes the filter", async () => {
    const { user } = setup();
    await type("bert");
    await screen.findByText("card u1");
    fireEvent.click(document.querySelector("button.filterButton")!);
    expect(screen.getByText("filter open, current=none")).toBeTruthy();
    expect(screen.getByText("departments=Sales,HR")).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByText("apply filter"));
    });
    expect(user.search).toHaveBeenLastCalledWith("bert", "Sales", 1);
    expect(screen.queryByText(/filter open/)).toBeNull();
  });

  it("closes the filter without searching again", async () => {
    const { user } = setup();
    await type("bert");
    await screen.findByText("card u1");
    fireEvent.click(document.querySelector("button.filterButton")!);
    fireEvent.click(screen.getByText("close filter"));
    expect(screen.queryByText(/filter open/)).toBeNull();
    expect(user.search).toHaveBeenCalledTimes(1);
  });

  it("loads the next page and adds it to the people already shown", async () => {
    const { user } = setup(true, result(2, 4));
    await type("bert");
    await screen.findByText("card u1");
    user.search.mockResolvedValue({
      departments: ["Sales", "HR"],
      result_count: 4,
      results: [person(3), person(4)],
    });
    await act(async () => {
      fireEvent.click(screen.getByText("load more"));
    });
    expect(user.search).toHaveBeenLastCalledWith("bert", undefined, 2);
    expect(screen.getByText("card u1")).toBeTruthy();
    expect(screen.getByText("card u4")).toBeTruthy();
    expect(screen.queryByText("load more")).toBeNull();
  });

  it("stops watching the search text when it goes away", async () => {
    const { unmount, user } = setup();
    fireEvent.change(searchBox(), { target: { value: "bert" } });
    unmount();
    await act(async () => {
      jest.advanceTimersByTime(500);
    });
    expect(user.search).not.toHaveBeenCalled();
  });
});
