import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import CSVUpload from "../CSVUpload";

const COMPANY_UUID = "company-1";

function setup(bulkActivate = jest.fn()) {
  const history = { push: jest.fn() };
  const service: any = {
    company: { bulkActivate },
    tokens: {
      refreshToken: jest.fn().mockResolvedValue(undefined),
      token: "t",
    },
  };
  const Component: any = CSVUpload;
  const view = render(
    <Component
      service={service}
      user={{}}
      history={history}
      match={{ params: { uuid: COMPANY_UUID } }}
    />,
  );
  return { ...view, history, service, bulkActivate };
}

async function upload(container: HTMLElement) {
  const input = container.querySelector("input[type=file]") as HTMLInputElement;
  const file = new File(["a,b"], "users.csv", { type: "text/csv" });
  fireEvent.change(input, { target: { files: [file] } });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Upload" }));
  });
}

describe("CSVUpload", () => {
  beforeEach(() => {
    fetchMock.resetMocks();
  });

  it("posts the file to the company upload url", async () => {
    fetchMock.mockResponseOnce(JSON.stringify({ user_ids: ["u1"] }));
    const { container } = setup();

    await upload(container);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain(`/upload_csv/${COMPANY_UUID}/`);
    expect((init as any).method).toBe("POST");
    expect((init as any).body.get("file").name).toBe("users.csv");
  });

  it("shows the server error and no activation step when the file is rejected", async () => {
    fetchMock.mockResponseOnce(
      JSON.stringify({ detail: "E-mail is invalid for row 3" }),
      {
        status: 400,
      },
    );
    const { container } = setup();

    await upload(container);

    expect(await screen.findByText("E-mail is invalid for row 3")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Activate" })).toBeNull();
  });

  it("shows field errors from the file validator", async () => {
    fetchMock.mockResponseOnce(
      JSON.stringify({ file: ["CSV column is invalid: Shoe Size"] }),
      {
        status: 400,
      },
    );
    const { container } = setup();

    await upload(container);

    expect(
      await screen.findByText(/CSV column is invalid: Shoe Size/),
    ).toBeTruthy();
  });

  it("offers activation after a good upload and sends the new user ids", async () => {
    fetchMock.mockResponseOnce(JSON.stringify({ user_ids: ["u1", "u2"] }));
    const bulkActivate = jest
      .fn()
      .mockResolvedValue({ status: 200, json: async () => ({}) });
    const { container } = setup(bulkActivate);

    await upload(container);
    fireEvent.click(await screen.findByRole("button", { name: "Activate" }));

    await waitFor(() => expect(bulkActivate).toHaveBeenCalledTimes(1));
    expect(bulkActivate).toHaveBeenCalledWith(COMPANY_UUID, [
      { uuid: "u1" },
      { uuid: "u2" },
    ]);
    expect(
      await screen.findByText("Your users have been uploaded and activated."),
    ).toBeTruthy();
  });

  it("shows the licence error when activation is refused", async () => {
    fetchMock.mockResponseOnce(JSON.stringify({ user_ids: ["u1"] }));
    const bulkActivate = jest.fn().mockResolvedValue({
      status: 400,
      json: async () => ({ details: "Not enough licences" }),
    });
    const { container } = setup(bulkActivate);

    await upload(container);
    fireEvent.click(await screen.findByRole("button", { name: "Activate" }));

    expect(await screen.findByText("Not enough licences")).toBeTruthy();
    expect(
      screen.queryByText("Your users have been uploaded and activated."),
    ).toBeNull();
  });

  it("goes back to the company page", () => {
    const { history } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Go back" }));
    expect(history.push).toHaveBeenCalledWith(
      `/home/company/show/${COMPANY_UUID}`,
    );
  });
});
