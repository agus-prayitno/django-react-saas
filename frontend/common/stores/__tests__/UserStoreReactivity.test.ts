import { autorun, reaction, runInAction } from "mobx";
import { UserStore } from "../UserStore";

// UserStore.profile had no initializer, so mobx never made it observable and
// nothing watching the profile heard about a login or a logout.
function build(profile: any) {
  localStorage.clear();
  const tokens: any = { isLoggedIn: false, logout: jest.fn() };
  const users: any = { getProfile: jest.fn().mockResolvedValue(profile) };
  const none: any = {};
  const store = new UserStore(tokens, users, none, none, none, none);
  return { store, users };
}

const profile = (company = "co1") => ({
  profile: { company },
  manager: [{ uuid: "m1" }],
  subordinate: [],
});

describe("UserStore reactivity", () => {
  it("tells watchers when the profile loads and when it is cleared", async () => {
    const { store, users } = build(profile());
    const seen: any[] = [];
    const stop = autorun(() => seen.push(store.userProfile));
    expect(seen).toEqual([undefined]);

    await store.loadProfile();
    expect(seen).toHaveLength(2);
    expect(seen[1].profile.company).toBe("co1");

    users.getProfile.mockResolvedValue(null);
    await store.loadProfile();
    expect(seen[2]).toBeUndefined();
    stop();
  });

  it("tells watchers about a logout", async () => {
    const { store } = build(profile());
    await store.loadProfile();
    const changes = jest.fn();
    const stop = reaction(() => store.userProfile, changes);
    store.logout();
    expect(changes).toHaveBeenCalledTimes(1);
    expect(store.userProfile).toBeUndefined();
    stop();
  });

  it("keeps isManager in step with a changed profile", async () => {
    const { store, users } = build(profile());
    await store.loadProfile();
    const answers: boolean[] = [];
    const stop = autorun(() => answers.push(store.isManager("m1")));
    users.getProfile.mockResolvedValue({
      ...profile(),
      manager: [{ uuid: "other" }],
    });
    await store.loadProfile();
    expect(answers).toEqual([true, false]);
    stop();
  });

  it("tells watchers about an error and the remembered company", async () => {
    const { store } = build(profile("co9"));
    await store.loadProfile();
    const errors: string[] = [];
    const companies: string[] = [];
    const stop = autorun(() => {
      errors.push(store.error);
      companies.push(store.companyId);
    });
    store.logout();
    expect(companies[companies.length - 1]).toBe("co9");
    runInAction(() => {
      store.error = "boom";
    });
    expect(errors[errors.length - 1]).toBe("boom");
    stop();
  });
});
