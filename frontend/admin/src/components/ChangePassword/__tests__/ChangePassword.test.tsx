import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Provider } from "mobx-react";
import ChangePassword from "../ChangePassword";

const mount = (changePassword: jest.Mock) =>
  render(
    <Provider service={{ auth: { changePassword } }}>
      <ChangePassword />
    </Provider>,
  );

const fill = () => {
  fireEvent.change(screen.getByPlaceholderText("Old Password"), {
    target: { value: "old" },
  });
  fireEvent.change(screen.getByPlaceholderText("Password"), {
    target: { value: "new" },
  });
  fireEvent.change(screen.getByPlaceholderText("Confirm Password"), {
    target: { value: "new" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Submit" }));
};

it("sends the three passwords and shows the server message", async () => {
  const changePassword = jest
    .fn()
    .mockResolvedValue({ json: async () => ({ detail: "Password changed" }) });
  mount(changePassword);
  fill();
  expect(await screen.findByText("Password changed")).toBeTruthy();
  expect(changePassword).toHaveBeenCalledWith({
    old_password: "old",
    password: "new",
    password_confirm: "new",
  });
});

it("does not crash when the request fails", async () => {
  const changePassword = jest.fn().mockRejectedValue(new Error("offline"));
  mount(changePassword);
  fill();
  await waitFor(() => expect(changePassword).toHaveBeenCalled());
  expect(screen.getByRole("button", { name: "Submit" })).toBeTruthy();
});
