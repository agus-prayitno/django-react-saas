import { render, screen, waitFor } from "@testing-library/react";
import { Provider } from "mobx-react";

import { UserProfileDetail } from "../UserProfileDetail";

jest.mock("../UserProfileEdit.module.scss", () => ({}));

const profile: any = {
  id: 1,
  uuid: "u1",
  email: "bert@example.test",
  employee_id: "E100",
  first_name: "Bert",
  last_name: "Smith",
  first_name_kana: "ばーと",
  last_name_kana: "すみす",
  gender: "M",
  department: "Human Resources",
  job_title: "Lead",
  hiring_date: "2020-04-01",
  birth_date: "1990-01-02",
  memo: "likes tea",
  registration_photo_thumbnail2: "http://photos.test/bert.png",
};

function setup(
  user: any = profile,
  props: { className?: string; uuid?: string } = {},
) {
  const service = { get: jest.fn().mockResolvedValue(user) };
  const utils = render(
    <Provider user={service}>
      <UserProfileDetail uuid={props.uuid ?? "u1"} {...props} />
    </Provider>,
  );
  return { ...utils, service };
}

describe("UserProfileDetail", () => {
  it("shows a loading spinner until the profile arrives", async () => {
    let resolve: (v: any) => void = () => undefined;
    const service = {
      get: jest.fn(() => new Promise((r) => (resolve = r))),
    };

    const { container } = render(
      <Provider user={service}>
        <UserProfileDetail uuid="u1" />
      </Provider>,
    );

    expect(container.querySelector("img")).not.toBeNull();
    expect(screen.queryByText("Employee ID")).toBeNull();

    resolve(profile);
    expect(await screen.findByText("Employee ID")).not.toBeNull();
  });

  it("loads the profile for the uuid it was given", async () => {
    const { service } = setup(profile, { uuid: "abc-123" });

    await screen.findByText("Employee ID");

    expect(service.get).toHaveBeenCalledTimes(1);
    expect(service.get).toHaveBeenCalledWith("abc-123");
  });

  it("shows every profile field next to its label", async () => {
    setup();

    await screen.findByText("Employee ID");

    const expected: Array<[string, string]> = [
      ["Employee ID", "E100"],
      ["Last Name", "Smith"],
      ["First Name", "Bert"],
      ["Last Name (Kana)", "すみす"],
      ["First Name (Kana)", "ばーと"],
      ["Email", "bert@example.test"],
      ["Gender", "Male"],
      ["Department", "Human Resources"],
      ["Job title", "Lead"],
      ["Date joined", "2020-04-01"],
      ["Date of birth", "1990-01-02"],
      ["Memo", "likes tea"],
    ];
    for (const [title, value] of expected) {
      const row = screen.getByText(title).parentElement!;
      expect(row.textContent).toContain(value);
    }
  });

  it("shows the translated gender, and a fallback when none is set", async () => {
    setup({ ...profile, gender: "F" });
    expect(
      (await screen.findByText("Gender")).parentElement!.textContent,
    ).toContain("Female");
  });

  it("shows 'Not selected' for an unknown gender", async () => {
    setup({ ...profile, gender: "" });
    expect(
      (await screen.findByText("Gender")).parentElement!.textContent,
    ).toContain("Not selected");
  });

  it("shows the registration photo when there is one", async () => {
    const { container } = setup();

    await screen.findByText("Employee ID");

    const img = container.querySelector(
      "img[src='http://photos.test/bert.png']",
    );
    expect(img).not.toBeNull();
    expect(container.querySelector("img.placeholder")).toBeNull();
  });

  it("falls back to the placeholder photo when there is none", async () => {
    const { container } = setup({
      ...profile,
      registration_photo_thumbnail2: null,
    });

    await screen.findByText("Employee ID");

    expect(container.querySelector("img.placeholder")).not.toBeNull();
  });

  it("adds the className prop to the outer container", async () => {
    const { container } = setup(profile, { className: "my-extra" });

    await waitFor(() =>
      expect(container.querySelector(".my-extra")).not.toBeNull(),
    );
  });
});
