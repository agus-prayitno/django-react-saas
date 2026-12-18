import { fireEvent, render, screen } from "@testing-library/react";
import { SearchCard } from "../SearchCard";
import { UserProfile } from "_common/services/UserService";

describe("Search", () => {
  const profile: UserProfile = {
    birth_date: "2002-05-22",
    company: 1,
    date_joined: new Date("2015-05-23"),
    department: "IT",
    email: "ts@python.com",
    employee_id: "123456",
    first_name: "Typescript",
    first_name_kana: "Typescript",
    gender: "F",
    groups: [],
    hiring_date: "2014-05-23",
    id: 39,
    is_active: true,
    is_staff: false,
    is_superuser: false,
    job_title: "Code monkey",
    last_name: "Python",
    last_name_kana: "Python",
    memo: "",
    user_permissions: [],
    username: "ts@python.com",
    uuid: "uuid",
  };

  const mockOnCancel = jest.fn<(id: number, event: unknown) => void, any[]>(
    (id, event) => id,
  );

  const mockOnInvite = jest.fn<(id: number, event: unknown) => void, any[]>(
    (id, event) => id,
  );

  beforeEach(() => {
    jest.useFakeTimers();
    mockOnInvite.mockClear(); // Clear called data
  });

  it("renders without crashing", () => {
    render(
      <SearchCard
        profile={profile}
        disabled={false}
        onInvite={mockOnInvite}
        onCancel={mockOnCancel}
      />,
    );
    expect(screen.getByRole("button")).toBeTruthy();
  });

  it("requests invite when invite button is clicked", async () => {
    render(
      <SearchCard
        profile={profile}
        disabled={false}
        onInvite={mockOnInvite}
        onCancel={mockOnCancel}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Invite" }));

    expect(mockOnInvite).toHaveReturnedWith(profile.id);
  });

  it("does not request invite when already approved", async () => {
    render(
      <SearchCard
        profile={profile}
        disabled={true}
        onInvite={mockOnInvite}
        onCancel={mockOnCancel}
      />,
    );
    fireEvent.click(screen.getByRole("button"));

    expect(mockOnInvite).not.toHaveBeenCalled();
  });
});
