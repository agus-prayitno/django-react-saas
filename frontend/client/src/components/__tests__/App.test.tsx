import { render, screen } from "@testing-library/react";
import App from "../App";

beforeEach(() => {
  localStorage.clear();
  window.django = {};
  fetchMock.resetMocks();
  fetchMock.mockResponseOnce(JSON.stringify({ catalog: {} }));
});

it("AC-3 initializes translations and displays the client login flow", async () => {
  render(<App />);

  expect(await screen.findByRole("button", { name: "Login" })).toBeTruthy();
  expect(fetchMock).toHaveBeenCalledWith(
    expect.stringContaining("/api/v1/jsi18n_data/"),
    expect.objectContaining({ method: "GET" }),
  );
});

it("AC-3 shows the error dialog when translation initialization fails", async () => {
  fetchMock.resetMocks();
  fetchMock.mockRejectOnce(new Error("translation service unavailable"));

  render(<App />);

  expect(await screen.findByRole("dialog")).toBeTruthy();
  expect(
    screen.getByText(/An error has occurred\. This error will be reported/i),
  ).toBeTruthy();
});
