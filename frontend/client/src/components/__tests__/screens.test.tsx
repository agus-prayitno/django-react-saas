import { fireEvent, render, screen } from "@testing-library/react";
import { Provider } from "mobx-react";
import { MemoryRouter } from "react-router-dom";
import { GenericFaq, DashboardFaq } from "../Faq/Faq";
import {
  ProfilePhotoScreen,
  ProfilePhotoScreenNavbar,
} from "../Screen/ProfilePhotoScreen";
import {
  ProfileEditScreen,
  ProfileEditScreenNavbar,
} from "../Screen/ProfileEditScreen";
import { SearchScreen, SearchScreenNavbar } from "../Screen/SearchScreen";
import {
  ProfileViewScreen,
  ProfileViewScreenNavbar,
} from "../Screen/ProfileViewScreen";
import {
  PeopleListScreen,
  PeopleListScreenNavbar,
} from "../Screen/PeopleListScreen";
import { NotFoundScreen, NotFoundScreenNavbar } from "../Screen/NotFoundScreen";
import { FaqScreen, FaqScreenNavbar } from "../Screen/FaqScreen";
import {
  DashboardFaqScreen,
  DashboardFaqScreenNavbar,
} from "../Screen/DashboardFaqScreen";
import { Sidebar } from "../Screen/Sidebar";

jest.mock("../Screen/NavigationBar", () => ({
  NavigationBar: (p: any) => (
    <div data-testid="nav">
      {p.title}|{String(p.mobileBack)}|{String(p.desktopBack)}
    </div>
  ),
}));
jest.mock("../Profile/UserProfilePhoto", () => (p: any) => (
  <button onClick={p.onSubmitted}>submit photo</button>
));
jest.mock("../Profile/UserProfileEdit", () => (p: any) => (
  <button onClick={p.onSubmitted}>submit edit {p.profile.first_name}</button>
));
jest.mock("../People/Search", () => ({
  Search: (p: any) => (
    <div>
      search manager={String(p.addingManager)} rel={p.relations?.tag}
    </div>
  ),
}));
jest.mock("../Profile/UserProfileDetail", () => ({
  UserProfileDetail: (p: any) => <div>detail {p.uuid}</div>,
}));
jest.mock("../People/PeopleList", () => (p: any) => (
  <div>
    <span>list desktop={String(p.isDesktop)}</span>
    <button onClick={p.onAcceptInvite}>accept</button>
    <button onClick={p.onRejectInvite}>reject</button>
    <button onClick={p.onResendInvite}>resend</button>
    <button onClick={p.loadProfile}>load</button>
  </div>
));
jest.mock("../Profile/ProfileSidebar", () => ({
  ProfileSidebar: (p: any) => (
    <div>
      sidebar {typeof p.profile === "string" ? p.profile : p.profile.first_name}
    </div>
  ),
}));

const noop: any = {};

describe("screen navbars", () => {
  it.each([
    [ProfilePhotoScreenNavbar, "UPLOAD_PROFILE_PHOTO|true|true"],
    [ProfileEditScreenNavbar, "EDIT_PROFILE|true|false"],
    [SearchScreenNavbar, "SEARCH|true|false"],
    [ProfileViewScreenNavbar, "VIEW_PROFILE|true|false"],
    [PeopleListScreenNavbar, "HOME|false|false"],
    [NotFoundScreenNavbar, "NOT_FOUND|true|false"],
    [FaqScreenNavbar, "FAQ|true|false"],
    [DashboardFaqScreenNavbar, "Dashboard FAQ|true|false"],
  ])("%p shows the right title and back buttons", (Navbar: any, text) => {
    render(<Navbar />);
    expect(screen.getByTestId("nav").textContent).toBe(text);
  });
});

describe("screens", () => {
  it("photo screen goes back and reloads the profile after upload", () => {
    const userStore = { loadProfile: jest.fn() };
    const history = { goBack: jest.fn() };
    render(
      <Provider userStore={userStore}>
        <ProfilePhotoScreen {...({ history } as any)} />
      </Provider>,
    );
    fireEvent.click(screen.getByText("submit photo"));
    expect(history.goBack).toHaveBeenCalled();
    expect(userStore.loadProfile).toHaveBeenCalled();
  });

  it("edit screen refreshes the language, reloads the profile and goes home", async () => {
    const userStore = {
      profile: { profile: { first_name: "Ann" } },
      loadProfile: jest.fn(),
    };
    const language = {
      refreshLanguage: jest.fn().mockResolvedValue(undefined),
    };
    const history = { push: jest.fn() };
    render(
      <Provider userStore={userStore} language={language}>
        <ProfileEditScreen {...({ history } as any)} />
      </Provider>,
    );
    fireEvent.click(screen.getByText("submit edit Ann"));
    await screen.findByText("submit edit Ann");
    await new Promise((r) => setTimeout(r, 0));
    expect(language.refreshLanguage).toHaveBeenCalled();
    expect(userStore.loadProfile).toHaveBeenCalled();
    expect(history.push).toHaveBeenCalledWith("/home");
  });

  it.each([
    ["?manager=true", "true"],
    ["", "false"],
  ])("search screen reads the manager flag from %p", (search, expected) => {
    render(
      <Provider userStore={{ profile: { tag: "rel" } }}>
        <SearchScreen {...({ location: { search } } as any)} />
      </Provider>,
    );
    expect(screen.getByText(`search manager=${expected} rel=rel`)).toBeTruthy();
  });

  it("profile view screen passes the uuid on", () => {
    render(
      <ProfileViewScreen {...({ match: { params: { uuid: "u9" } } } as any)} />,
    );
    expect(screen.getByText("detail u9")).toBeTruthy();
  });

  it("people list screen wires the store actions through", () => {
    const userStore = {
      userProfile: {},
      rejectInvite: jest.fn(),
      resendInvite: jest.fn(),
      acceptInvite: jest.fn(),
      loadProfile: jest.fn(),
    };
    render(
      <Provider userStore={userStore} viewStore={{ desktop: true }}>
        <PeopleListScreen {...noop} />
      </Provider>,
    );
    expect(screen.getByText("list desktop=true")).toBeTruthy();
    for (const name of ["accept", "reject", "resend", "load"]) {
      fireEvent.click(screen.getByText(name));
    }
    expect(userStore.acceptInvite).toHaveBeenCalled();
    expect(userStore.rejectInvite).toHaveBeenCalled();
    expect(userStore.resendInvite).toHaveBeenCalled();
    expect(userStore.loadProfile).toHaveBeenCalled();
  });

  it("shows the not found page and both faq pages", () => {
    const view = render(<NotFoundScreen {...noop} />);
    expect(screen.getByText("404")).toBeTruthy();
    view.unmount();
    const faq = render(<FaqScreen {...noop} />);
    expect(screen.getByText("FAQ")).toBeTruthy();
    faq.unmount();
    render(<DashboardFaqScreen {...noop} />);
    expect(screen.getByText("Dashboard FAQ")).toBeTruthy();
  });

  it("faq classes render their title and section", () => {
    const view = render(<GenericFaq />);
    expect(screen.getByText("FAQ_GENERAL_SECTION")).toBeTruthy();
    view.unmount();
    render(<DashboardFaq />);
    expect(screen.getByText("Dashboard FAQ")).toBeTruthy();
  });
});

describe("Sidebar", () => {
  const mount = (path: string, desktop: boolean, showSidebar = true) => {
    const viewStore = { desktop, showSidebar, onToggleSidebar: jest.fn() };
    const userStore = { userProfile: { profile: { first_name: "Me" } } };
    render(
      <Provider userStore={userStore} viewStore={viewStore}>
        <MemoryRouter initialEntries={[path]}>
          <Sidebar />
        </MemoryRouter>
      </Provider>,
    );
    return viewStore;
  };

  it("shows the own profile on desktop", () => {
    mount("/home", true);
    expect(screen.getByText("sidebar Me")).toBeTruthy();
  });

  it("shows the viewed user's profile on a session page", () => {
    mount("/session/u7", true);
    expect(screen.getByText("sidebar u7")).toBeTruthy();
  });

  it("uses a modal on mobile", () => {
    mount("/home", false);
    expect(screen.getByText("sidebar Me")).toBeTruthy();
    mount("/home", false, false);
  });

  it.each(["/profile/edit", "/profile/photo"])(
    "shows nothing on %s",
    (path) => {
      mount(path, true);
      expect(screen.queryByText(/sidebar/)).toBeNull();
    },
  );
});
