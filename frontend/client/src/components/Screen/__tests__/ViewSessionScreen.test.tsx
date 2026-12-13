import { act, fireEvent, render, screen } from "@testing-library/react";
import { Provider } from "mobx-react";
import { MemoryRouter, useLocation } from "react-router-dom";
import {
  ViewSessionScreen,
  ViewSessionScreenNavbar,
} from "../ViewSessionScreen";

jest.mock("_common/components/LoadingScreen", () => ({
  LoadingScreen: () => <div data-testid="loading" />,
}));

const mockLoadComments = jest.fn();
jest.mock("_common/stores/CommentStore", () => ({
  CommentStore: jest.fn().mockImplementation(() => ({
    loadComments: mockLoadComments,
  })),
}));
jest.mock("_common/stores/SuggestionStore", () => ({
  SuggestionStore: jest.fn().mockImplementation(() => ({})),
}));
jest.mock("../NavigationBar", () => ({
  NavigationBar: (p: any) => (
    <div data-testid="nav">
      {p.title}|{String(p.mobileBack)}|{String(p.desktopBack)}
    </div>
  ),
}));
jest.mock("../../Session/CommentArea", () => ({
  CommentArea: (p: any) => (
    <div data-testid="comments">
      comments {p.sessionId} #{p.sessionNumber} manager={String(p.isManager)}{" "}
      completed={String(p.completed)} lang={p.language}
    </div>
  ),
}));
jest.mock("../../Session/EditSession", () => ({
  EditSession: (p: any) => (
    <div data-testid="edit">
      edit {p.sessionId} #{p.sessionNumber} memo={p.sessionMemo} saved=
      {p.sessionMemoLastSaved} prev={String(!!p.onPrevious)} next=
      {String(!!p.onNext)}
      <button onClick={() => p.onRate({ uuid: "r" })}>rate</button>
      <button onClick={() => p.onRated()}>rated</button>
      <button onClick={() => p.onMemo({ memo: "a" })}>memo a</button>
      <button onClick={() => p.onMemo({ memo: "b" })}>memo b</button>
      <button onClick={p.onRemoveRating}>remove</button>
      <button onClick={p.onPrevious}>previous</button>
      <button onClick={p.onNext}>next</button>
    </div>
  ),
}));

const r = (uuid: string, date: string, sub?: number) =>
  ({ uuid, date, length: 30, subordinate_rating: sub }) as any;

function Probe() {
  const l = useLocation();
  return (
    <div data-testid="loc">{`${l.pathname}|${JSON.stringify(l.state)}`}</div>
  );
}

function setup(
  over: { store?: any; desktop?: boolean; sessionId?: string } = {},
) {
  const userStore: any = {
    profile: { profile: { active_language: "ja" } },
    profiles: new Map([["u1", { first_name: "Taro", last_name: "Yamada" }]]),
    ratings: new Map([
      [
        "u1",
        {
          sessions: [
            r("s3", "2026-03-01"),
            r("s1", "2026-01-01"),
            r("s2", "2026-02-01", 4),
          ],
        },
      ],
    ]),
    userMemo: { memo: "my memo", session: "s2" },
    sessionMemoLastSaved: { sessionId: "s2", timestamp: 123 },
    error: null,
    isManager: jest.fn(() => true),
    loadUserProfile: jest.fn(),
    loadRatingListForUuid: jest.fn(),
    getMemo: jest.fn(),
    createOrEditRating: jest.fn(),
    createOrUpdateMemo: jest.fn(),
    removeRating: jest.fn(),
    ...over.store,
  };
  const viewStore: any = { desktop: over.desktop ?? true };
  const history: any = { goBack: jest.fn(), replace: jest.fn() };
  const service: any = { comment: {}, suggestion: {} };
  const utils = render(
    <MemoryRouter>
      <Provider userStore={userStore} viewStore={viewStore} service={service}>
        <ViewSessionScreen
          {...({
            match: {
              params: { uuid: "u1", sessionId: over.sessionId ?? "s2" },
            },
            history,
            location: {},
          } as any)}
        />
      </Provider>
      <Probe />
    </MemoryRouter>,
  );
  return { ...utils, userStore, viewStore, history };
}

beforeEach(() => {
  jest.useFakeTimers();
  mockLoadComments.mockClear();
});
afterEach(() => jest.useRealTimers());

describe("ViewSessionScreenNavbar", () => {
  const nav = (profile: any) =>
    render(
      <Provider
        userStore={{ profiles: new Map(profile ? [["u1", profile]] : []) }}
      >
        <ViewSessionScreenNavbar
          {...({ match: { params: { uuid: "u1" } } } as any)}
        />
      </Provider>,
    );

  it("titles the bar with the person's name and shows back buttons", () => {
    nav({ first_name: "Taro", last_name: "Yamada" });
    expect(screen.getByTestId("nav").textContent).toBe("Yamada Taro|true|true");
  });

  it("has an empty title until the profile is loaded", () => {
    nav(undefined);
    expect(screen.getByTestId("nav").textContent).toBe("|true|true");
  });
});

describe("ViewSessionScreen", () => {
  it("loads profile, ratings, memo and comments on mount", () => {
    const { userStore } = setup();
    expect(userStore.loadUserProfile).toHaveBeenCalledWith("u1");
    expect(userStore.loadRatingListForUuid).toHaveBeenCalledWith("u1");
    expect(userStore.getMemo).toHaveBeenCalledWith("s2");
    expect(mockLoadComments).toHaveBeenCalledWith("s2");
  });

  it("refreshes comments every 5 seconds and stops after unmount", () => {
    const { unmount } = setup();
    mockLoadComments.mockClear();
    act(() => {
      jest.advanceTimersByTime(10000);
    });
    expect(mockLoadComments).toHaveBeenCalledTimes(2);
    unmount();
    act(() => {
      jest.advanceTimersByTime(10000);
    });
    expect(mockLoadComments).toHaveBeenCalledTimes(2);
  });

  describe("layout", () => {
    it("shows comments and session side by side on desktop", () => {
      setup();
      expect(screen.getByTestId("comments").textContent).toContain(
        "comments s2 #2 manager=true completed=true lang=ja",
      );
      expect(screen.getByTestId("edit").textContent).toContain(
        "edit s2 #2 memo=my memo saved=123 prev=true next=true",
      );
    });

    it("uses tabs on mobile", () => {
      setup({ desktop: false });
      expect(screen.getByRole("tab", { name: "TAB.COMMENTS" })).toBeTruthy();
      fireEvent.click(screen.getByRole("tab", { name: "TAB.SESSION" }));
      expect(
        screen
          .getByRole("tab", { name: "TAB.SESSION" })
          .getAttribute("aria-selected"),
      ).toBe("true");
      expect(screen.getByTestId("edit")).toBeTruthy();
    });

    it("marks the session incomplete when there is no subordinate rating", () => {
      setup({ sessionId: "s1" });
      expect(screen.getByTestId("comments").textContent).toContain(
        "completed=false",
      );
    });

    it("ignores a memo saved for a different session", () => {
      setup({
        store: { sessionMemoLastSaved: { sessionId: "other", timestamp: 9 } },
      });
      expect(screen.getByTestId("edit").textContent).toContain("saved=0");
    });

    it("has no previous on the first session and no next on the last", () => {
      const first = setup({ sessionId: "s1" });
      expect(screen.getByTestId("edit").textContent).toContain(
        "prev=false next=true",
      );
      first.unmount();
      setup({ sessionId: "s3" });
      expect(screen.getByTestId("edit").textContent).toContain(
        "prev=true next=false",
      );
    });
  });

  describe("states that do not render the session", () => {
    it("shows loading while the peer profile is missing", () => {
      setup({ store: { profiles: new Map() } });
      expect(screen.getByTestId("loading")).toBeTruthy();
      expect(screen.queryByTestId("edit")).toBeNull();
      expect(screen.getByTestId("loc").textContent).toBe("/|undefined");
    });

    it("shows loading while no ratings have arrived", () => {
      setup({ store: { ratings: new Map() } });
      expect(screen.getByTestId("loading")).toBeTruthy();
      expect(screen.queryByTestId("edit")).toBeNull();
      expect(screen.getByTestId("loc").textContent).toBe("/|undefined");
    });

    it("redirects to the session page on desktop when the session is unknown", () => {
      setup({ sessionId: "nope" });
      expect(screen.getByTestId("loc").textContent).toBe(
        '/session/u1|{"redirected":true}',
      );
    });

    it("redirects to the session list on mobile when the session is unknown", () => {
      setup({ sessionId: "nope", desktop: false });
      expect(screen.getByTestId("loc").textContent).toBe(
        '/session/u1/list|{"redirected":true}',
      );
    });

    it("redirects home when the store reports an error", () => {
      setup({ store: { ratings: new Map(), error: "bad" } });
      expect(screen.getByTestId("loc").textContent).toBe(
        '/home/|{"redirected":true}',
      );
    });
  });

  describe("actions", () => {
    it("drops a pending memo save when the screen unmounts", () => {
      const { userStore, unmount } = setup();
      fireEvent.click(screen.getByText("memo a"));
      unmount();
      act(() => {
        jest.advanceTimersByTime(3000);
      });
      expect(userStore.createOrUpdateMemo).not.toHaveBeenCalled();
    });

    it("rates as a subordinate when the viewer is not the manager", () => {
      const { userStore } = setup({
        store: { isManager: jest.fn(() => false) },
      });
      fireEvent.click(screen.getByText("rate"));
      expect(userStore.createOrEditRating).toHaveBeenCalledWith(
        userStore.profiles.get("u1"),
        true,
        { uuid: "r" },
      );
    });

    it("rates as a manager when the viewer is the manager", () => {
      const { userStore } = setup();
      fireEvent.click(screen.getByText("rate"));
      expect(userStore.createOrEditRating.mock.calls[0][1]).toBe(false);
    });

    it("goes back after rating on mobile only, and always reloads ratings", () => {
      const mobile = setup({ desktop: false });
      fireEvent.click(screen.getByRole("tab", { name: "TAB.SESSION" }));
      mobile.userStore.loadRatingListForUuid.mockClear();
      fireEvent.click(screen.getByText("rated"));
      expect(mobile.history.goBack).toHaveBeenCalled();
      expect(mobile.userStore.loadRatingListForUuid).toHaveBeenCalledWith("u1");
      mobile.unmount();

      const desktop = setup();
      fireEvent.click(screen.getByText("rated"));
      expect(desktop.history.goBack).not.toHaveBeenCalled();
    });

    it("saves the memo only after two quiet seconds, using the latest text", () => {
      const { userStore } = setup();
      fireEvent.click(screen.getByText("memo a"));
      act(() => {
        jest.advanceTimersByTime(1500);
      });
      fireEvent.click(screen.getByText("memo b"));
      act(() => {
        jest.advanceTimersByTime(1500);
      });
      expect(userStore.createOrUpdateMemo).not.toHaveBeenCalled();
      act(() => {
        jest.advanceTimersByTime(600);
      });
      expect(userStore.createOrUpdateMemo).toHaveBeenCalledTimes(1);
      expect(userStore.createOrUpdateMemo).toHaveBeenCalledWith({ memo: "b" });
    });

    it("asks before removing; no keeps the session", () => {
      const { userStore } = setup();
      fireEvent.click(screen.getByText("remove"));
      expect(
        screen.getByText("Are you sure you want to remove the session?"),
      ).toBeTruthy();
      fireEvent.click(screen.getByText("No"));
      expect(userStore.removeRating).not.toHaveBeenCalled();
      expect(
        screen.queryByText("Are you sure you want to remove the session?"),
      ).toBeNull();
    });

    it("removes the session and goes back on yes", () => {
      const { userStore, history } = setup();
      fireEvent.click(screen.getByText("remove"));
      fireEvent.click(screen.getByText("Yes"));
      expect(userStore.removeRating).toHaveBeenCalledWith("u1", "s2");
      expect(history.goBack).toHaveBeenCalled();
    });

    it("moves to the next session in date order and reloads its memo and comments", () => {
      const { userStore, history } = setup();
      mockLoadComments.mockClear();
      fireEvent.click(screen.getByText("next"));
      expect(history.replace).toHaveBeenCalledWith("/session/u1/view/s3");
      expect(userStore.getMemo).toHaveBeenLastCalledWith("s3");
      expect(mockLoadComments).toHaveBeenCalledWith("s3");
    });

    it("moves to the previous session", () => {
      const { userStore, history } = setup();
      fireEvent.click(screen.getByText("previous"));
      expect(history.replace).toHaveBeenCalledWith("/session/u1/view/s1");
      expect(userStore.getMemo).toHaveBeenLastCalledWith("s1");
    });
  });
});
