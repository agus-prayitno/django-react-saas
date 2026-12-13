import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Provider } from "mobx-react";
import { MemoryRouter } from "react-router-dom";

import { MobileNavigationBar } from "../MobileNavigationBar";
import { NavigationBar } from "../NavigationBar";

import { ViewStore } from "_common/stores/ViewStore";

const MockViewStore = jest.fn<ViewStore, any>();

describe("NavigationBar", () => {
  it("has hamburger menu by default", () => {
    const { container } = render(
      <MobileNavigationBar
        viewStore={new MockViewStore()}
        editProfile={nop}
        logout={nop}
        titleText="__TEST__"
        viewDashboard={nop}
      />,
    );

    expect(container.querySelector(".fa-bars")).toBeTruthy();
  });

  it("has back button if needed", () => {
    render(
      <MobileNavigationBar
        viewStore={new MockViewStore()}
        editProfile={nop}
        goBack={nop}
        logout={nop}
        titleText="__TEST__"
        viewDashboard={nop}
      />,
    );

    expect(screen.getByText(window.gettext("BACK"))).toBeTruthy();
  });
});

type SetupOptions = {
  pathname?: string;
  desktop?: boolean;
  mobileBack?: boolean;
  desktopBack?: boolean;
  dashboardUser?: boolean | undefined;
  profiles?: Map<string, any>;
  isManager?: boolean;
};

function setup(over: SetupOptions = {}) {
  const pathname = over.pathname ?? "/home";
  const userStore: any = {
    userProfile:
      over.dashboardUser === undefined
        ? undefined
        : { profile: { dashboard_user: over.dashboardUser } },
    profiles: over.profiles ?? new Map(),
    isManager: jest.fn(() => over.isManager ?? false),
    loadUserProfile: jest.fn().mockResolvedValue(undefined),
    logout: jest.fn(),
  };
  const service: any = {
    language: { refreshLanguage: jest.fn() },
  };
  const viewStore: any = {
    desktop: over.desktop ?? false,
    onToggleSidebar: jest.fn(),
  };
  const history: any = {
    push: jest.fn(),
    replace: jest.fn(),
    location: { pathname },
  };
  render(
    <MemoryRouter>
      <Provider viewStore={viewStore}>
        <NavigationBar
          {...({
            history,
            location: { pathname },
            service,
            userStore,
            viewStore,
            mobileBack: over.mobileBack ?? true,
            desktopBack: over.desktopBack ?? false,
            title: "Page title",
          } as any)}
        />
      </Provider>
    </MemoryRouter>,
  );
  return { history, userStore, service, viewStore };
}

const back = () => fireEvent.click(screen.getByText("BACK"));

describe("NavigationBar layout", () => {
  it("shows the mobile bar with a hamburger and the title", () => {
    setup();
    expect(screen.getByText("Page title")).toBeTruthy();
    expect(screen.queryByText("Team Sessions Demo")).toBeNull();
  });

  it("shows the desktop bar with the product name", () => {
    setup({ desktop: true });
    expect(screen.getByText("Team Sessions Demo")).toBeTruthy();
  });

  it("shows a back button on mobile only when mobileBack is set", () => {
    setup({ mobileBack: true });
    expect(screen.getByText("BACK")).toBeTruthy();
  });

  it("hides the back button on mobile when mobileBack is off", () => {
    setup({ mobileBack: false });
    expect(screen.queryByText("BACK")).toBeNull();
  });

  it("shows a back button on desktop only when desktopBack is set", () => {
    setup({ desktop: true, desktopBack: true });
    expect(screen.getByText("BACK")).toBeTruthy();
  });

  it("hides the back button on desktop when desktopBack is off", () => {
    setup({ desktop: true, desktopBack: false, mobileBack: true });
    expect(screen.queryByText("BACK")).toBeNull();
  });

  it("opens the sidebar from the hamburger on mobile", () => {
    const { viewStore } = setup({ mobileBack: false });
    fireEvent.click(
      document.body.querySelector(".fa-bars")!.closest("button")!,
    );
    expect(viewStore.onToggleSidebar).toHaveBeenCalled();
  });
});

describe("NavigationBar dashboard button", () => {
  it("is offered to dashboard users", () => {
    const { history } = setup({ dashboardUser: true });
    fireEvent.click(
      document.body.querySelector(".fa-chart-bar")!.closest("button")!,
    );
    expect(history.push).toHaveBeenCalledWith("/dashboard");
  });

  it("is hidden from other users", () => {
    setup({ dashboardUser: false });
    expect(document.body.querySelector(".fa-chart-bar")).toBeNull();
  });

  it("is hidden until the profile is loaded", () => {
    setup({ dashboardUser: undefined });
    expect(document.body.querySelector(".fa-chart-bar")).toBeNull();
  });
});

describe("NavigationBar settings menu", () => {
  const choose = (text: string) => {
    fireEvent.click(document.getElementById("nav-set-btn")!);
    fireEvent.click(screen.getByText(text));
  };

  it("goes to the profile editor", () => {
    const { history } = setup();
    choose("PROFILE_EDIT");
    expect(history.push).toHaveBeenCalledWith("/profile/edit");
  });

  it("goes to reset password", () => {
    const { history } = setup();
    choose("RESET_YOUR_PASSWORD");
    expect(history.push).toHaveBeenCalledWith("/reset");
  });

  it("replaces the page with the FAQ", () => {
    const { history } = setup();
    choose("FAQ");
    expect(history.replace).toHaveBeenCalledWith("/faq");
  });

  it("logs out and refreshes the language", () => {
    const { userStore, service } = setup();
    choose("LOGOUT");
    expect(userStore.logout).toHaveBeenCalled();
    expect(service.language.refreshLanguage).toHaveBeenCalled();
  });

  it("works the same on desktop", () => {
    const { history } = setup({ desktop: true });
    choose("PROFILE_EDIT");
    expect(history.push).toHaveBeenCalledWith("/profile/edit");
  });
});

describe("NavigationBar back button", () => {
  it("goes from a session detail to the session page on desktop", () => {
    const { history } = setup({
      desktop: true,
      desktopBack: true,
      pathname: "/session/u1/view/s9",
    });
    back();
    expect(history.push).toHaveBeenCalledWith("/session/u1");
  });

  it("goes from a session detail to the session list on mobile", () => {
    const { history } = setup({ pathname: "/session/u1/view/s9" });
    back();
    expect(history.push).toHaveBeenCalledWith("/session/u1/list");
  });

  it("sends a manager from a session page to home", async () => {
    const { history, userStore } = setup({
      pathname: "/session/u1",
      profiles: new Map([["u1", {}]]),
      isManager: true,
    });
    back();
    await waitFor(() => expect(history.push).toHaveBeenCalledWith("/home/"));
    expect(userStore.loadUserProfile).not.toHaveBeenCalled();
  });

  it("sends a subordinate to the subordinates tab", async () => {
    const { history } = setup({
      pathname: "/session/u1/list",
      profiles: new Map([["u1", {}]]),
      isManager: false,
    });
    back();
    await waitFor(() =>
      expect(history.push).toHaveBeenCalledWith("/home/?view=subordinates"),
    );
  });

  it("loads the profile first when it is not loaded yet", async () => {
    const { history, userStore } = setup({ pathname: "/session/u1/list" });
    // Loading the profile makes it available, so the decision can be made.
    userStore.loadUserProfile.mockImplementation(async (uuid: string) => {
      userStore.profiles.set(uuid, {});
    });
    back();
    await waitFor(() =>
      expect(history.push).toHaveBeenCalledWith("/home/?view=subordinates"),
    );
    expect(userStore.loadUserProfile).toHaveBeenCalledWith("u1");
  });

  it("goes home when the profile still cannot be found", async () => {
    const { history, userStore } = setup({ pathname: "/session/bad" });
    back();
    await waitFor(() => expect(history.push).toHaveBeenCalledWith("/home/"));
    expect(userStore.loadUserProfile).toHaveBeenCalledWith("bad");
  });

  it("goes home from any other page", async () => {
    const { history } = setup({ pathname: "/profile/edit" });
    back();
    await waitFor(() => expect(history.push).toHaveBeenCalledWith("/home/"));
  });
});

function nop() {
  return;
}
