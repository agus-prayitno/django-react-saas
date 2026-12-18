import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Provider } from "mobx-react";
import { MemoryRouter } from "react-router-dom";
import { Home } from "../Home";

jest.mock("../CompanyDetail", () => () => <div>company detail page</div>);
jest.mock("../CompanyEdit", () => () => <div>company edit page</div>);
jest.mock("../UserDetail", () => () => <div>user detail page</div>);
jest.mock("../CompanyList", () => () => <div>company list page</div>);
jest.mock("../CSVUpload", () => () => <div>csv upload page</div>);
jest.mock("../ContactForm", () => () => <div>contact page</div>);

const mount = (path: string, profile: any) => {
  const user = { getProfile: jest.fn().mockResolvedValue(profile) };
  const userStore = { logout: jest.fn() };
  const service = { tokens: {}, language: { refreshLanguage: jest.fn() } };
  const history = { push: jest.fn() };
  const view = render(
    <Provider user={user} service={service} userStore={userStore}>
      <MemoryRouter initialEntries={[path]}>
        <Home {...({ history } as any)} />
      </MemoryRouter>
    </Provider>,
  );
  return { userStore, service, history, view };
};

const hr = { profile: { hr_user: true, company: "c7" } };
const admin = { profile: { demo_admin: true } };

describe("admin Home", () => {
  it("links an hr user to their own company", async () => {
    mount("/home/company/show/c7", hr);
    expect(await screen.findByText("company detail page")).toBeTruthy();
    expect(
      screen
        .getByText(/ADMIN_HOME/)
        .closest("a")!
        .getAttribute("href"),
    ).toBe("/home/company/show/c7");
  });

  it("links a demo admin to the company list", async () => {
    mount("/home", admin);
    expect(await screen.findByText("company list page")).toBeTruthy();
    expect(
      screen
        .getByText(/ADMIN_HOME/)
        .closest("a")!
        .getAttribute("href"),
    ).toBe("/home");
  });

  it("shows the signed in marker once for an admin and an hr user", async () => {
    const { view } = mount("/home", admin);
    await screen.findByText("company list page");
    expect(screen.getAllByTestId("signed-in-marker")).toHaveLength(1);
    view.unmount();
    mount("/home/company/show/c7", hr);
    await screen.findByText("company detail page");
    expect(screen.getAllByTestId("signed-in-marker")).toHaveLength(1);
  });

  it("sends anyone else back to the login page", async () => {
    const { userStore, history } = mount("/home", { profile: {} });
    await waitFor(() => expect(history.push).toHaveBeenCalledWith("/"));
    expect(userStore.logout).toHaveBeenCalled();
  });

  it("logs out and reloads the language", async () => {
    const { userStore, service } = mount("/home", admin);
    fireEvent.click(await screen.findByRole("button", { name: /Log out/ }));
    expect(userStore.logout).toHaveBeenCalled();
    expect(service.language.refreshLanguage).toHaveBeenCalled();
  });

  it.each([
    ["/home/company/create", "company edit page"],
    ["/home/company/c1/edit", "company edit page"],
    ["/home/company/csvUpload/c1/", "csv upload page"],
    ["/home/company/c1/user/create", "user detail page"],
    ["/home/company/c1/user/u1/edit", "user detail page"],
    ["/home/contact", "contact page"],
  ])("routes %s", async (path, text) => {
    mount(path, admin);
    expect(await screen.findByText(text)).toBeTruthy();
  });

  it("shows the not found page for unknown paths", async () => {
    mount("/home/nowhere", admin);
    expect(await screen.findByText("404")).toBeTruthy();
  });
});
