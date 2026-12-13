import { isObservableProp } from "mobx";
import { DashboardView } from "../DashboardView";
import { CreateSession } from "../../Session/CreateSession";
import { ProfileSidebar } from "../../Profile/ProfileSidebar";
import UserProfileEdit from "../../Profile/UserProfileEdit";

// mobx only annotates a field that already exists when makeObservable runs.
// A decorated field with no initializer does not exist yet, so it silently
// stays a plain property and observers never re render when it changes.
// These tests guard the fields that components change and then render.
const inner = (c: any) => c.wrappedComponent ?? c;

describe("client components make their render state observable", () => {
  it.each([
    "searchText",
    "currentFilter",
    "currentUserId",
    "searchResult",
    "showFilter",
    "showUser",
  ])("DashboardView.%s", (field) => {
    const view = new (inner(DashboardView))({});
    view.searchReaction();
    expect(isObservableProp(view, field)).toBe(true);
  });

  it("CreateSession.rating", () => {
    const view = new (inner(CreateSession))({});
    expect(isObservableProp(view, "rating")).toBe(true);
  });

  it("UserProfileEdit.activeLanguage", () => {
    const view = new (inner(UserProfileEdit))({ profile: {}, user: {} });
    expect(isObservableProp(view, "activeLanguage")).toBe(true);
  });

  // Controls: fields that are known to be observable, so a failure above is
  // about the field and not about how these tests build the component.
  it("ProfileSidebar.profile (fixed, has an initializer)", () => {
    const view = new (inner(ProfileSidebar))({ profile: {}, user: {} });
    expect(isObservableProp(view, "profile")).toBe(true);
  });

  it("DashboardView.currentPage (has an initializer)", () => {
    const view = new (inner(DashboardView))({});
    view.searchReaction();
    expect(isObservableProp(view, "currentPage")).toBe(true);
  });
});
