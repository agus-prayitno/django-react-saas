import { render, screen } from "@testing-library/react";
import { Provider } from "mobx-react";
import { MemoryRouter } from "react-router-dom";
import { HomeScreen } from "../HomeScreen";

jest.mock("../Sidebar", () => ({ Sidebar: () => <aside>sidebar</aside> }));
jest.mock("_common/components/ErrorPages/NotFound", () => ({
  NotFound: () => <div>not found page</div>,
}));
jest.mock("../../Dashboard/DashboardView", () => ({
  DashboardView: () => <div>dashboard</div>,
  DashboardViewNavbar: () => <div>dashboard navbar</div>,
}));
function mockStub(name: string) {
  return {
    [name]: () => <div>{name}</div>,
    [`${name}Navbar`]: () => <div>{name} navbar</div>,
  };
}
jest.mock("../DashboardFaqScreen", () => mockStub("DashboardFaqScreen"));
jest.mock("../FaqScreen", () => mockStub("FaqScreen"));
jest.mock("../NotFoundScreen", () => mockStub("NotFoundScreen"));
jest.mock("../PeopleListScreen", () => mockStub("PeopleListScreen"));
jest.mock("../ProfileEditScreen", () => mockStub("ProfileEditScreen"));
jest.mock("../ProfilePhotoScreen", () => mockStub("ProfilePhotoScreen"));
jest.mock("../ProfileViewScreen", () => mockStub("ProfileViewScreen"));
jest.mock("../ScheduleSessionScreen", () => mockStub("ScheduleSessionScreen"));
jest.mock("../SearchScreen", () => mockStub("SearchScreen"));
jest.mock("../SessionListScreen", () => mockStub("SessionListScreen"));
jest.mock("../ViewSessionScreen", () => mockStub("ViewSessionScreen"));

function setup(path: string, loaded = true) {
  const userStore: any = {
    userProfile: loaded ? { uuid: "me" } : undefined,
    loadProfile: jest.fn(),
  };
  const service: any = { tokens: {}, user: {} };
  const utils = render(
    <MemoryRouter initialEntries={[path]}>
      <Provider service={service} userStore={userStore} viewStore={{}}>
        <HomeScreen {...({} as any)} />
      </Provider>
    </MemoryRouter>,
  );
  return { ...utils, userStore };
}

describe("HomeScreen", () => {
  it("loads the signed in user's profile when it opens", () => {
    const { userStore } = setup("/home");
    expect(userStore.loadProfile).toHaveBeenCalledTimes(1);
  });

  it("renders nothing until the profile is loaded", () => {
    const { container } = setup("/home", false);
    expect(container.textContent).toBe("");
  });

  it("keeps the sidebar next to the screen once loaded", () => {
    setup("/home");
    expect(screen.getByText("sidebar")).toBeTruthy();
  });

  it.each([
    ["/home", "PeopleListScreen"],
    ["/session/u1", "ScheduleSessionScreen"],
    ["/people/search", "SearchScreen"],
    ["/session/u1/list", "SessionListScreen"],
    ["/profile/edit", "ProfileEditScreen"],
    ["/faq", "FaqScreen"],
    ["/profile/photo", "ProfilePhotoScreen"],
    ["/profile/view/u1", "ProfileViewScreen"],
    ["/session/u1/view/s1", "ViewSessionScreen"],
  ])("shows the screen and its navbar for %s", (path, name) => {
    setup(path);
    expect(screen.getByText(name)).toBeTruthy();
    expect(screen.getByText(`${name} navbar`)).toBeTruthy();
  });

  it("shows the dashboard and its navbar for /dashboard", () => {
    setup("/dashboard");
    expect(screen.getByText("dashboard")).toBeTruthy();
    expect(screen.getByText("dashboard navbar")).toBeTruthy();
  });

  it("shows the not found page for an unknown path", () => {
    setup("/nope");
    expect(screen.getByText("not found page")).toBeTruthy();
    expect(screen.getByText("NotFoundScreen navbar")).toBeTruthy();
  });

  it("shows the dashboard FAQ screen and navbar at /dashboard_faq", () => {
    setup("/dashboard_faq");
    expect(screen.getByText("DashboardFaqScreen")).toBeTruthy();
    expect(screen.getByText("DashboardFaqScreen navbar")).toBeTruthy();
    expect(screen.queryByText("NotFoundScreen")).toBeNull();
  });
});
