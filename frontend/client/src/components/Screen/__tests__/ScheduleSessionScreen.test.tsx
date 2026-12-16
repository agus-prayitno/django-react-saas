import { fireEvent, render, screen } from "@testing-library/react";
import { Provider } from "mobx-react";
import {
  MemoryRouter,
  RouteComponentProps,
  useLocation,
} from "react-router-dom";
import {
  ScheduleSessionScreen,
  ScheduleSessionScreenNavbar,
} from "../ScheduleSessionScreen";

jest.mock("_common/components/LoadingScreen", () => ({
  LoadingScreen: () => <div data-testid="loading" />,
}));
jest.mock("../NavigationBar", () => ({
  NavigationBar: (p: any) => (
    <div data-testid="nav">
      {p.title}|{String(p.mobileBack)}|{String(p.desktopBack)}
    </div>
  ),
}));
jest.mock("../../Title/TitleWithBorder", () => ({
  TitleWithBorder: (p: any) => <h2>{p.children}</h2>,
}));
jest.mock("../../Dashboard/StatisticView", () => ({
  StatisticView: (p: any) => (
    <button onClick={() => p.fetchData("week", 2)}>stats</button>
  ),
}));
jest.mock("../../Session/SessionList", () => ({
  __esModule: true,
  default: (p: any) => (
    <div data-testid="list">
      list {p.uuid} manager={String(p.isManager)}
      <button onClick={() => p.onViewSession("u1", "s9", true)}>open</button>
    </div>
  ),
}));
jest.mock("../../Session/CreateSession", () => ({
  CreateSession: (p: any) => (
    <div data-testid="create">
      create #{p.sessionNumber} id={String(p.sessionId)} desktop=
      {String(p.isDesktop)} manager={String(p.isManager)} rating=
      {p.rating?.uuid}
      <button onClick={() => p.onRate({ uuid: "r", subordinate_rating: 0 })}>
        rate zero
      </button>
      <button onClick={() => p.onRate({ uuid: "r", subordinate_rating: 4 })}>
        rate four
      </button>
      <button onClick={p.onRated}>rated</button>
      <button onClick={p.onRemoveRating}>remove</button>
    </div>
  ),
}));

const r = (uuid: string, date: string) => ({ uuid, date, length: 30 }) as any;

function Probe() {
  const l = useLocation();
  return (
    <>
      <div data-testid="loc">{l.pathname}</div>
      <div data-testid="state">{JSON.stringify(l.state)}</div>
    </>
  );
}

function setup(
  over: {
    store?: any;
    desktop?: boolean;
    sessionId?: string;
    state?: any;
  } = {},
) {
  const profile = { first_name: "Taro" };
  const userStore: any = {
    profile: { profile: { active_language: "ja" } },
    profiles: new Map([["u1", profile]]),
    ratings: new Map([
      ["u1", { sessions: [r("s2", "2026-02-01"), r("s1", "2026-01-01")] }],
    ]),
    error: null,
    isManager: jest.fn(() => true),
    loadRatingListForUuid: jest.fn(),
    loadUserProfile: jest.fn(),
    createOrEditRating: jest.fn(),
    removeRating: jest.fn(),
    ...over.store,
  };
  const viewStore: any = { desktop: over.desktop ?? true };
  const graph: any = { getUserStats: jest.fn() };
  const history: any = {
    push: jest.fn(),
    replace: jest.fn(),
    goBack: jest.fn(),
    location: { state: over.state },
  };
  const utils = render(
    <MemoryRouter>
      <Provider userStore={userStore} viewStore={viewStore} graph={graph}>
        <ScheduleSessionScreen
          {...({
            match: {
              params: { uuid: "u1", sessionId: over.sessionId },
            },
            history,
            location: { pathname: "/session/u1" },
          } as any)}
        />
      </Provider>
      <Probe />
    </MemoryRouter>,
  );
  return { ...utils, userStore, viewStore, history, graph, profile };
}

describe("ScheduleSessionScreenNavbar", () => {
  it("titles the bar and shows only the mobile back button", () => {
    render(<ScheduleSessionScreenNavbar {...({} as RouteComponentProps)} />);
    expect(screen.getByTestId("nav").textContent).toBe("SESSION|true|false");
  });
});

describe("ScheduleSessionScreen", () => {
  it("loads ratings and profile on mount", () => {
    const { userStore } = setup();
    expect(userStore.loadRatingListForUuid).toHaveBeenCalledWith("u1");
    expect(userStore.loadUserProfile).toHaveBeenCalledWith("u1");
  });

  it("shows a loader until the profile is loaded", () => {
    setup({ store: { profiles: new Map() } });
    expect(screen.getByTestId("loading")).toBeTruthy();
    expect(screen.queryByTestId("create")).toBeNull();
  });

  it("redirects home when the store reports an error", () => {
    setup({ store: { error: new Error("boom") } });
    expect(screen.getByTestId("loc").textContent).toBe("/home");
    expect(screen.getByTestId("state").textContent).toBe(
      JSON.stringify({ redirected: true }),
    );
  });

  describe("desktop", () => {
    it("shows the form and previous sessions side by side", () => {
      setup();
      expect(screen.getByText("Schedule a session")).toBeTruthy();
      expect(screen.getByText("Previous sessions")).toBeTruthy();
      expect(screen.getByTestId("list")).toBeTruthy();
    });

    it("numbers a new session after the existing ones", () => {
      setup();
      expect(screen.getByTestId("create").textContent).toContain("create #3");
    });

    it("numbers an existing session by date order", () => {
      setup({ sessionId: "s1" });
      expect(screen.getByTestId("create").textContent).toContain(
        "create #1 id=s1",
      );
    });

    it("hides the report from a manager", () => {
      setup({ store: { isManager: jest.fn(() => true) } });
      expect(screen.queryByText("Report")).toBeNull();
    });

    it("shows the report to a subordinate", () => {
      setup({ store: { isManager: jest.fn(() => false) } });
      expect(screen.getByText("Report")).toBeTruthy();
    });

    it("asks the graph service for the person's stats", () => {
      const { graph } = setup({ store: { isManager: jest.fn(() => false) } });
      fireEvent.click(screen.getByText("stats"));
      expect(graph.getUserStats).toHaveBeenCalledWith("u1", "week", 2);
    });

    it("opens a previous session in the view screen", () => {
      const { history } = setup();
      fireEvent.click(screen.getByText("open"));
      expect(history.push).toHaveBeenCalledWith({
        pathname: "/session/u1/view/s9",
      });
    });

    it("stays on the page after a rating and refreshes the list", () => {
      const { history, userStore } = setup();
      userStore.loadRatingListForUuid.mockClear();
      fireEvent.click(screen.getByText("rated"));
      expect(history.replace).not.toHaveBeenCalled();
      expect(userStore.loadRatingListForUuid).toHaveBeenCalledWith("u1");
    });

    it("shows the redirect notice and closes it", () => {
      const { history } = setup({ state: { redirected: true } });
      expect(screen.getByText("REDIRECT_NON_EXISTING_SESSION")).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Close" }));
      expect(history.push).toHaveBeenCalledWith("/session/u1");
      expect(screen.queryByText("REDIRECT_NON_EXISTING_SESSION")).toBeNull();
    });
  });

  describe("mobile", () => {
    it("shows only the form, with the rating being edited", () => {
      setup({ desktop: false, sessionId: "s2" });
      expect(screen.queryByText("Previous sessions")).toBeNull();
      expect(screen.getByTestId("create").textContent).toContain(
        "desktop=false",
      );
      expect(screen.getByTestId("create").textContent).toContain("rating=s2");
    });

    it("renders the form while the ratings are still loading", () => {
      setup({ desktop: false, sessionId: "s2", store: { ratings: new Map() } });
      expect(screen.getByTestId("create").textContent).toContain("create #1");
    });

    it("goes back to the list after a rating", () => {
      const { history } = setup({ desktop: false });
      fireEvent.click(screen.getByText("rated"));
      expect(history.replace).toHaveBeenCalledWith("/session/u1/list");
    });
  });

  describe("rating", () => {
    it("saves as the subordinate when the user is not a manager", () => {
      const { userStore, profile } = setup({
        store: { isManager: jest.fn(() => false) },
      });
      fireEvent.click(screen.getByText("rate four"));
      expect(userStore.createOrEditRating).toHaveBeenCalledWith(profile, true, {
        uuid: "r",
        subordinate_rating: 4,
      });
    });

    it("saves as the manager and drops an unset subordinate rating", () => {
      const { userStore, profile } = setup();
      fireEvent.click(screen.getByText("rate zero"));
      expect(userStore.createOrEditRating).toHaveBeenCalledWith(
        profile,
        false,
        { uuid: "r" },
      );
    });

    it("removes the session and goes back", () => {
      const { userStore, history } = setup({ sessionId: "s1" });
      fireEvent.click(screen.getByText("remove"));
      expect(userStore.removeRating).toHaveBeenCalledWith("u1", "s1");
      expect(history.goBack).toHaveBeenCalled();
    });
  });
});
