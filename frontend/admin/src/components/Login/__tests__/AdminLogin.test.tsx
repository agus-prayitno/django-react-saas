import { fireEvent, render, screen } from "@testing-library/react";
import { Provider } from "mobx-react";
import { MemoryRouter, Route } from "react-router-dom";
import AdminLogin from "../AdminLogin";

function setup(options: {
  path?: string;
  isLoggedIn?: boolean;
  profile?: any;
  error?: string;
}) {
  const userStore: any = {
    loadProfile: jest.fn(),
    login: jest.fn(),
    loginWithCompanyId: jest.fn(),
    userProfile: options.profile,
    error: options.error ?? "",
  };
  const service: any = { tokens: { isLoggedIn: !!options.isLoggedIn } };
  const Login: any = AdminLogin;

  render(
    <Provider service={service} user={{}} userStore={userStore}>
      <MemoryRouter initialEntries={[options.path ?? "/login"]}>
        <Route path="/login/:company_uuid?" component={Login} />
        <Route
          path="*"
          render={({ location }) =>
            location.pathname.startsWith("/login") ? null : (
              <div data-testid="location">{location.pathname}</div>
            )
          }
        />
      </MemoryRouter>
    </Provider>,
  );
  return userStore;
}

const type = (placeholder: string, value: string) =>
  fireEvent.change(screen.getByPlaceholderText(placeholder), {
    target: { value },
  });

describe("AdminLogin", () => {
  it("loads the profile when it opens", () => {
    const store = setup({});
    expect(store.loadProfile).toHaveBeenCalledTimes(1);
  });

  it("logs in with email and password as an admin", () => {
    const store = setup({});

    type("Enter your E-mail", "hr@example.test");
    type("Enter your password", "secret123");
    fireEvent.click(screen.getByRole("button", { name: "Login" }));

    expect(store.login).toHaveBeenCalledWith(
      "hr@example.test",
      "secret123",
      true,
    );
    expect(store.loginWithCompanyId).not.toHaveBeenCalled();
  });

  it("uses employee id login when the url carries a company id", () => {
    const store = setup({ path: "/login/company-1" });

    type("LOGIN.ENTER_EMPLOYEE_ID_PLACEHOLDER", "E100");
    type("LOGIN.ENTER_PASSWORD_PLACEHOLDER", "secret123");
    fireEvent.click(screen.getByRole("button", { name: "Login" }));

    expect(store.loginWithCompanyId).toHaveBeenCalledWith(
      "company-1",
      "E100",
      "secret123",
      true,
    );
    expect(store.login).not.toHaveBeenCalled();
  });

  it("shows the login error from the store", () => {
    setup({ error: "Invalid credentials" });
    expect(screen.getByText("Invalid credentials")).toBeTruthy();
  });

  it("sends an hr user to their company page", () => {
    setup({
      isLoggedIn: true,
      profile: { profile: { hr_user: true, company: "company-9" } },
    });
    expect(screen.getByTestId("location").textContent).toBe(
      "/home/company/show/company-9",
    );
  });

  it("sends a demo admin to the home page", () => {
    setup({
      isLoggedIn: true,
      profile: { profile: { demo_admin: true } },
    });
    expect(screen.getByTestId("location").textContent).toBe("/home");
  });

  it("keeps showing the form for a signed in user with no admin role", () => {
    setup({ isLoggedIn: true, profile: { profile: {} } });
    expect(screen.queryByTestId("location")).toBeNull();
    expect(screen.getByRole("button", { name: "Login" })).toBeTruthy();
  });

  it("keeps showing the form when not signed in, even with a profile", () => {
    setup({
      isLoggedIn: false,
      profile: { profile: { hr_user: true, company: "c" } },
    });
    expect(screen.queryByTestId("location")).toBeNull();
  });
});
