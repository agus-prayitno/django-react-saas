import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Provider } from "mobx-react";
import { MemoryRouter } from "react-router-dom";
import { ResetAdminPassword, ResetClientPassword } from "../ResetPassword";
import { ResetPasswordConfirm } from "../ResetPasswordConfirm";
import { ResetPasswordInstructions } from "../ResetPasswordInstructions";
import { ResetPasswordInvalid } from "../ResetPasswordComponents/ResetPasswordInvalid";
import { ResetPasswordValid } from "../ResetPasswordComponents/ResetPasswordValid";

const setup = (auth: object = {}, extra: object = {}) => {
  const service: any = { auth, tokens: { token: null } };
  const userStore: any = {
    loadProfile: jest.fn().mockResolvedValue(undefined),
  };
  const history = { push: jest.fn() };
  const wrap = (ui: any) => (
    <Provider service={service} userStore={userStore} {...extra}>
      <MemoryRouter>{ui}</MemoryRouter>
    </Provider>
  );
  return { service, userStore, history, wrap };
};

describe("ResetPassword (request an email)", () => {
  const submit = (email: string) => {
    fireEvent.change(screen.getByPlaceholderText("E-mail"), {
      target: { value: email },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
  };

  it("asks for the instructions page after a good request, as client or admin", async () => {
    const resetRequest = jest.fn().mockResolvedValue({ detail: "sent" });
    const { wrap, history } = setup({ resetRequest });
    const view = render(
      wrap(<ResetClientPassword history={history as any} {...({} as any)} />),
    );
    submit("a@example.test");
    await waitFor(() =>
      expect(history.push).toHaveBeenCalledWith("/reset_instructions"),
    );
    expect(resetRequest).toHaveBeenCalledWith({
      bounceback_url: "client",
      email: "a@example.test",
    });
    view.unmount();
    render(
      wrap(<ResetAdminPassword history={history as any} {...({} as any)} />),
    );
    submit("b@example.test");
    await waitFor(() =>
      expect(resetRequest).toHaveBeenLastCalledWith({
        bounceback_url: "admin",
        email: "b@example.test",
      }),
    );
  });

  it.each([
    [{ email: "No such email" }, "No such email"],
    [{ ip_message: "Blocked ip" }, "Blocked ip"],
    [{ company_error: "Company problem" }, "Company problem"],
  ])("shows the server message %j", async (reply, text) => {
    const { wrap, history } = setup({
      resetRequest: jest.fn().mockResolvedValue(reply),
    });
    render(
      wrap(<ResetClientPassword history={history as any} {...({} as any)} />),
    );
    submit("a@example.test");
    expect(await screen.findByText(text)).toBeTruthy();
    expect(history.push).not.toHaveBeenCalled();
  });

  it("survives a failed request", async () => {
    const resetRequest = jest.fn().mockRejectedValue(new Error("down"));
    const { wrap, history } = setup({ resetRequest });
    render(
      wrap(<ResetClientPassword history={history as any} {...({} as any)} />),
    );
    submit("a@example.test");
    await waitFor(() => expect(resetRequest).toHaveBeenCalled());
    expect(history.push).not.toHaveBeenCalled();
  });
});

describe("ResetPasswordInvalid (resend an email)", () => {
  const submit = () => {
    fireEvent.change(screen.getByPlaceholderText("Email"), {
      target: { value: "a@example.test" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Resend Email" }));
  };

  it("sends the user to the instructions page", async () => {
    const resetRequest = jest.fn().mockResolvedValue({ detail: "sent" });
    const { wrap, history } = setup({ resetRequest });
    render(wrap(<ResetPasswordInvalid history={history} />));
    submit();
    await waitFor(() =>
      expect(history.push).toHaveBeenCalledWith("/reset_instructions"),
    );
    expect(resetRequest.mock.calls[0][0].email).toBe("a@example.test");
  });

  it("shows an email error and ignores other replies", async () => {
    const { wrap, history } = setup({
      resetRequest: jest
        .fn()
        .mockResolvedValueOnce({ email: "Unknown email" })
        .mockResolvedValueOnce({}),
    });
    render(wrap(<ResetPasswordInvalid history={history} />));
    submit();
    expect(await screen.findByText("Unknown email")).toBeTruthy();
    submit();
    await waitFor(() => expect(history.push).not.toHaveBeenCalled());
  });
});

describe("ResetPasswordValid (choose a new password)", () => {
  const fill = () => {
    fireEvent.change(screen.getByPlaceholderText("Password"), {
      target: { value: "Secret123" },
    });
    fireEvent.change(screen.getByPlaceholderText("Password (confirm)"), {
      target: { value: "Secret123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Set Password" }));
  };
  const mount = (auth: object, pathname = "/reset/1/tok") => {
    const ctx = setup(auth);
    render(
      ctx.wrap(
        <ResetPasswordValid
          id="7"
          token="tok"
          history={ctx.history}
          location={{ pathname }}
        />,
      ),
    );
    return ctx;
  };

  it("stores the new tokens, loads the profile and goes home", async () => {
    const resetPassword = jest
      .fn()
      .mockResolvedValue({ access: "a", refresh: "r" });
    const { service, userStore, history } = mount({ resetPassword });
    fill();
    await waitFor(() => expect(history.push).toHaveBeenCalledWith("/"));
    expect(resetPassword).toHaveBeenCalledWith({
      password: "Secret123",
      password_confirm: "Secret123",
      token: "tok",
      userid: "7",
    });
    expect(service.tokens.token).toEqual({ access: "a", refresh: "r" });
    expect(userStore.loadProfile).toHaveBeenCalled();
  });

  it("goes to the profile editor when activating a new account", async () => {
    const { history } = mount(
      {
        resetPassword: jest
          .fn()
          .mockResolvedValue({ access: "a", refresh: "r" }),
      },
      "/activate/1/tok",
    );
    expect(screen.getByRole("heading", { name: "Set Password" })).toBeTruthy();
    fill();
    await waitFor(() =>
      expect(history.push).toHaveBeenCalledWith("/profile/edit"),
    );
  });

  it.each([
    [{ password: "Too short" }],
    [{ userid: "Bad user" }],
    [{ password_confirm: "Does not match" }],
    [{ token: "Token expired" }],
    [{ non_field_errors: "Something else" }],
  ])("shows the server error %j", async (reply) => {
    const { history } = mount({
      resetPassword: jest.fn().mockResolvedValue(reply),
    });
    fill();
    expect(
      await screen.findByText(Object.values(reply)[0] as string),
    ).toBeTruthy();
    expect(history.push).not.toHaveBeenCalled();
  });

  it("shows nothing for an empty reply", async () => {
    const resetPassword = jest.fn().mockResolvedValue({});
    const { history } = mount({ resetPassword });
    fill();
    await waitFor(() => expect(resetPassword).toHaveBeenCalled());
    expect(history.push).not.toHaveBeenCalled();
  });
});

describe("ResetPasswordConfirm", () => {
  const route = { params: { token: "tok", user_id: "7" } };

  it("shows the new password form for a valid token", async () => {
    const validateDjangoToken = jest.fn().mockResolvedValue({ is_valid: true });
    const { wrap, history } = setup({ validateDjangoToken });
    render(
      wrap(
        <ResetPasswordConfirm
          match={route}
          history={history}
          location={{ pathname: "/reset" }}
        />,
      ),
    );
    expect(
      await screen.findByPlaceholderText("Password (confirm)"),
    ).toBeTruthy();
    expect(validateDjangoToken).toHaveBeenCalledWith({
      token: "tok",
      userid: "7",
    });
  });

  it("offers to resend the email for an invalid token", async () => {
    const validateDjangoToken = jest
      .fn()
      .mockResolvedValue({ is_valid: false });
    const { wrap, history } = setup({ validateDjangoToken });
    render(
      wrap(
        <ResetPasswordConfirm
          match={route}
          history={history}
          location={{ pathname: "/reset" }}
        />,
      ),
    );
    await waitFor(() => expect(validateDjangoToken).toHaveBeenCalled());
    expect(
      screen.getByText("Sorry your token is invalid or expired!"),
    ).toBeTruthy();
  });
});

describe("ResetPasswordInstructions", () => {
  it("tells the user to check their email", () => {
    const { wrap } = setup();
    render(wrap(<ResetPasswordInstructions />));
    expect(screen.getByText(/An email has been sent/)).toBeTruthy();
  });
});
