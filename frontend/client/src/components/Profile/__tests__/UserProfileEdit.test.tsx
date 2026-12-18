import { act, fireEvent, render, screen } from "@testing-library/react";
import { Provider } from "mobx-react";
import { MemoryRouter } from "react-router-dom";
import UserProfileEdit from "../UserProfileEdit";

jest.mock("../UserProfileEdit.module.scss", () => ({}));

const profile: any = {
  id: 1,
  uuid: "u1",
  email: "bert@example.test",
  employee_id: "E1",
  first_name: "Bert",
  last_name: "Smith",
  first_name_kana: "ばーと",
  last_name_kana: "すみす",
  gender: "M",
  department: "HR",
  job_title: "Lead",
  hiring_date: "2020-04-01",
  birth_date: "1990-01-02",
  memo: "hello",
  company: 7,
  language: "ja",
  active_language: "ja",
  registration_photo_thumbnail2: "http://p/x.png",
};

function setup(p: any = profile, opts: any = {}) {
  const service = {
    updateWithForm: jest.fn().mockResolvedValue({}),
    ...opts,
  };
  const factory = { build: jest.fn().mockReturnValue(service) };
  const tokens = {};
  const onSubmitted = jest.fn();
  const tree = (pr: any) => (
    <Provider tokens={tokens} userServiceFactory={factory}>
      <MemoryRouter>
        <UserProfileEdit profile={pr} onSubmitted={onSubmitted} />
      </MemoryRouter>
    </Provider>
  );
  const utils = render(tree(p));
  return { ...utils, service, onSubmitted, tree };
}

const field = (id: string) => document.getElementById(id) as HTMLInputElement;

describe("UserProfileEdit", () => {
  it("fills the form from the profile and links to the photo page", () => {
    setup();
    expect(field("formGridProfileEmployeeId").value).toBe("E1");
    expect(field("formGridProfileLastName").value).toBe("Smith");
    expect(field("formGridProfileFirstName").value).toBe("Bert");
    expect(field("formGridProfileEmail").value).toBe("bert@example.test");
    expect(field("formGridProfileLanguage").value).toBe("ja");
    expect(field("formGridProfileGender").value).toBe("M");
    expect(field("formGridProfileDepartment").value).toBe("HR");
    expect(field("formGridProfilePosition").value).toBe("Lead");
    expect(field("formGridProfileMemo").value).toBe("hello");
    expect(document.querySelector("a[href='/profile/photo']")).toBeTruthy();
    expect(document.querySelector("img.placeholder")).toBeNull();
  });

  it("falls back to empty fields and a placeholder for null values", () => {
    setup({
      id: 2,
      uuid: "u2",
      email: "a@b.test",
      employee_id: null,
      first_name: null,
      last_name: null,
      first_name_kana: null,
      last_name_kana: null,
      gender: null,
      department: null,
      job_title: null,
      hiring_date: null,
      birth_date: null,
      memo: null,
      company: null,
      language: null,
      registration_photo_thumbnail2: null,
    });
    expect(field("formGridProfileLastName").value).toBe("");
    expect(field("formGridProfileLanguage").value).toBe("");
    expect(document.querySelector("img.placeholder")).toBeTruthy();
  });

  it("hides the kana fields for English and Chinese", () => {
    setup({ ...profile, language: "en" });
    const row = field("formGridProfileLastNameKana").closest(
      ".form-group, div",
    ) as HTMLElement;
    expect(row.style.display || row.parentElement!.style.display).toBe("none");
  });

  it("reloads the form when a new profile arrives", () => {
    const { rerender, tree } = setup();
    rerender(tree({ ...profile, last_name: "Jones" }));
    expect(field("formGridProfileLastName").value).toBe("Jones");
  });

  it("submits the edited values and reports success", async () => {
    const { service, onSubmitted } = setup();
    fireEvent.change(field("formGridProfileLastName"), {
      target: { value: "Jones" },
    });
    fireEvent.change(field("formGridProfileGender"), {
      target: { value: "" },
    });
    await act(async () => {
      fireEvent.click(screen.getByText("Save Profile"));
    });
    expect(service.updateWithForm).toHaveBeenCalledTimes(1);
    const [uuid, form] = service.updateWithForm.mock.calls[0];
    expect(uuid).toBe("u1");
    expect((form as FormData).get("last_name")).toBe("Jones");
    expect((form as FormData).get("gender")).toBeNull();
    expect(onSubmitted).toHaveBeenCalled();
  });

  it("blocks the submit when a required field is empty", async () => {
    const { service, onSubmitted } = setup();
    fireEvent.change(field("formGridProfileLastName"), {
      target: { value: "" },
    });
    await act(async () => {
      fireEvent.click(screen.getByText("Save Profile"));
    });
    expect(service.updateWithForm).not.toHaveBeenCalled();
    expect(onSubmitted).not.toHaveBeenCalled();
    expect(
      document
        .getElementById("userProfileForm")!
        .classList.contains("was-validated"),
    ).toBe(true);
  });

  it("shows the server error, re enables the button, and clears it on edit", async () => {
    const { onSubmitted } = setup(profile, {
      updateWithForm: jest.fn().mockRejectedValue(new Error("save failed")),
    });
    await act(async () => {
      fireEvent.click(screen.getByText("Save Profile"));
    });
    expect(screen.getByText("save failed")).toBeTruthy();
    expect(
      (screen.getByText("Save Profile") as HTMLButtonElement).disabled,
    ).toBe(false);
    expect(onSubmitted).not.toHaveBeenCalled();
    fireEvent.change(field("formGridProfileDepartment"), {
      target: { value: "IT" },
    });
    expect(screen.queryByText("save failed")).toBeNull();
  });

  it("does not submit without a uuid", async () => {
    const { service, onSubmitted } = setup({ ...profile, uuid: "" });
    await act(async () => {
      fireEvent.click(screen.getByText("Save Profile"));
    });
    expect(service.updateWithForm).not.toHaveBeenCalled();
    expect(onSubmitted).not.toHaveBeenCalled();
  });
});
