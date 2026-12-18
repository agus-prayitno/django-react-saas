import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { InvitationCard } from "../Profile/InvitationCard";
import { SessionCard } from "../Profile/SessionCard";
import SessionList from "../Session/SessionList";
import { SessionCardSmall } from "../Session/SessionCardSmall";
import { SearchCard } from "../Dashboard/SearchCard";
import { UserDashboardView } from "../Dashboard/UserDashboardView";
import {
  DesktopNavigationBar,
  BackButton,
} from "../Screen/DesktopNavigationBar";

jest.mock("../Dashboard/StatisticView", () => ({
  StatisticView: () => <div>statistics</div>,
}));

const profile = (over: object = {}): any => ({
  id: 5,
  uuid: "p5",
  first_name: "Ann",
  last_name: "Lee",
  department: "Eng",
  job_title: "Dev",
  email: "ann@example.test",
  employee_id: "E5",
  ...over,
});

describe("InvitationCard", () => {
  const mount = (p: any, large?: boolean) => {
    const handlers = {
      onAccept: jest.fn(),
      onReject: jest.fn(),
      onResend: jest.fn(),
    };
    render(<InvitationCard profile={p} large={large} {...handlers} />);
    return handlers;
  };

  it("lets the user answer an invitation someone else sent", () => {
    const h = mount(profile({ requester_id: 5 }));
    fireEvent.click(screen.getByRole("button", { name: "Yes" }));
    fireEvent.click(screen.getByRole("button", { name: "No" }));
    expect(h.onAccept.mock.calls[0][0]).toBe(5);
    expect(h.onReject.mock.calls[0][0]).toBe(5);
  });

  it("lets the user cancel or resend an invitation they sent", () => {
    const h = mount(profile({ requester_id: 9 }));
    fireEvent.click(screen.getByRole("button", { name: "INVITATION_CANCEL" }));
    fireEvent.click(screen.getByRole("button", { name: "INVITATION_RESEND" }));
    expect(h.onReject).toHaveBeenCalled();
    expect(h.onResend.mock.calls[0][0]).toBe(5);
  });

  it("shows the sent buttons on a large card too", () => {
    mount(profile({ requester_id: 9 }), true);
    expect(screen.getAllByRole("button")).toHaveLength(2);
    expect(screen.getByText("INVITATION_NOT_YET_APPROVED")).toBeTruthy();
  });

  it("does not show buttons twice for a large received invitation", () => {
    mount(profile({ requester_id: 5 }), true);
    expect(screen.getAllByRole("button")).toHaveLength(2);
  });
});

describe("SessionCardSmall and SessionList", () => {
  const rating = (n: number, stars: number) => ({
    uuid: `s${n}`,
    date: `2026-0${n}-15T10:30:00`,
    length: 30,
    subordinate_rating: stars,
  });

  it("shows the date, length and filled stars", () => {
    const onClick = jest.fn();
    const { container } = render(
      <SessionCardSmall
        rating={rating(3, 4) as any}
        sessionNumber={2}
        language="en"
        onClick={onClick}
      />,
    );
    expect(screen.getByText("2")).toBeTruthy();
    expect(screen.getByText(/03\.15/)).toBeTruthy();
    expect(screen.getByText(/10:30/)).toBeTruthy();
    expect(container.querySelectorAll('[data-rating="true"]')).toHaveLength(8);
    fireEvent.click(screen.getByText("2"));
    expect(onClick).toHaveBeenCalled();
  });

  it("shows an empty message when there are no sessions", () => {
    const props = {
      uuid: "u",
      isManager: true,
      userProfile: profile(),
      onViewSession: jest.fn(),
    };
    const view = render(<SessionList {...props} />);
    expect(screen.getByText("NO_SESSION")).toBeTruthy();
    view.unmount();
    render(<SessionList {...props} ratings={{ sessions: [] }} />);
    expect(screen.getByText("NO_SESSION")).toBeTruthy();
  });

  it("lists sessions newest first and opens one", () => {
    const onViewSession = jest.fn();
    render(
      <SessionList
        uuid="u1"
        isManager={false}
        userProfile={profile()}
        ratings={{
          sessions: [rating(1, 1), rating(3, 3), rating(2, 2)] as any,
        }}
        onViewSession={onViewSession}
      />,
    );
    const numbers = screen.getAllByText(/^[123]$/).map((n) => n.textContent);
    expect(numbers).toEqual(["3", "2", "1"]);
    fireEvent.click(screen.getByText("3"));
    expect(onViewSession).toHaveBeenCalledWith("u1", "s3", false);
  });
});

describe("SessionCard", () => {
  const mount = (over: object = {}) => {
    const handlers = {
      onChangeDate: jest.fn(),
      onChangeDuration: jest.fn(),
      onChangeRating: jest.fn(),
      onRate: jest.fn(),
      onRemove: jest.fn(),
    };
    const props: any = {
      profile: profile(),
      sessionNumber: 3,
      editing: false,
      rating: { date: "2026-05-12 09:30", length: 30, subordinate_rating: 3 },
      hideRating: false,
      isManager: true,
      isDesktop: false,
      language: "en",
      ...handlers,
      ...over,
    };
    render(<SessionCard {...props} />);
    return handlers;
  };

  it("lets a subordinate rate a new session", () => {
    const h = mount();
    expect(screen.getByText(/Ann/)).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button")[3]);
    expect(h.onChangeRating).toHaveBeenCalledWith(4);
    fireEvent.click(screen.getByRole("button", { name: /Rate this session/ }));
    expect(h.onRate).toHaveBeenCalled();
  });

  it("asks for a rating before it can be saved", () => {
    mount({
      rating: { date: "2026-05-12 09:30", length: 30, subordinate_rating: 0 },
    });
    const button = screen.getByRole("button", {
      name: /Please select a rating/,
    }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
  });

  it("offers delete and rate when editing a rated session on desktop", () => {
    const h = mount({ editing: true, isDesktop: true, isManager: false });
    fireEvent.click(screen.getByRole("button", { name: /Delete/ }));
    fireEvent.click(screen.getByRole("button", { name: /Rate$/ }));
    expect(h.onRemove).toHaveBeenCalled();
    expect(h.onRate).toHaveBeenCalled();
    expect(screen.queryByText(/Ann/)).toBeNull();
  });

  it("hides the rating for managers and offers save buttons", () => {
    const h = mount({ hideRating: true });
    expect(screen.queryByText("How would you rate this session?")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Save this session/ }));
    expect(h.onRate).toHaveBeenCalled();
  });

  it("offers delete and save when a manager edits a session", () => {
    const h = mount({ hideRating: true, editing: true });
    fireEvent.click(screen.getByRole("button", { name: /Delete/ }));
    fireEvent.click(screen.getByRole("button", { name: /^Save$/ }));
    expect(h.onRemove).toHaveBeenCalled();
    expect(h.onRate).toHaveBeenCalled();
  });

  it("changes the duration from the duration field", () => {
    const h = mount();
    fireEvent.click(screen.getByText(/30 min/));
    fireEvent.click(screen.getByRole("button", { name: "OK" }));
    expect(h.onChangeDuration).toHaveBeenCalledWith(30);
  });
});

describe("dashboard pieces", () => {
  it("opens the dashboard from the search card", () => {
    const openDashboard = jest.fn();
    const Card: any = SearchCard;
    render(
      <Card
        profile={profile()}
        openDashboard={openDashboard}
        className="x"
        onPhotoClick={jest.fn()}
      />,
    );
    fireEvent.click(screen.getAllByRole("button")[0]);
    expect(openDashboard).toHaveBeenCalled();
    fireEvent.click(document.querySelector("img")!);
  });

  it("shows the user dashboard in a closable dialog", () => {
    const onClose = jest.fn();
    render(
      <UserDashboardView show={true} fetchData={jest.fn()} onClose={onClose} />,
    );
    expect(screen.getByText("statistics")).toBeTruthy();
    fireEvent.click(document.querySelector("a")!);
    expect(onClose).toHaveBeenCalled();
  });
});

describe("DesktopNavigationBar", () => {
  const mount = (over: object = {}) =>
    render(
      <MemoryRouter initialEntries={["/home"]}>
        <DesktopNavigationBar
          logout={jest.fn()}
          editProfile={jest.fn()}
          currentLocation="/home"
          {...over}
        />
      </MemoryRouter>,
    );

  it("shows the main links, plus the dashboard link when it is available", () => {
    const view = mount();
    expect(screen.getByText("Home")).toBeTruthy();
    expect(screen.queryByText("Dashboard")).toBeNull();
    view.unmount();
    mount({ viewDashboard: jest.fn() });
    expect(screen.getByText("Dashboard")).toBeTruthy();
  });

  it("carries the signed in marker the e2e smoke test looks for, once", () => {
    mount();
    expect(screen.getAllByTestId("signed-in-marker")).toHaveLength(1);
  });

  it("keeps the signed in marker on pages that show a title or a back button", () => {
    const view = mount({ currentLocation: "/profile/edit", titleText: "Edit" });
    expect(screen.getAllByTestId("signed-in-marker")).toHaveLength(1);
    view.unmount();
    mount({ goBack: jest.fn() });
    expect(screen.getAllByTestId("signed-in-marker")).toHaveLength(1);
  });

  it("shows the page title on other pages", () => {
    mount({ currentLocation: "/profile/edit", titleText: "Edit profile" });
    expect(screen.getByText("Edit profile")).toBeTruthy();
  });

  it("shows a back button instead of the links when it can go back", () => {
    const goBack = jest.fn();
    mount({ goBack });
    fireEvent.click(screen.getByRole("button", { name: /BACK/ }));
    expect(goBack).toHaveBeenCalled();
    expect(screen.queryByText("Home")).toBeNull();
  });

  it("renders a stand alone back button", () => {
    const goBack = jest.fn();
    render(<BackButton goBack={goBack} />);
    fireEvent.click(screen.getByRole("button"));
    expect(goBack).toHaveBeenCalled();
  });
});
