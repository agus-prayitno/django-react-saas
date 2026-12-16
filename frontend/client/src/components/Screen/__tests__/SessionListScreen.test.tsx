import { fireEvent, render, screen } from "@testing-library/react";
import { Provider } from "mobx-react";
import {
  MemoryRouter,
  RouteComponentProps,
  useLocation,
} from "react-router-dom";
import {
  SessionListScreen,
  SessionListScreenNavbar,
} from "../SessionListScreen";

jest.mock("../NavigationBar", () => ({
  NavigationBar: (p: any) => (
    <div data-testid="nav">
      {p.title}|{String(p.mobileBack)}|{String(p.desktopBack)}
    </div>
  ),
}));
jest.mock("../../Session/SessionList", () => ({
  __esModule: true,
  default: (p: any) => (
    <div data-testid="list">
      list {p.uuid} lang={p.language} manager={String(p.isManager)} ratings=
      {p.ratings?.sessions.length}
      <button onClick={() => p.onViewSession("u1", "s9")}>open</button>
    </div>
  ),
}));

function Probe() {
  const l = useLocation();
  return (
    <>
      <div data-testid="loc">{l.pathname}</div>
      <div data-testid="state">{JSON.stringify(l.state)}</div>
    </>
  );
}

function setup(over: { store?: any; state?: any; pathname?: string } = {}) {
  const userStore: any = {
    profile: { profile: { active_language: "ja" } },
    ratings: new Map([["u1", { sessions: [{}, {}] }]]),
    error: null,
    isManager: jest.fn(() => true),
    loadRatingListForUuid: jest.fn(),
    loadUserProfile: jest.fn(),
    ...over.store,
  };
  const history: any = {
    push: jest.fn(),
    location: { state: over.state },
  };
  const utils = render(
    <MemoryRouter>
      <Provider userStore={userStore}>
        <SessionListScreen
          {...({
            match: { params: { uuid: "u1" } },
            history,
            location: { pathname: over.pathname ?? "/session/u1/list" },
          } as any)}
        />
      </Provider>
      <Probe />
    </MemoryRouter>,
  );
  return { ...utils, userStore, history };
}

describe("SessionListScreenNavbar", () => {
  it("titles the bar and shows only the mobile back button", () => {
    render(<SessionListScreenNavbar {...({} as RouteComponentProps)} />);
    expect(screen.getByTestId("nav").textContent).toBe(
      "SESSION_LIST|true|false",
    );
  });
});

describe("SessionListScreen", () => {
  it("loads the ratings and profile for the person in the URL", () => {
    const { userStore } = setup();
    expect(userStore.loadRatingListForUuid).toHaveBeenCalledWith("u1");
    expect(userStore.loadUserProfile).toHaveBeenCalledWith("u1");
  });

  it("passes language, role and ratings to the list", () => {
    setup({ store: { isManager: jest.fn(() => false) } });
    expect(screen.getByTestId("list").textContent).toContain(
      "list u1 lang=ja manager=false ratings=2",
    );
  });

  it("opens a session in the view screen", () => {
    const { history } = setup();
    fireEvent.click(screen.getByText("open"));
    expect(history.push).toHaveBeenCalledWith("/session/u1/view/s9");
  });

  it("redirects home with a flag when the store reports an error", () => {
    setup({ store: { error: new Error("boom") } });
    expect(screen.getByTestId("loc").textContent).toBe("/home");
    expect(screen.getByTestId("state").textContent).toBe(
      JSON.stringify({ redirected: true }),
    );
    expect(screen.queryByTestId("list")).toBeNull();
  });

  describe("redirect notice", () => {
    it("is hidden on a normal visit", () => {
      setup();
      expect(screen.queryByText("REDIRECT_NON_EXISTING_SESSION")).toBeNull();
    });

    it("shows when the user was redirected here", () => {
      setup({ state: { redirected: true } });
      expect(screen.getByText("REDIRECT_NON_EXISTING_SESSION")).toBeTruthy();
    });

    it("closes and resets the URL when the user presses Close", () => {
      const { history } = setup({ state: { redirected: true } });
      fireEvent.click(screen.getByRole("button", { name: "Close" }));
      expect(history.push).toHaveBeenCalledWith("/session/u1/list");
      expect(screen.queryByText("REDIRECT_NON_EXISTING_SESSION")).toBeNull();
    });
  });
});
