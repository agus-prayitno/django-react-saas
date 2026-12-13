import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import UserDetail, { Gender, Language } from "../UserDetail";

const profile = {
  uuid: "u-1",
  employee_id: "E1",
  first_name: "Ann",
  last_name: "Lee",
  first_name_kana: "あん",
  last_name_kana: "りー",
  gender: "F",
  email: "ann@example.test",
  birth_date: "1990-01-01",
  job_title: "Dev",
  department: "R&D",
  hiring_date: "2020-04-01",
  memo: "note",
  language: "en",
  hr_user: true,
  dashboard_user: true,
};

const setup = (
  params: any = { uuid: "u-1", companyId: "7" },
  svc: any = {},
) => {
  const service = {
    get: jest.fn().mockResolvedValue(profile),
    getProfile: jest
      .fn()
      .mockResolvedValue({ profile: { active_language: "ja" } }),
    updateWithForm: jest.fn().mockResolvedValue(undefined),
    createWithForm: jest.fn().mockResolvedValue(undefined),
    ...svc,
  };
  const history = { goBack: jest.fn(), push: jest.fn() };
  const factory = { build: () => service };
  const view = render(
    <UserDetail
      user={service}
      userServiceFactory={factory as any}
      history={history}
      match={{ params }}
    />,
  );
  return { service, history, view };
};

const submit = () => {
  const button = document.getElementById("submitButton")!;
  return act(async () => {
    fireEvent.click(button);
  });
};

describe("Gender and Language lookups", () => {
  it("finds known keys and falls back to a default", () => {
    expect(Gender.find("F")).toBe(Gender.Female);
    expect(Gender.find("M")).toBe(Gender.Male);
    expect(Gender.find("?")).toBe(Gender.Male);
    expect(Gender.Female.key).toBe("F");
    expect(Language.find("en")).toBe(Language.ENGLISH);
    expect(Language.find("zh")).toBe(Language.CHINESE);
    expect(Language.find("ja")).toBe(Language.JAPANESE);
    expect(Language.find("xx")).toBe(Language.JAPANESE);
  });
});

describe("<UserDetail> editing an existing user", () => {
  beforeEach(() => {
    // jsdom form validity is real here; required fields are filled by the profile.
    window.gettext = (k: string) => k;
  });

  it("loads the profile into the form", async () => {
    const { service } = setup();
    await waitFor(() =>
      expect(
        (document.getElementById("formGridFirstName") as HTMLInputElement)
          .value,
      ).toBe("Ann"),
    );
    expect(service.get).toHaveBeenCalledWith("u-1");
    expect(
      (document.getElementById("formGridEmail") as HTMLInputElement).value,
    ).toBe("ann@example.test");
    expect(
      (document.getElementById("formGridHRUser") as HTMLInputElement).checked,
    ).toBe(true);
    expect(
      (document.getElementById("formGridDashboardUser") as HTMLInputElement)
        .checked,
    ).toBe(true);
  });

  it("updates the user and goes back on save", async () => {
    const { service, history } = setup();
    await waitFor(() =>
      expect(
        (document.getElementById("formGridFirstName") as HTMLInputElement)
          .value,
      ).toBe("Ann"),
    );
    fireEvent.click(document.getElementById("formGridHRUser")!);
    fireEvent.click(document.getElementById("formGridDashboardUser")!);
    await submit();
    await waitFor(() => expect(service.updateWithForm).toHaveBeenCalled());
    const [uuid, form] = service.updateWithForm.mock.calls[0];
    expect(uuid).toBe("u-1");
    expect(form.get("first_name")).toBe("Ann");
    expect(form.get("company")).toBe("7");
    expect(service.createWithForm).not.toHaveBeenCalled();
    expect(history.goBack).toHaveBeenCalled();
  });

  it("shows the error when the update fails and stays on the page", async () => {
    const { history } = setup(undefined, {
      updateWithForm: jest.fn().mockRejectedValue(new Error("boom")),
    });
    await waitFor(() =>
      expect(
        (document.getElementById("formGridFirstName") as HTMLInputElement)
          .value,
      ).toBe("Ann"),
    );
    await submit();
    expect(await screen.findByText("boom")).toBeTruthy();
    expect(history.goBack).not.toHaveBeenCalled();
  });

  it("does not submit an invalid form", async () => {
    const { service } = setup();
    await waitFor(() =>
      expect(
        (document.getElementById("formGridFirstName") as HTMLInputElement)
          .value,
      ).toBe("Ann"),
    );
    fireEvent.change(document.getElementById("formGridFirstName")!, {
      target: { value: "" },
    });
    await submit();
    expect(service.updateWithForm).not.toHaveBeenCalled();
  });

  it("returns to the company page", async () => {
    const { history } = setup();
    await waitFor(() => expect(history.push).not.toHaveBeenCalled());
    fireEvent.click(document.getElementById("backButton")!);
    expect(history.push).toHaveBeenCalledTimes(1);
    expect(history.push.mock.calls[0][0]).toContain("/home/company/show/");
  });

  it("creates a user when no uuid is given", async () => {
    const { service } = setup({ companyId: "7" });
    fireEvent.change(document.getElementById("formGridFirstName")!, {
      target: { value: "Bo" },
    });
    fireEvent.change(document.getElementById("formGridLastName")!, {
      target: { value: "Ng" },
    });
    fireEvent.change(document.getElementById("formGridEmail")!, {
      target: { value: "bo@example.test" },
    });
    await submit();
    await waitFor(() => expect(service.createWithForm).toHaveBeenCalled());
    expect(service.get).not.toHaveBeenCalled();
  });
});

describe("<UserDetail> language and gender menus", () => {
  beforeEach(() => {
    window.gettext = (k: string) => k;
  });

  // Menu items only render once their toggle is open. 0 = language, 1 = gender.
  const pick = (toggle: number, label: string) => {
    fireEvent.click(document.querySelectorAll("#dropdown-basic")[toggle]);
    fireEvent.click(screen.getByText(label));
  };

  it("shows the chosen language and gender and lets the admin change them", async () => {
    setup();
    // The profile is English and Female once loaded.
    const toggles = () =>
      Array.from(document.querySelectorAll("#dropdown-basic")).map(
        (e) => e.textContent,
      );
    await waitFor(() => expect(toggles()).toEqual(["English", "Female"]));

    pick(0, "日本語");
    await waitFor(() => expect(toggles()[0]).toBe("日本語"));

    pick(1, "Male");
    await waitFor(() => expect(toggles()[1]).toBe("Male"));
  });

  it("hides the kana fields for English and Chinese but not Japanese", async () => {
    setup();
    await waitFor(() =>
      expect(
        (document.getElementById("formGridFirstName") as HTMLInputElement)
          .value,
      ).toBe("Ann"),
    );
    const kanaRow = () =>
      document
        .getElementById("formGridHiraganaFirstName")!
        .closest("[style]") as HTMLElement;
    expect(kanaRow().style.display).toBe("none");

    pick(0, "中文");
    await waitFor(() => expect(kanaRow().style.display).toBe("none"));

    pick(0, "日本語");
    await waitFor(() => expect(kanaRow().style.display).toBe("flex"));
  });

  it("sends the selected language and gender when saved", async () => {
    const { service } = setup();
    await waitFor(() =>
      expect(
        (document.getElementById("formGridFirstName") as HTMLInputElement)
          .value,
      ).toBe("Ann"),
    );
    pick(0, "中文");
    pick(1, "Male");
    await submit();
    await waitFor(() => expect(service.updateWithForm).toHaveBeenCalled());
    const form = service.updateWithForm.mock.calls[0][1];
    expect(form.get("language")).toBe("zh");
    expect(form.get("gender")).toBe("M");
  });
});
