import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { Provider } from "mobx-react";
import { MemoryRouter } from "react-router-dom";
import download from "downloadjs";
import CompanyDetail from "../CompanyDetail";

jest.mock("downloadjs", () => jest.fn());

const user = (n: number, over: object = {}) => ({
  uuid: `u${n}`,
  employee_id: `E${n}`,
  first_name: `First${n}`,
  last_name: `Last${n}`,
  email: `user${n}@example.test`,
  gender: n % 2 ? "M" : "F",
  birth_date: "1990-01-01",
  job_title: "Dev",
  department: "Eng",
  is_activated: "active",
  lock_status: "UNLOCKED",
  hr_user: n === 1,
  dashboard_user: false,
  ...over,
});

const setup = (
  opts: {
    hr?: boolean;
    users?: any[];
    pageCount?: number;
    company?: object;
    companyError?: string;
  } = {},
) => {
  const users = opts.users ?? [
    user(1),
    user(2, { is_activated: "not_yet_active", lock_status: "LOCKED" }),
  ];
  const company: any = {
    get: jest.fn().mockResolvedValue({
      name: "Acme",
      volume: 5,
      used_licenses: "2",
      from_date: "2026-01-01",
      to_date: null,
      order_id: "O-1",
      ...opts.company,
    }),
    getCompanyHistory: jest.fn().mockResolvedValue([]),
    getPaginatedUsersByCompany: jest.fn().mockResolvedValue({
      results: users,
      count: users.length,
      pageCount: opts.pageCount ?? 1,
    }),
    bulkDelete: jest.fn().mockResolvedValue(undefined),
    bulkActivate: jest
      .fn()
      .mockResolvedValue({ status: 200, json: async () => ({}) }),
    bulkDeactivate: jest.fn().mockResolvedValue(undefined),
    bulkReactivate: jest.fn().mockResolvedValue(undefined),
  };
  if (opts.companyError) {
    company.get.mockRejectedValue(new Error(opts.companyError));
  }
  const tokens = {
    refreshToken: jest.fn().mockResolvedValue(true),
    token: { access: "a", refresh: "r" },
  };
  const userService = {
    isHRUser: jest.fn().mockResolvedValue(opts.hr ?? false),
  };
  const history = { push: jest.fn() };
  const view = render(
    <Provider user={userService} company={company} service={{ tokens }}>
      <MemoryRouter>
        <CompanyDetail
          {...({ match: { params: { uuid: "c1" } }, history } as any)}
        />
      </MemoryRouter>
    </Provider>,
  );
  return { company, tokens, history, unmount: view.unmount };
};

const rowOf = (email: string) =>
  screen.getByText(email).closest("tr") as HTMLElement;
const boxes = () =>
  Array.from(
    document.querySelectorAll("input[type=checkbox]"),
  ) as HTMLInputElement[];
const selectUser = (index: number) => fireEvent.click(boxes()[index + 1]);
const ready = async () => {
  await screen.findByText("user1@example.test");
};

beforeEach(() => {
  window.scrollTo = jest.fn() as any;
  fetchMock.resetMocks();
  (download as jest.Mock).mockClear();
});

describe("CompanyDetail loading", () => {
  it("shows the company, its licences and its users", async () => {
    const { company } = setup();
    await ready();
    expect(screen.getByText("Acme")).toBeTruthy();
    expect(screen.getByText("O-1")).toBeTruthy();
    expect(screen.getByText(/2 \/ 5/)).toBeTruthy();
    expect(screen.queryByText("OVER_LICENSE_AMOUNT")).toBeNull();
    expect(
      within(rowOf("user1@example.test")).getByText("STATUSES.ACTIVE"),
    ).toBeTruthy();
    expect(
      within(rowOf("user2@example.test")).getByText("LOCK_STATUS.LOCKED"),
    ).toBeTruthy();
    expect(company.getPaginatedUsersByCompany).toHaveBeenCalledWith("c1", 1, {
      is_activated: "",
      ordering: "email",
    });
  });

  it("warns when more licences are used than bought", async () => {
    setup({
      company: { used_licenses: "9", volume: 5, to_date: "2027-01-01" },
    });
    expect(await screen.findByText("OVER_LICENSE_AMOUNT")).toBeTruthy();
  });

  it("only shows the licence and edit buttons to non hr admins", async () => {
    const { history } = setup({ hr: false });
    fireEvent.click(
      await screen.findByRole("button", { name: "Edit company" }),
    );
    expect(history.push).toHaveBeenCalledWith("/home/company/c1/edit");
    fireEvent.click(screen.getByRole("button", { name: "License history" }));
    expect(await screen.findByText("Licence History")).toBeTruthy();
  });

  it("hides the licence and edit buttons for hr users", async () => {
    setup({ hr: true });
    await ready();
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Edit company" })).toBeNull(),
    );
  });

  it("navigates to create user and csv upload", async () => {
    const { history } = setup();
    await ready();
    fireEvent.click(screen.getByRole("button", { name: "Create user" }));
    fireEvent.click(screen.getByRole("button", { name: "CSV Upload" }));
    expect(history.push).toHaveBeenCalledWith("/home/company/c1/user/create");
    expect(history.push).toHaveBeenCalledWith("/home/company/csvUpload/c1");
  });
});

describe("CompanyDetail load failure", () => {
  it("shows the error when the company cannot be loaded", async () => {
    setup({ companyError: "Could not retrieve company" });
    expect(await screen.findByText("Could not retrieve company")).toBeTruthy();
  });
});

describe("CompanyDetail selection", () => {
  it("enables the bulk buttons only while users are selected", async () => {
    setup();
    await ready();
    const del = screen.getByRole("button", {
      name: "Delete user",
    }) as HTMLButtonElement;
    expect(del.disabled).toBe(true);
    selectUser(0);
    expect(del.disabled).toBe(false);
    expect(
      (
        screen.getByRole("button", {
          name: "Resend activation mail",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(false);
    selectUser(1);
    expect(
      (
        screen.getByRole("button", {
          name: "Resend activation mail",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    selectUser(1);
    selectUser(0);
    expect(del.disabled).toBe(true);
  });

  it("selects and clears everyone with the header checkbox", async () => {
    setup();
    await ready();
    const all = boxes()[0];
    fireEvent.click(all);
    expect(boxes()[1].checked).toBe(true);
    expect(boxes()[2].checked).toBe(true);
    fireEvent.click(all);
    expect(boxes()[1].checked).toBe(false);
  });
});

describe("CompanyDetail delete", () => {
  const open = async () => {
    const ctx = setup();
    await ready();
    selectUser(0);
    fireEvent.click(screen.getByRole("button", { name: "Delete user" }));
    return ctx;
  };

  it("deletes the selected users and confirms it", async () => {
    const { company } = await open();
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(
      await screen.findByText("User %(first_name)s %(last_name)s was deleted"),
    ).toBeTruthy();
    expect(company.bulkDelete).toHaveBeenCalledWith("c1", [
      expect.objectContaining({ uuid: "u1" }),
    ]);
    expect(screen.queryByText("user1@example.test")).toBeNull();
  });

  it("reports a user the server refused to delete", async () => {
    const { company } = await open();
    company.bulkDelete.mockResolvedValue({
      uuid: "u1",
      first_name: "First1",
      last_name: "Last1",
    });
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(
      await screen.findByText(
        "User %(first_name)s %(last_name)s could not be deleted",
      ),
    ).toBeTruthy();
  });

  it("shows the error when deleting fails", async () => {
    const { company } = await open();
    company.bulkDelete.mockRejectedValue(new Error("Delete failed"));
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(await screen.findByText("Delete failed")).toBeTruthy();
  });

  it("closes the dialog without deleting", async () => {
    const { company } = await open();
    fireEvent.click(screen.getAllByRole("button", { name: "Close" })[1]);
    expect(company.bulkDelete).not.toHaveBeenCalled();
  });
});

describe("CompanyDetail activate", () => {
  const open = async () => {
    const ctx = setup();
    await ready();
    selectUser(1);
    fireEvent.click(screen.getByRole("button", { name: "Activate Users" }));
    return ctx;
  };

  it("activates immediately", async () => {
    const { company } = await open();
    fireEvent.click(screen.getByRole("button", { name: "Activate" }));
    expect(
      await screen.findByText(
        "User %(first_name)s %(last_name)s was activated",
      ),
    ).toBeTruthy();
    expect(company.bulkActivate).toHaveBeenCalledWith("c1", [
      expect.objectContaining({ uuid: "u2" }),
    ]);
  });

  it("schedules the activation for later", async () => {
    const { company } = await open();
    fireEvent.click(screen.getAllByRole("radio")[1]);
    fireEvent.click(screen.getByRole("button", { name: "Activate" }));
    await waitFor(() => expect(company.bulkActivate).toHaveBeenCalled());
    expect(company.bulkActivate.mock.calls[0][2]).toMatch(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00[+-]\d{2}:\d{2}$/,
    );
  });

  it("shows the licence error from the server", async () => {
    const { company } = await open();
    company.bulkActivate.mockResolvedValue({
      status: 400,
      json: async () => ({ details: "Account maximum of 5 exceeded" }),
    });
    fireEvent.click(screen.getByRole("button", { name: "Activate" }));
    expect(
      await screen.findByText("Account maximum of 5 exceeded"),
    ).toBeTruthy();
  });

  it("shows an error when the request throws", async () => {
    const { company } = await open();
    company.bulkActivate.mockRejectedValue(new Error("offline"));
    fireEvent.click(screen.getByRole("button", { name: "Activate" }));
    expect(await screen.findByText("offline")).toBeTruthy();
  });
});

describe("CompanyDetail deactivate", () => {
  const open = async () => {
    const ctx = setup();
    await ready();
    selectUser(0);
    fireEvent.click(screen.getByRole("button", { name: "Deactivate Users" }));
    return ctx;
  };

  it("deactivates and confirms", async () => {
    const { company } = await open();
    fireEvent.click(screen.getByRole("button", { name: "Deactivate" }));
    expect(
      await screen.findByText(
        "User %(first_name)s %(last_name)s was deactivated",
      ),
    ).toBeTruthy();
    expect(company.bulkDeactivate).toHaveBeenCalledWith("c1", [
      expect.objectContaining({ uuid: "u1" }),
    ]);
  });

  it("reports a user that could not be deactivated", async () => {
    const { company } = await open();
    company.bulkDeactivate.mockResolvedValue({
      uuid: "u1",
      first_name: "First1",
      last_name: "Last1",
    });
    fireEvent.click(screen.getByRole("button", { name: "Deactivate" }));
    expect(
      await screen.findByText(
        "User %(first_name)s %(last_name)s could not be deactivated",
      ),
    ).toBeTruthy();
  });

  it("shows the error when it fails", async () => {
    const { company } = await open();
    company.bulkDeactivate.mockRejectedValue(new Error("Deactivate failed"));
    fireEvent.click(screen.getByRole("button", { name: "Deactivate" }));
    expect(await screen.findByText("Deactivate failed")).toBeTruthy();
  });
});

describe("CompanyDetail resend activation mail", () => {
  it("resends to active users and confirms", async () => {
    const { company } = setup();
    await ready();
    selectUser(0);
    fireEvent.click(
      screen.getByRole("button", { name: "Resend activation mail" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Resend" }));
    expect(
      await screen.findByText(
        "Mail was resent to %(first_name)s %(last_name)s",
      ),
    ).toBeTruthy();
    expect(company.bulkReactivate).toHaveBeenCalled();
  });

  it("shows the error and does not report success when the resend fails", async () => {
    const { company } = setup();
    company.bulkReactivate.mockRejectedValue(new Error("Resend failed"));
    await ready();
    selectUser(0);
    fireEvent.click(
      screen.getByRole("button", { name: "Resend activation mail" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Resend" }));
    expect(await screen.findByText("Resend failed")).toBeTruthy();
    expect(
      screen.queryByText("Mail was resent to %(first_name)s %(last_name)s"),
    ).toBeNull();
  });

  it("just closes the dialog when nobody is selected any more", async () => {
    const { company } = setup();
    await ready();
    selectUser(0);
    fireEvent.click(
      screen.getByRole("button", { name: "Resend activation mail" }),
    );
    selectUser(0);
    fireEvent.click(screen.getByRole("button", { name: "Resend" }));
    expect(company.bulkReactivate).not.toHaveBeenCalled();
  });
});

describe("CompanyDetail search, filter and sort", () => {
  it("searches after typing and clears the search", async () => {
    const { company } = setup();
    await ready();
    fireEvent.change(
      screen.getByPlaceholderText("Type a name, email or department"),
      { target: { value: "ann" } },
    );
    await waitFor(
      () =>
        expect(company.getPaginatedUsersByCompany).toHaveBeenLastCalledWith(
          "c1",
          1,
          { is_activated: "", ordering: "", search: "ann" },
        ),
      { timeout: 2000 },
    );
    const clear = document.querySelector(
      "button.btn-outline-secondary",
    ) as HTMLElement;
    fireEvent.click(clear);
    expect(
      (
        screen.getByPlaceholderText(
          "Type a name, email or department",
        ) as HTMLInputElement
      ).value,
    ).toBe("");
  });

  it("stops the pending search when the page is left", async () => {
    const { company, unmount } = setup();
    await ready();
    fireEvent.change(
      screen.getByPlaceholderText("Type a name, email or department"),
      { target: { value: "ann" } },
    );
    unmount();
    // The search waits half a second; give it time to fire if it was leaked.
    await new Promise((resolve) => setTimeout(resolve, 800));
    expect(company.getPaginatedUsersByCompany).not.toHaveBeenCalledWith(
      "c1",
      1,
      expect.objectContaining({ search: "ann" }),
    );
  });

  it("filters by status", async () => {
    const { company } = setup();
    await ready();
    fireEvent.click(document.querySelector("#dropdown-basic")!);
    fireEvent.click(
      screen.getByRole("button", { name: "STATUSES.DEACTIVATED" }),
    );
    await waitFor(() =>
      expect(company.getPaginatedUsersByCompany).toHaveBeenLastCalledWith(
        "c1",
        1,
        expect.objectContaining({ is_activated: "deactivated" }),
      ),
    );
  });

  it("cycles a column through ascending, descending and unsorted", async () => {
    const { company } = setup();
    await ready();
    const header = screen.getByText("Email", { selector: "th" });
    const lastOrdering = () =>
      (company.getPaginatedUsersByCompany.mock.lastCall![2] as any).ordering;
    fireEvent.click(header);
    await waitFor(() => expect(lastOrdering()).toBe("email"));
    fireEvent.click(header);
    await waitFor(() => expect(lastOrdering()).toBe("-email"));
    fireEvent.click(header);
    await waitFor(() => expect(lastOrdering()).toBe(""));
    fireEvent.click(screen.getByText("Name", { selector: "th" }));
    fireEvent.click(header);
    await waitFor(() => expect(lastOrdering()).toBe("email"));
  });
});

describe("CompanyDetail paging", () => {
  it("moves between pages", async () => {
    const { company } = setup({ pageCount: 3 });
    await ready();
    fireEvent.click(screen.getAllByText("2")[0]);
    await waitFor(() =>
      expect(company.getPaginatedUsersByCompany).toHaveBeenLastCalledWith(
        "c1",
        2,
        expect.anything(),
      ),
    );
  });

  it("opens the page jump dialog from the ellipsis", async () => {
    setup({ pageCount: 20 });
    await ready();
    fireEvent.click(screen.getAllByText("More")[0]);
    expect(await screen.findByText("Jump to Page")).toBeTruthy();
    fireEvent.change(screen.getByPlaceholderText("Page Number"), {
      target: { value: "999" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Jump" }));
    await waitFor(() => expect(screen.queryByText("Jump to Page")).toBeNull());
  });

  describe("page jump", () => {
    const jump = async (value: string) => {
      const users = Array.from({ length: 200 }, (_, i) => user(i + 1));
      const { company } = setup({ users, pageCount: 20 });
      await screen.findByText("user1@example.test");
      company.getPaginatedUsersByCompany.mockClear();
      fireEvent.click(screen.getAllByText("More")[0]);
      fireEvent.change(await screen.findByPlaceholderText("Page Number"), {
        target: { value },
      });
      fireEvent.click(screen.getByRole("button", { name: "Jump" }));
      await waitFor(() =>
        expect(screen.queryByText("Jump to Page")).toBeNull(),
      );
      return company;
    };
    const lastPageRequested = (company: any) =>
      company.getPaginatedUsersByCompany.mock.lastCall![1];

    it("loads the page the user jumps to", async () => {
      const company = await jump("5");
      await waitFor(() => expect(lastPageRequested(company)).toBe(5));
      expect(company.getPaginatedUsersByCompany).toHaveBeenCalledTimes(1);
    });

    it("stops at the last page when the number is too big", async () => {
      const company = await jump("999");
      await waitFor(() => expect(lastPageRequested(company)).toBe(20));
    });

    it.each(["0", "-4", "", "abc"])("goes to page 1 for %p", async (value) => {
      const company = await jump(value);
      await waitFor(() => expect(lastPageRequested(company)).toBe(1));
    });
  });
});

describe("CompanyDetail csv download", () => {
  it("downloads the file", async () => {
    const { tokens } = setup();
    await ready();
    fetchMock.mockResponseOnce("a,b", { status: 200 });
    fireEvent.click(screen.getByRole("button", { name: "CSV Download" }));
    await waitFor(() =>
      expect(download).toHaveBeenCalledWith(
        expect.anything(),
        "data.csv",
        "text/csv",
      ),
    );
    expect(tokens.refreshToken).toHaveBeenCalled();
    expect(String(fetchMock.mock.calls[0][0])).toContain("/download_csv/c1/");
  });

  it("shows the server status when the download fails", async () => {
    setup();
    await ready();
    fetchMock.mockResponseOnce("no", { status: 403, statusText: "Forbidden" });
    fireEvent.click(screen.getByRole("button", { name: "CSV Download" }));
    expect(await screen.findByText("Forbidden")).toBeTruthy();
    expect(download).not.toHaveBeenCalled();
  });
});
