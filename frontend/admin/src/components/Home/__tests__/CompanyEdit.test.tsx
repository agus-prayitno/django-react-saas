import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { Provider } from "mobx-react";
import CompanyEdit from "../CompanyEdit";

const setup = async (
  uuid?: string,
  over: { get?: any; profile?: any } = {},
) => {
  const company: any = {
    get: jest.fn().mockResolvedValue(
      over.get ?? {
        name: "Acme",
        volume: 7,
        from_date: "2026-01-01",
        to_date: "2027-01-01",
        order_id: "O-9",
        skip_update_mail: true,
      },
    ),
    create: jest.fn().mockResolvedValue({}),
    edit: jest.fn().mockResolvedValue({}),
  };
  const user: any = {
    getProfile: jest
      .fn()
      .mockResolvedValue(
        over.profile ?? { profile: { active_language: "en" } },
      ),
  };
  const history = { goBack: jest.fn() };
  render(
    <Provider service={{ company, user }}>
      <CompanyEdit
        {...({ match: { params: uuid ? { uuid } : {} }, history } as any)}
      />
    </Provider>,
  );
  // let the profile load on mount finish inside act
  await act(async () => {});
  return { company, user, history };
};

const submit = (name: string) =>
  screen.getByRole("button", { name }) as HTMLButtonElement;
const name = () =>
  screen.getByPlaceholderText("Enter full company name") as HTMLInputElement;
const pickDate = (label: RegExp) => {
  fireEvent.click(screen.getByLabelText(label));
  fireEvent.click(screen.getByRole("button", { name: "OK" }));
};

describe("CompanyEdit create", () => {
  it("only enables the button once the name and start date are filled in", async () => {
    await setup();
    expect(submit("Create company").disabled).toBe(true);
    fireEvent.change(name(), { target: { value: "New Co" } });
    expect(submit("Create company").disabled).toBe(true);
    pickDate(/Period start/);
    expect(submit("Create company").disabled).toBe(false);
    fireEvent.change(name(), { target: { value: "" } });
    expect(submit("Create company").disabled).toBe(true);
  });

  it("creates the company and goes back", async () => {
    const { company, history } = await setup();
    fireEvent.change(name(), { target: { value: "New Co" } });
    fireEvent.change(screen.getByLabelText(/Number of licenses/), {
      target: { value: "12" },
    });
    fireEvent.change(screen.getByPlaceholderText("Order ID"), {
      target: { value: "O-1" },
    });
    fireEvent.click(screen.getByRole("checkbox"));
    pickDate(/Period start/);
    fireEvent.click(submit("Create company"));
    await waitFor(() => expect(history.goBack).toHaveBeenCalled());
    expect(company.create).toHaveBeenCalledWith({
      from_date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      name: "New Co",
      order_id: "O-1",
      skip_update_mail: true,
      to_date: null,
      volume: 12,
    });
  });

  it("refuses an end date that is not after the start date, and lets the user clear it", async () => {
    await setup();
    fireEvent.change(name(), { target: { value: "New Co" } });
    pickDate(/Period start/);
    pickDate(/Period end/);
    expect(submit("Create company").disabled).toBe(true);
    fireEvent.click(document.querySelector("button.btn-danger")!);
    expect(submit("Create company").disabled).toBe(false);
  });

  it("shows the server error and lets the user try again", async () => {
    const { company, history } = await setup();
    company.create.mockRejectedValue(new Error("Could not create company"));
    fireEvent.change(name(), { target: { value: "New Co" } });
    pickDate(/Period start/);
    fireEvent.click(submit("Create company"));
    expect(await screen.findByText("Could not create company")).toBeTruthy();
    expect(history.goBack).not.toHaveBeenCalled();
    expect(submit("Create company").disabled).toBe(false);
  });

  it("clears the form on reset", async () => {
    await setup();
    fireEvent.change(name(), { target: { value: "New Co" } });
    pickDate(/Period start/);
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    await waitFor(() => expect(name().value).toBe(""));
    expect(submit("Create company").disabled).toBe(true);
  });
});

describe("CompanyEdit edit", () => {
  it("loads the company into the form", async () => {
    const { company } = await setup("c1");
    await waitFor(() => expect(name().value).toBe("Acme"));
    expect(company.get).toHaveBeenCalledWith("c1");
    expect(
      (screen.getByLabelText(/Number of licenses/) as HTMLInputElement).value,
    ).toBe("7");
    expect(
      (screen.getByPlaceholderText("Order ID") as HTMLInputElement).value,
    ).toBe("O-9");
    expect((screen.getByRole("checkbox") as HTMLInputElement).checked).toBe(
      true,
    );
  });

  it("saves changes with an open ended period and goes back", async () => {
    const { company, history } = await setup("c1", {
      get: {
        name: "Acme",
        volume: 7,
        from_date: "2026-01-01",
        to_date: null,
        skip_update_mail: false,
      },
    });
    await waitFor(() => expect(name().value).toBe("Acme"));
    fireEvent.change(name(), { target: { value: "Acme 2" } });
    fireEvent.click(submit("Save changes"));
    await waitFor(() => expect(history.goBack).toHaveBeenCalled());
    expect(company.edit).toHaveBeenCalledWith(
      "c1",
      expect.objectContaining({
        name: "Acme 2",
        to_date: null,
        order_id: "",
        volume: 7,
      }),
    );
  });

  it("shows an edit error", async () => {
    const { company } = await setup("c1");
    await waitFor(() => expect(name().value).toBe("Acme"));
    company.edit.mockRejectedValue(new Error("Could not edit company"));
    fireEvent.change(name(), { target: { value: "Acme 2" } });
    fireEvent.click(submit("Save changes"));
    expect(await screen.findByText("Could not edit company")).toBeTruthy();
  });

  it("restores the saved values on reset", async () => {
    await setup("c1");
    await waitFor(() => expect(name().value).toBe("Acme"));
    fireEvent.change(name(), { target: { value: "Changed" } });
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    await waitFor(() => expect(name().value).toBe("Acme"));
  });

  it("shows the error when the company cannot be loaded", async () => {
    const { company } = await setup("c1");
    company.get.mockRejectedValue(new Error("Could not retrieve company"));
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    expect(await screen.findByText("Could not retrieve company")).toBeTruthy();
  });

  it("copes with a missing profile", async () => {
    const { user } = await setup("c1", { profile: null });
    await waitFor(() => expect(user.getProfile).toHaveBeenCalled());
    expect(name()).toBeTruthy();
  });
});
