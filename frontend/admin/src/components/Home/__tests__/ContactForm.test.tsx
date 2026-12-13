import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Provider } from "mobx-react";
import ContactForm from "../ContactForm";

const mount = (post: jest.Mock) =>
  render(
    <Provider user={{}} session={{ post }}>
      <ContactForm {...({} as any)} />
    </Provider>,
  );

const send = () => {
  fireEvent.change(screen.getByPlaceholderText("CONTACT-TEXTAREA-HELP-TEXT"), {
    target: { value: "Help me" },
  });
  fireEvent.click(screen.getByRole("button", { name: "CONTACT-SEND" }));
};

it("sends the message and thanks the user", async () => {
  const post = jest
    .fn()
    .mockResolvedValue({ json: async () => ({ detail: "sent" }) });
  mount(post);
  send();
  expect(await screen.findByText("CONTACT_FORM_THANK_YOU_TITLE")).toBeTruthy();
  expect(post.mock.calls[0][1]).toEqual({ contactContent: "Help me" });
});

it("keeps the form when sending fails", async () => {
  const post = jest.fn().mockRejectedValue(new Error("offline"));
  mount(post);
  send();
  await waitFor(() => expect(post).toHaveBeenCalled());
  expect(screen.getByRole("button", { name: "CONTACT-SEND" })).toBeTruthy();
  await waitFor(() =>
    expect(
      (
        screen.getByRole("button", {
          name: "CONTACT-SEND",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(false),
  );
});
