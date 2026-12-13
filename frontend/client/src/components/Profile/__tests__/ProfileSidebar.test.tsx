import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Provider } from "mobx-react";
import { MemoryRouter } from "react-router-dom";
import { ProfileSidebar } from "../ProfileSidebar";

jest.mock("../ProfileSidebar.module.scss", () => ({
  profileSidebar: "profileSidebar",
  photo: "photo",
  titles: "titles",
}));
jest.mock("../Photo.module.scss", () => ({ photo: "photo" }));

const profile: any = {
  uuid: "u1",
  first_name: "Bert",
  last_name: "Smith",
  department: "HR",
  job_title: "Lead",
  employee_id: "E42",
  email: "bert@example.test",
  gender: "F",
  hiring_date: "2020-04-01T09:00:00Z",
  registration_photo_thumbnail2: null,
};

function setup(props: any = {}) {
  const user = { get: jest.fn().mockResolvedValue(profile) };
  const viewStore = { onToggleSidebar: jest.fn() };
  const tree = (extra: any = {}) => (
    <Provider user={user} viewStore={viewStore}>
      <MemoryRouter>
        <ProfileSidebar profile={profile} {...props} {...extra} />
      </MemoryRouter>
    </Provider>
  );
  const utils = render(tree());
  return { ...utils, user, viewStore, tree };
}

describe("ProfileSidebar", () => {
  it("leaves the spinner on its own, without a parent re render", async () => {
    setup();
    expect(await screen.findByText("Smith Bert")).toBeTruthy();
  });

  it("shows the own profile with an edit link that closes the sidebar", async () => {
    const { user, viewStore } = setup();
    expect(await screen.findByText("Smith Bert")).toBeTruthy();
    expect(screen.getByText("HR")).toBeTruthy();
    expect(screen.getByText("Lead")).toBeTruthy();
    expect(user.get).not.toHaveBeenCalled();
    const link = screen.getByText("Profile").closest("a")!;
    expect(link.getAttribute("href")).toBe("/profile/edit");
    fireEvent.click(link);
    expect(viewStore.onToggleSidebar).toHaveBeenCalled();
  });

  it("loads another person by uuid and shows their details", async () => {
    const { user } = setup({ profile: "u1" });
    expect(await screen.findByText("E42")).toBeTruthy();
    expect(user.get).toHaveBeenCalledWith("u1");
    const mail = screen.getByText("bert@example.test");
    expect(mail.getAttribute("href")).toBe("mailto:bert@example.test");
    expect(screen.getByText("2020-04-01")).toBeTruthy();
    expect(screen.getByText("Female")).toBeTruthy();
    expect(screen.queryByRole("link", { name: /profile/i })).toBeNull();
  });

  it("reloads when the profile prop changes", async () => {
    const { user, rerender, tree } = setup({ profile: "u1" });
    await screen.findByText("E42");
    user.get.mockResolvedValue({
      ...profile,
      employee_id: "E99",
      hiring_date: null,
    });
    rerender(tree({ profile: "u2" }));
    await waitFor(() => expect(screen.getByText("E99")).toBeTruthy());
    expect(user.get).toHaveBeenCalledWith("u2");
    expect(screen.queryByText("2020-04-01")).toBeNull();
  });
});
