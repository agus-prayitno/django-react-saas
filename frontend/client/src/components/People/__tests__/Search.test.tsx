import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import {
  IUserService,
  newProfileData,
  RelationshipData,
  RelationshipStatus,
  SearchResult,
  UserProfile,
} from "_common/services/UserService";
import { Search } from "../Search";
import { UserStore } from "_common/stores/UserStore";
import { ViewStore } from "_common/stores/ViewStore";

jest.mock("../../Profile/Photo", () => ({
  Photo: (p: any) => (
    <button onClick={p.onClick}>photo {p.profile.first_name}</button>
  ),
}));
jest.mock("../../Profile/UserProfileDetail", () => ({
  UserProfileDetail: (p: any) => <div>detail {p.uuid}</div>,
}));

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

const person = (id: number, first: string, over: Partial<UserProfile> = {}) => {
  const profile = newProfileData();
  profile.id = id;
  profile.uuid = `uuid-${id}`;
  profile.first_name = first;
  return Object.assign(profile, over);
};

function setup(
  over: {
    results?: UserProfile[];
    resultCount?: number;
    departments?: string[];
    relations?: Partial<RelationshipData>;
    addingManager?: boolean;
    desktop?: boolean;
  } = {},
) {
  const results = over.results ?? [person(21, "Alice")];
  const user: any = {
    search: jest.fn(async () => ({
      departments: over.departments ?? ["Sales", "Dev"],
      result_count: over.resultCount ?? results.length,
      results: results.map((r) => ({ ...r })),
    })),
  };
  const userStore: any = {
    sendInvite: jest.fn().mockResolvedValue(undefined),
    rejectInvite: jest.fn(),
  };
  const relations: RelationshipData = {
    manager: [],
    subordinate: [],
    profile: person(1, "Me"),
    ...over.relations,
  };
  const utils = render(
    <Search
      user={user}
      userStore={userStore}
      viewStore={{ desktop: over.desktop ?? false } as any}
      relations={relations}
      addingManager={over.addingManager ?? false}
    />,
  );
  return { user, userStore, ...utils };
}

const box = () => screen.getByRole("textbox", { name: "Search" });

async function searchAndWait(user: any, text = "al") {
  fireEvent.change(box(), { target: { value: text } });
  await waitFor(() => expect(user.search).toHaveBeenCalled());
  await screen.findByText("Alice");
}

describe("Search titles", () => {
  it("shows the subordinate title on desktop", () => {
    setup({ desktop: true });
    expect(screen.getByText("SEARCH_SUBORDINATE_TITLE")).toBeTruthy();
  });

  it("shows the manager title on desktop when adding a manager", () => {
    setup({ desktop: true, addingManager: true });
    expect(screen.getByText("SEARCH_MANAGER_TITLE")).toBeTruthy();
  });

  it("shows no title on mobile", () => {
    setup({ desktop: false });
    expect(screen.queryByText("SEARCH_SUBORDINATE_TITLE")).toBeNull();
  });
});

describe("Search results", () => {
  it("reports how many people were found", async () => {
    const { user } = setup();
    await searchAndWait(user);
    expect(screen.getByText("%(count)s people found")).toBeTruthy();
  });

  it("says so when nothing matches", async () => {
    const { user } = setup({ results: [], resultCount: 0 });
    fireEvent.change(box(), { target: { value: "zzz" } });
    await waitFor(() => expect(user.search).toHaveBeenCalled());
    expect(await screen.findByText("SEARCH_RESULT_IS_EMPTY")).toBeTruthy();
  });

  it("clears the box and the results with the clear button", async () => {
    const { user, container } = setup();
    await searchAndWait(user);
    fireEvent.click(container.querySelector(".fa-times")!.closest("button")!);
    expect((box() as HTMLInputElement).value).toBe("");
    expect(screen.queryByText("Alice")).toBeNull();
  });

  it("drops the results without searching when the text is emptied", async () => {
    const { user } = setup();
    await searchAndWait(user);
    user.search.mockClear();
    fireEvent.change(box(), { target: { value: "" } });
    await waitFor(() => expect(screen.queryByText("Alice")).toBeNull());
    expect(user.search).not.toHaveBeenCalled();
  });

  it("does not search after the component is unmounted", async () => {
    const { user, unmount } = setup();
    fireEvent.change(box(), { target: { value: "al" } });
    unmount();
    await new Promise((r) => setTimeout(r, 700));
    expect(user.search).not.toHaveBeenCalled();
  });

  it("opens a person's profile from their photo", async () => {
    const { user } = setup();
    await searchAndWait(user);
    fireEvent.click(screen.getByText("photo Alice"));
    expect(screen.getByText("detail uuid-21")).toBeTruthy();
    fireEvent.keyDown(screen.getByText("detail uuid-21"), {
      key: "Escape",
      keyCode: 27,
    });
    await waitFor(() =>
      expect(screen.queryByText("detail uuid-21")).toBeNull(),
    );
  });
});

describe("Search paging and filtering", () => {
  it("loads the next page when the user scrolls near the end", async () => {
    const page1 = [person(21, "Alice"), person(22, "Bob")];
    const { user } = setup({ results: page1, resultCount: 3 });
    await searchAndWait(user);
    user.search.mockResolvedValueOnce({
      departments: ["Sales", "Dev"],
      result_count: 3,
      results: [person(23, "Carol")],
    });
    act(() => {
      window.dispatchEvent(new Event("scroll"));
    });
    expect(await screen.findByText("Carol")).toBeTruthy();
    expect(user.search).toHaveBeenLastCalledWith("al", undefined, 2);
    expect(screen.getByText("Alice")).toBeTruthy();
  });

  it("searches again within the chosen department", async () => {
    const { user, container } = setup();
    await searchAndWait(user);
    fireEvent.click(container.querySelector(".filterButton")!);
    await screen.findByText("Filter");
    fireEvent.click(document.querySelector('input[value="Dev"]')!);
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    await waitFor(() =>
      expect(user.search).toHaveBeenLastCalledWith("al", "Dev", 1),
    );
    await waitFor(() => expect(screen.queryByText("Filter")).toBeNull());
  });
});

describe("Search invitations", () => {
  async function askToInvite(over: Parameters<typeof setup>[0] = {}) {
    const ctx = setup(over);
    await searchAndWait(ctx.user);
    fireEvent.click(screen.getByRole("button", { name: "Invite" }));
    await screen.findByText("SEARCH_CONFIRM_INVITATION");
    return ctx;
  }

  it("sends a subordinate invitation after confirming", async () => {
    const { userStore } = await askToInvite();
    fireEvent.click(screen.getByRole("button", { name: "Yes" }));
    await waitFor(() =>
      expect(userStore.sendInvite).toHaveBeenCalledWith({ subordinate: 21 }),
    );
    // The invitation is now pending from me, so it can be cancelled.
    expect(
      await screen.findByRole("button", { name: "REQUEST_CANCEL" }),
    ).toHaveProperty("disabled", false);
  });

  it("sends a manager invitation when adding a manager", async () => {
    const { userStore } = await askToInvite({ addingManager: true });
    fireEvent.click(screen.getByRole("button", { name: "Yes" }));
    await waitFor(() =>
      expect(userStore.sendInvite).toHaveBeenCalledWith({ manager: 21 }),
    );
  });

  it("sends nothing when the user answers No", async () => {
    const { userStore } = await askToInvite();
    fireEvent.click(screen.getByRole("button", { name: "No" }));
    await waitFor(() =>
      expect(screen.queryByText("SEARCH_CONFIRM_INVITATION")).toBeNull(),
    );
    expect(userStore.sendInvite).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Invite" })).toBeTruthy();
  });
});

describe("Search existing relations", () => {
  it("disables people who are already approved", async () => {
    const approved = person(21, "Alice", {
      status: RelationshipStatus.APPROVED,
    });
    const { user } = setup({ relations: { subordinate: [approved] } });
    await searchAndWait(user);
    expect(screen.getByRole("button", { name: "REQUEST_SENT" })).toHaveProperty(
      "disabled",
      true,
    );
  });

  it("disables people who already invited me", async () => {
    const theirs = person(21, "Alice", {
      status: RelationshipStatus.SENT,
      requester_id: 21,
    });
    const { user } = setup({ relations: { manager: [theirs] } });
    await searchAndWait(user);
    expect(screen.getByRole("button", { name: "REQUEST_SENT" })).toHaveProperty(
      "disabled",
      true,
    );
  });

  it("lets me cancel an invitation I sent", async () => {
    const mine = person(21, "Alice", {
      status: RelationshipStatus.SENT,
      requester_id: 1,
    });
    const { user, userStore } = setup({ relations: { subordinate: [mine] } });
    await searchAndWait(user);
    fireEvent.click(screen.getByRole("button", { name: "REQUEST_CANCEL" }));
    await screen.findByText("SEARCH_CONFIRM_CANCEL");
    fireEvent.click(screen.getByRole("button", { name: "Yes" }));
    expect(userStore.rejectInvite).toHaveBeenCalledWith(21);
    await waitFor(() =>
      expect(screen.queryByText("SEARCH_CONFIRM_CANCEL")).toBeNull(),
    );
  });

  it("keeps the invitation when I decline to cancel it", async () => {
    const mine = person(21, "Alice", {
      status: RelationshipStatus.SENT,
      requester_id: 1,
    });
    const { user, userStore } = setup({ relations: { subordinate: [mine] } });
    await searchAndWait(user);
    fireEvent.click(screen.getByRole("button", { name: "REQUEST_CANCEL" }));
    await screen.findByText("SEARCH_CONFIRM_CANCEL");
    fireEvent.click(screen.getByRole("button", { name: "No" }));
    await waitFor(() =>
      expect(screen.queryByText("SEARCH_CONFIRM_CANCEL")).toBeNull(),
    );
    expect(userStore.rejectInvite).not.toHaveBeenCalled();
  });
});
