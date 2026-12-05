import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  IUserService,
  newProfileData,
  SearchResult,
} from "_common/services/UserService";
import { Search } from "../Search";
import { UserStore } from "_common/stores/UserStore";
import { ViewStore } from "_common/stores/ViewStore";

const MockUserService = jest.fn<IUserService, any[]>(() => ({
  create: jest.fn(),
  createWithForm: jest.fn(),
  edit: jest.fn(),
  get: jest.fn(),
  getProfile: jest.fn(),
  getUsers: jest.fn(),
  isHRUser: jest.fn(),
  search: jest.fn<Promise<SearchResult>, any[]>(async () => {
    const profile = newProfileData();
    profile.first_name = "Firstname";
    profile.id = 21;
    return {
      departments: ["hello", "test"],
      result_count: 1,
      results: [profile],
    };
  }),
  uploadPhoto: jest.fn(),
}));

const MockUserStore = jest.fn<UserStore, any>();
const MockViewStore = jest.fn<ViewStore, any>();

function renderSearch(user = new MockUserService()) {
  return {
    user,
    ...render(
      <Search
        user={user}
        userStore={new MockUserStore()}
        viewStore={new MockViewStore()}
        addingManager={false}
      />,
    ),
  };
}

describe("Search", () => {
  it("renders without crashing", () => {
    renderSearch();
    expect(screen.getByRole("textbox", { name: "Search" })).toBeTruthy();
  });

  it("searches as the user types and displays matching people", async () => {
    const { user } = renderSearch();

    fireEvent.change(screen.getByRole("textbox", { name: "Search" }), {
      target: { value: "Firstname" },
    });

    await waitFor(() => expect(user.search).toHaveBeenCalled());
    expect(await screen.findByText("Firstname")).toBeTruthy();
  });

  it("keeps filtering unavailable when the search is empty", () => {
    const { container } = renderSearch();
    expect(
      container.querySelector<HTMLButtonElement>(".filterButton")!.disabled,
    ).toBe(true);
  });

  it("opens filtering when search results include multiple departments", async () => {
    const { container } = renderSearch();

    fireEvent.change(screen.getByRole("textbox", { name: "Search" }), {
      target: { value: "Firstname" },
    });
    await waitFor(() =>
      expect(
        container.querySelector<HTMLButtonElement>(".filterButton")!.disabled,
      ).toBe(false),
    );

    fireEvent.click(
      container.querySelector<HTMLButtonElement>(".filterButton")!,
    );
    expect(await screen.findByText("Filter")).toBeTruthy();
  });
});

describe("Search invitation confirmation", () => {
  it("asks for confirmation when the user clicks Invite", async () => {
    const { user } = renderSearch();
    fireEvent.change(screen.getByRole("textbox", { name: "Search" }), {
      target: { value: "Firstname" },
    });

    await waitFor(() => expect(user.search).toHaveBeenCalled());
    fireEvent.click(await screen.findByRole("button", { name: "Invite" }));

    expect(
      await screen.findByText(window.gettext("SEARCH_CONFIRM_INVITATION")),
    ).toBeTruthy();
  });
});
