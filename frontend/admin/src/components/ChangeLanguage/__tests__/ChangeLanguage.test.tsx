import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Provider } from "mobx-react";
import ChangeLanguage from "../ChangeLanguage";

it("lists the languages, lets the user pick one and saves it", async () => {
  jest.spyOn(console, "log").mockImplementation(() => undefined);
  const language: any = {
    message: "Language changed",
    getLanguages: jest.fn().mockResolvedValue({
      json: async () => ({ en: "English", ja: "Japanese" }),
    }),
    changeLanguage: jest.fn().mockResolvedValue(undefined),
  };
  render(
    <Provider service={{ language }}>
      <ChangeLanguage />
    </Provider>,
  );

  expect(await screen.findByText("Japanese")).toBeTruthy();
  expect(screen.getByText("Language changed")).toBeTruthy();
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "ja" } });
  fireEvent.click(screen.getByRole("button", { name: "Submit" }));

  await waitFor(() =>
    expect(language.changeLanguage).toHaveBeenCalledWith({ language: "ja" }),
  );
});
