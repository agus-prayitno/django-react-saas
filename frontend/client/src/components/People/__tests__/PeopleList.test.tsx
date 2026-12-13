import { act, fireEvent, render, screen } from "@testing-library/react";
import { Provider } from "mobx-react";
import { MemoryRouter } from "react-router-dom";
import { RelationshipStatus } from "_common/services/UserService";
import PeopleList from "../PeopleList";

jest.mock("_common/components/LoadingScreen", () => ({
  LoadingScreen: () => <div data-testid="loading" />,
}));
jest.mock("../../Profile/ProfileCard", () => ({
  ProfileCard: (p: any) => (
    <div data-testid={`card-${p.profile.uuid}`}>
      card {p.profile.uuid} manager={String(p.isManager)}
      <button onClick={() => p.onRemove(p.profile.uuid)}>
        remove {p.profile.uuid}
      </button>
      <button onClick={() => p.onViewDashboard(p.profile.uuid)}>
        dashboard {p.profile.uuid}
      </button>
    </div>
  ),
}));
jest.mock("../../Profile/ProfileCardLarge", () => ({
  ProfileCardLarge: (p: any) => (
    <div data-testid={`card-${p.profile.uuid}`}>
      large {p.profile.uuid}
      <button onClick={() => p.onRemove(p.profile.uuid)}>
        remove {p.profile.uuid}
      </button>
    </div>
  ),
}));
jest.mock("../../Profile/InvitationCard", () => ({
  InvitationCard: (p: any) => (
    <div data-testid={`card-${p.profile.uuid}`}>
      invite {p.profile.uuid}
      <button onClick={() => p.onAccept(p.profile.id)}>
        accept {p.profile.uuid}
      </button>
      <button onClick={() => p.onReject(p.profile.id)}>
        reject {p.profile.uuid}
      </button>
      <button onClick={() => p.onResend(p.profile.id)}>
        resend {p.profile.uuid}
      </button>
    </div>
  ),
}));
jest.mock("../../Dashboard/UserDashboardView", () => ({
  UserDashboardView: (p: any) => (
    <div data-testid="dashboard" data-show={String(p.show)}>
      <button onClick={() => p.fetchData("week", 1)}>fetch</button>
      <button onClick={p.onClose}>close dashboard</button>
    </div>
  ),
}));

const approved = (id: number, uuid: string) =>
  ({
    id,
    uuid,
    status: RelationshipStatus.APPROVED,
    requester_id: 999,
  }) as any;
// requester_id === id means the other person sent us the invitation
const received = (id: number, uuid: string) =>
  ({
    id,
    uuid,
    status: RelationshipStatus.SENT,
    requester_id: id,
  }) as any;
const sent = (id: number, uuid: string) =>
  ({
    id,
    uuid,
    status: RelationshipStatus.SENT,
    requester_id: 999,
  }) as any;

function setup(over: any = {}) {
  const graph = { getUserStats: jest.fn(async () => ({})) };
  const userStore: any = { error: "boom" };
  const props = {
    isDesktop: true,
    profile: {
      profile: { id: 1 },
      manager: [approved(2, "m1")],
      subordinate: [approved(3, "s1")],
    },
    onRejectInvite: jest.fn(),
    onResendInvite: jest.fn(),
    onAcceptInvite: jest.fn(),
    loadProfile: jest.fn(),
    location: { pathname: "/people", search: "", state: undefined },
    history: { push: jest.fn(), replace: jest.fn() },
    match: { params: {} },
    ...over,
  };
  const utils = render(
    <MemoryRouter>
      <Provider graph={graph} userStore={userStore} user={{}} relationship={{}}>
        <PeopleList {...(props as any)} />
      </Provider>
    </MemoryRouter>,
  );
  return { ...utils, props, graph, userStore };
}

describe("PeopleList", () => {
  it("shows the loading screen while the profile is null", () => {
    const { props } = setup({ profile: null });
    expect(screen.getByTestId("loading")).toBeTruthy();
    expect(screen.queryByText("Managers")).toBeNull();
    expect(props.loadProfile).toHaveBeenCalledTimes(1);
  });

  describe("desktop", () => {
    it("lists managers and subordinates with add links", () => {
      const { container } = setup();
      expect(screen.getByText("Managers")).toBeTruthy();
      expect(screen.getByText("Subordinates")).toBeTruthy();
      expect(screen.getByTestId("card-m1").textContent).toContain(
        "manager=true",
      );
      expect(screen.getByTestId("card-s1").textContent).toContain(
        "manager=false",
      );
      const hrefs = Array.from(container.querySelectorAll("a")).map((a) =>
        a.getAttribute("href"),
      );
      expect(hrefs).toContain("/people/search?manager=true");
      expect(hrefs).toContain("/people/search?manager=false");
    });

    it("renders pending relationships as invitation cards", () => {
      setup({
        profile: {
          profile: { id: 1 },
          manager: [received(2, "m1")],
          subordinate: [sent(3, "s1")],
        },
      });
      expect(screen.getByTestId("card-m1").textContent).toContain("invite");
      expect(screen.getByTestId("card-s1").textContent).toContain("invite");
    });

    it("renders nothing in the lists when the user has no own profile", () => {
      setup({
        profile: { profile: null, manager: [], subordinate: [] },
      });
      expect(screen.queryByText("Add manager")).toBeNull();
    });

    it("puts approved people after pending invitations", () => {
      setup({
        profile: {
          profile: { id: 1 },
          manager: [approved(2, "m1"), received(4, "m2")],
          subordinate: [],
        },
      });
      const ids = screen
        .getAllByTestId(/card-m/)
        .map((e) => e.getAttribute("data-testid"));
      expect(ids).toEqual(["card-m2", "card-m1"]);
    });
  });

  describe("mobile", () => {
    it("shows the managers tab by default and links to add a manager", () => {
      const { container } = setup({ isDesktop: false });
      expect(screen.getByTestId("card-m1").textContent).toContain("large");
      expect(
        container
          .querySelector("a.floating-action-button")!
          .getAttribute("href"),
      ).toBe("/people/search?manager=true");
    });

    it("selects the subordinates tab from the view query", () => {
      const { container } = setup({
        isDesktop: false,
        location: {
          pathname: "/people",
          search: "?view=subordinates",
          state: undefined,
        },
      });
      expect(
        container
          .querySelector("a.floating-action-button")!
          .getAttribute("href"),
      ).toBe("/people/search?manager=false");
    });

    it("falls back to managers for an unknown view", () => {
      const { container } = setup({
        isDesktop: false,
        location: {
          pathname: "/people",
          search: "?view=bogus",
          state: undefined,
        },
      });
      expect(
        container
          .querySelector("a.floating-action-button")!
          .getAttribute("href"),
      ).toBe("/people/search?manager=true");
    });

    it("pushes the chosen tab to the url", () => {
      const { props } = setup({ isDesktop: false });
      fireEvent.click(screen.getByRole("tab", { name: "Subordinates" }));
      expect(props.history.push).toHaveBeenCalledWith(
        "/people?view=subordinates",
      );
    });

    it("shows empty messages when there are no people", () => {
      setup({
        isDesktop: false,
        profile: { profile: { id: 1 }, manager: [], subordinate: [] },
      });
      expect(screen.getByText("You do not have any managers.")).toBeTruthy();
      expect(
        screen.getByText("You do not have any subordinates."),
      ).toBeTruthy();
    });

    it("renders invitation cards for pending people in both tabs", () => {
      setup({
        isDesktop: false,
        profile: {
          profile: { id: 1 },
          manager: [received(2, "m1")],
          subordinate: [sent(3, "s1")],
        },
      });
      expect(screen.getByTestId("card-m1").textContent).toContain("invite");
      expect(screen.getByTestId("card-s1").textContent).toContain("invite");
    });
  });

  describe("invitations", () => {
    const pending = {
      profile: {
        profile: { id: 1 },
        manager: [received(2, "m1")],
        subordinate: [sent(3, "s1")],
      },
    };

    it("accepts straight away without a dialog", () => {
      const { props } = setup(pending);
      fireEvent.click(screen.getByText("accept m1"));
      expect(props.onAcceptInvite).toHaveBeenCalledWith(2);
      expect(screen.queryByText("CONFIRM_REJECT_INVITATION")).toBeNull();
    });

    it("asks before rejecting a received invitation, then rejects on yes", () => {
      const { props } = setup(pending);
      fireEvent.click(screen.getByText("reject m1"));
      expect(screen.getByText("CONFIRM_REJECT_INVITATION")).toBeTruthy();
      expect(props.onRejectInvite).not.toHaveBeenCalled();

      fireEvent.click(screen.getByText("Yes"));
      expect(props.onRejectInvite).toHaveBeenCalledWith(2);
      expect(screen.queryByText("CONFIRM_REJECT_INVITATION")).toBeNull();
    });

    it("uses the cancel wording for an invitation the user sent", () => {
      setup(pending);
      fireEvent.click(screen.getByText("reject s1"));
      expect(screen.getByText("CONFIRM_CANCEL_INVITATION")).toBeTruthy();
    });

    it("closes the dialog on no without rejecting", () => {
      const { props } = setup(pending);
      fireEvent.click(screen.getByText("reject m1"));
      fireEvent.click(screen.getByText("No"));
      expect(props.onRejectInvite).not.toHaveBeenCalled();
      expect(screen.queryByText("CONFIRM_REJECT_INVITATION")).toBeNull();
    });

    it("asks before resending, then resends on yes", () => {
      const { props } = setup(pending);
      fireEvent.click(screen.getByText("resend s1"));
      expect(screen.getByText("CONFIRM_RESEND_INVITATION")).toBeTruthy();
      fireEvent.click(screen.getByText("Yes"));
      expect(props.onResendInvite).toHaveBeenCalledWith(3);
      expect(screen.queryByText("CONFIRM_RESEND_INVITATION")).toBeNull();
    });

    it("can find a pending invitation among subordinates", () => {
      setup({
        profile: {
          profile: { id: 1 },
          manager: [],
          subordinate: [received(5, "s2")],
        },
      });
      fireEvent.click(screen.getByText("reject s2"));
      expect(screen.getByText("CONFIRM_REJECT_INVITATION")).toBeTruthy();
    });
  });

  describe("removing a relationship", () => {
    it("asks for confirmation before removing and then calls reject", () => {
      const { props } = setup();
      fireEvent.click(screen.getByText("remove m1"));
      expect(
        screen.getByText("Are you sure you want to remove this user?"),
      ).toBeTruthy();
      expect(props.onRejectInvite).not.toHaveBeenCalled();
    });

    it("closes the removal dialog on no", () => {
      const { props } = setup();
      fireEvent.click(screen.getByText("remove m1"));
      fireEvent.click(screen.getByText("No"));
      expect(props.onRejectInvite).not.toHaveBeenCalled();
      expect(
        screen.queryByText("Are you sure you want to remove this user?"),
      ).toBeNull();
    });

    it("confirms removal with yes", () => {
      const { props } = setup();
      fireEvent.click(screen.getByText("remove s1"));
      fireEvent.click(screen.getByText("Yes"));
      expect(props.onRejectInvite).toHaveBeenCalledWith(3);
    });
  });

  describe("dashboard report", () => {
    it("opens for the chosen person, loads their stats and closes", async () => {
      const { graph } = setup();
      expect(screen.getByTestId("dashboard").dataset.show).toBe("false");

      fireEvent.click(screen.getByText("dashboard s1"));
      expect(screen.getByTestId("dashboard").dataset.show).toBe("true");

      await act(async () => {
        fireEvent.click(screen.getByText("fetch"));
      });
      expect(graph.getUserStats).toHaveBeenCalledWith("s1", "week", 1);

      fireEvent.click(screen.getByText("close dashboard"));
      expect(screen.getByTestId("dashboard").dataset.show).toBe("false");
    });
  });

  describe("redirect notice", () => {
    it("shows the notice, clears the location state, and clears the store error on close", () => {
      const { props, userStore } = setup({
        location: {
          pathname: "/people",
          search: "",
          state: { redirected: true },
        },
      });
      expect(screen.getByText("REDIRECT_NON_EXISTING_USER")).toBeTruthy();
      expect(props.history.replace).toHaveBeenCalledWith({
        pathname: "/people",
        state: { redirected: false },
      });

      fireEvent.click(screen.getByText("Close"));
      expect(screen.queryByText("REDIRECT_NON_EXISTING_USER")).toBeNull();
      expect(userStore.error).toBeNull();
    });

    it("stays quiet when there is no redirect state", () => {
      const { props } = setup();
      expect(screen.queryByText("REDIRECT_NON_EXISTING_USER")).toBeNull();
      expect(props.history.replace).not.toHaveBeenCalled();
    });
  });
});
