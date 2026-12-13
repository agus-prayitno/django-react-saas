import { CommentStore, compareTagsWithTema } from "../CommentStore";
import { SuggestionStore } from "../SuggestionStore";
import { UserStore, LoginMethod } from "../UserStore";
import { ViewStore } from "../ViewStore";

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("CommentStore", () => {
  const comment = (uuid: string, tags: string[], children: any[] = []) =>
    ({ uuid, tags, children, comment: uuid }) as any;

  const build = () => {
    const service: any = {
      list: jest.fn().mockResolvedValue([]),
      create: jest.fn().mockResolvedValue({}),
      edit: jest.fn().mockResolvedValue({}),
      delete: jest.fn().mockResolvedValue(undefined),
    };
    return { service, store: new CommentStore(service) };
  };

  it("loads comments for a session", async () => {
    const { store, service } = build();
    service.list.mockResolvedValue([comment("a", [])]);
    await store.loadComments("s1");
    expect(store.comments).toHaveLength(1);
  });

  it("sends, replies, edits and deletes, then reloads", async () => {
    const { store, service } = build();
    await store.sendComment("s1", "hi", ["TEMA"]);
    expect(service.create).toHaveBeenCalledWith({
      comment: "hi",
      session: "s1",
      tags: '["TEMA"]',
    });
    await store.sendReply("s1", "p1", "re");
    expect(service.create).toHaveBeenLastCalledWith({
      parent: "p1",
      session: "s1",
      comment: "re",
    });
    await store.editComment("s1", "c1", "edit", "[]");
    expect(service.edit).toHaveBeenCalledWith("c1", {
      comment: "edit",
      tags: "[]",
    });
    await store.deleteComment("s1", "c1");
    expect(service.delete).toHaveBeenCalledWith("c1");
    await flush();
    expect(service.list).toHaveBeenCalledTimes(4);
  });

  it("finds the tema comment and flattens replies one level", async () => {
    const { store, service } = build();
    service.list.mockResolvedValue([
      comment("plain", ["x"], [comment("r1", [], [comment("r2", [])])]),
      comment("tema", ["tema"]),
    ]);
    await store.loadComments("s1");
    expect(store.isTemaSet).toBe(true);
    expect(store.temaComment!.uuid).toBe("tema");
    const flat = store.flattenedComments;
    expect(flat[0].uuid).toBe("tema");
    const plain = flat.find((c) => c.uuid === "plain")!;
    expect(plain.children!.map((c) => c.uuid)).toEqual(["r1", "r2"]);
  });

  it("reports no tema comment when none is tagged", () => {
    const { store } = build();
    expect(store.isTemaSet).toBe(false);
    expect(store.temaComment).toBeUndefined();
    expect(compareTagsWithTema("Tema")).toBe(true);
    expect(compareTagsWithTema("other")).toBe(false);
  });
});

describe("SuggestionStore", () => {
  it("loads suggestions for a language", async () => {
    const service: any = {
      list: jest.fn().mockResolvedValue([{ suggestion: "s", uuid: "1" }]),
    };
    const store = new SuggestionStore(service);
    await store.loadSuggestions("en");
    expect(service.list).toHaveBeenCalledWith("en");
    expect(store.suggestions).toHaveLength(1);
  });
});

describe("ViewStore", () => {
  afterEach(() => {
    (window as any).matchMedia = () => ({ matches: false });
  });

  it("tracks the desktop breakpoint and the sidebar", () => {
    (window as any).matchMedia = () => ({ matches: true });
    const store = new ViewStore();
    expect(store.desktop).toBe(true);
    (window as any).matchMedia = () => ({ matches: false });
    window.dispatchEvent(new Event("resize"));
    expect(store.desktop).toBe(false);
    store.onToggleSidebar();
    expect(store.showSidebar).toBe(true);
    store.onToggleSidebar();
    expect(store.showSidebar).toBe(false);
  });

  it("stops listening after dispose", () => {
    const store = new ViewStore();
    store.dispose();
    (window as any).matchMedia = () => ({ matches: true });
    window.dispatchEvent(new Event("resize"));
    expect(store.desktop).toBe(false);
  });
});

describe("UserStore", () => {
  const adminProfile = (flags: object) => ({
    profile: { company: "co1", ...flags },
    manager: [{ uuid: "m1" }],
    subordinate: [],
  });

  const build = () => {
    localStorage.clear();
    const tokens: any = {
      isLoggedIn: false,
      login: jest.fn().mockResolvedValue(undefined),
      loginWithCompanyId: jest.fn().mockResolvedValue(undefined),
      logout: jest.fn(),
    };
    const users: any = {
      getProfile: jest.fn().mockResolvedValue(adminProfile({ hr_user: true })),
      get: jest.fn().mockResolvedValue({ uuid: "u1" }),
    };
    const relationships: any = {
      changeStatus: jest.fn().mockResolvedValue({}),
      resendInvite: jest.fn().mockResolvedValue({}),
      create: jest.fn().mockResolvedValue({}),
    };
    const ratings: any = {
      list: jest.fn().mockResolvedValue({ sessions: [] }),
      delete: jest.fn().mockResolvedValue(undefined),
      edit: jest.fn().mockResolvedValue({}),
      create: jest.fn().mockResolvedValue({}),
    };
    const language: any = { refreshLanguage: jest.fn() };
    const memos: any = {
      post: jest.fn().mockResolvedValue({ session: "s1", memo: "m" }),
      get: jest.fn().mockResolvedValue({ session: "s1", memo: "saved" }),
    };
    const store = new UserStore(
      tokens,
      users,
      relationships,
      ratings,
      language,
      memos,
    );
    return { store, tokens, users, relationships, ratings, language, memos };
  };

  it("logs in by email and loads the profile and language", async () => {
    const { store, tokens, language } = build();
    await store.login("a@example.test", "pw");
    expect(tokens.login).toHaveBeenCalledWith("a@example.test", "pw", false);
    expect(store.userProfile).toBeDefined();
    expect(store.error).toBe("");
    expect(language.refreshLanguage).toHaveBeenCalled();
    expect(store.isLoggedIn).toBe(false);
  });

  it("lets hr and demo admins into the admin app", async () => {
    const { store, users, tokens } = build();
    await store.login("a", "b", true);
    expect(store.error).toBe("");
    users.getProfile.mockResolvedValue(adminProfile({ demo_admin: true }));
    await store.loginWithCompanyId("c", "e", "p", true);
    expect(store.error).toBe("");
    expect(tokens.logout).not.toHaveBeenCalled();
  });

  it("rejects a regular user from the admin app and logs them out", async () => {
    const { store, users, tokens } = build();
    users.getProfile.mockResolvedValue(adminProfile({}));
    await store.login("a", "b", true);
    expect(store.error).toContain("administrator account");
    expect(tokens.logout).toHaveBeenCalled();
    expect(store.userProfile).toBeUndefined();
    expect(store.companyId).toBe("co1");
    await store.loginWithCompanyId("c", "e", "p", true);
    expect(store.error).toContain("administrator account");
  });

  it("shows the token service error when login fails", async () => {
    const { store, tokens } = build();
    tokens.login.mockRejectedValue(new Error("Wrong e-mail or password"));
    await store.login("a", "b");
    expect(store.error).toBe("Wrong e-mail or password");
    tokens.loginWithCompanyId.mockRejectedValue(
      new Error("Wrong employee id or password"),
    );
    await store.loginWithCompanyId("c", "e", "p");
    expect(store.error).toBe("Wrong employee id or password");
  });

  it("logs in with a company id", async () => {
    const { store, tokens } = build();
    await store.loginWithCompanyId("c1", "e1", "pw");
    expect(tokens.loginWithCompanyId).toHaveBeenCalledWith(
      "c1",
      "e1",
      "pw",
      false,
    );
    expect(store.userProfile).toBeDefined();
  });

  it("clears the profile when the profile request returns nothing", async () => {
    const { store, users } = build();
    await store.loadProfile();
    expect(store.userProfile).toBeDefined();
    users.getProfile.mockResolvedValue(null);
    await store.loadProfile();
    expect(store.userProfile).toBeUndefined();
    store.logout();
    expect(store.companyId).toBe("");
  });

  it("knows who is a manager", async () => {
    const { store } = build();
    await store.loadProfile();
    expect(store.isManager("m1")).toBe(true);
    expect(store.isManager("other")).toBe(false);
  });

  it("handles invitations", async () => {
    const { store, relationships, users } = build();
    await store.acceptInvite(1);
    expect(relationships.changeStatus).toHaveBeenCalledWith(1, true);
    await store.rejectInvite(2);
    expect(relationships.changeStatus).toHaveBeenCalledWith(2, false);
    await store.resendInvite(3);
    expect(relationships.resendInvite).toHaveBeenCalledWith(3);
    await store.sendInvite({ manager: 1 });
    expect(relationships.create).toHaveBeenCalledWith({ manager: 1 });
    relationships.create.mockRejectedValue(
      new Error("Could not create request"),
    );
    await store.sendInvite({ manager: 2 });
    expect(store.error).toBe("Could not create request");
    expect(users.getProfile).toHaveBeenCalled();
  });

  it("loads ratings as a manager or a subordinate and reports errors", async () => {
    const { store, ratings } = build();
    await store.loadProfile();
    await store.loadRatingListForUuid("m1");
    expect(ratings.list).toHaveBeenLastCalledWith({ manager_id__uuid: "m1" });
    await store.loadRatingListForUuid("s9");
    expect(ratings.list).toHaveBeenLastCalledWith({
      subordinate_id__uuid: "s9",
    });
    expect(store.ratings.get("s9")).toEqual({ sessions: [] });
    ratings.list.mockRejectedValue(
      new Error("Could not retrieve team sessions"),
    );
    await store.loadRatingListForUuid("s9");
    expect(store.error).toBe("Could not retrieve team sessions");
  });

  it("removes a rating and reloads the list", async () => {
    const { store, ratings } = build();
    await store.loadProfile();
    await store.removeRating("m1", "sess1");
    expect(ratings.delete).toHaveBeenCalledWith("sess1");
  });

  it("creates or edits ratings for the right side of the session", async () => {
    const { store, ratings } = build();
    await store.loadProfile();
    const sub: any = { id: 5, uuid: "m1" };
    await store.createOrEditRating(sub, true, {
      date: "d",
      length: 1,
      subordinate_rating: 4,
    });
    expect(ratings.create).toHaveBeenCalledWith({
      date: "d",
      length: 1,
      subordinate_id: 5,
      subordinate_rating: undefined,
    });
    const edited: any = { id: 9, date: "d", length: 1 };
    await store.createOrEditRating(sub, false, edited);
    expect(edited.manager_id).toBe(5);
    expect(ratings.edit).toHaveBeenCalledWith(edited);
  });

  it("saves and reads the private memo", async () => {
    const { store, memos } = build();
    store.userMemo = { session: null as any, memo: "" };
    await store.createOrUpdateMemo({ session: "s1", memo: "m" });
    expect(store.userMemo.session).toBe("s1");
    expect(store.sessionMemoLastSaved!.sessionId).toBe("s1");
    await store.getMemo("s1");
    expect(memos.get).toHaveBeenCalledWith("s1");
    expect(store.userMemo.memo).toBe("saved");
    expect(store.sessionMemoLastSaved).toBeNull();
    store.userMemo = { session: "keep", memo: "" };
    await store.createOrUpdateMemo({ session: "s2", memo: "m" });
    expect(store.userMemo.session).toBe("keep");
  });

  it("loads another user's profile and reports errors", async () => {
    const { store, users } = build();
    await store.loadUserProfile("u1");
    expect(store.profiles.get("u1")).toEqual({ uuid: "u1" });
    users.get.mockRejectedValue(new Error("Could not retrieve user"));
    await store.loadUserProfile("u2");
    expect(store.error).toBe("Could not retrieve user");
    expect(LoginMethod.EMAIL).toBe(1);
  });
});
