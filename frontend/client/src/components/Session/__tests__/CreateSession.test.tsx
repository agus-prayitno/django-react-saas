import { act, fireEvent, render, screen } from "@testing-library/react";
import { CreateSession } from "../CreateSession";

let card: any;
jest.mock("../../Profile/SessionCard", () => ({
  SessionCard: (p: any) => {
    card = p;
    return (
      <div>
        <span data-testid="rating">{JSON.stringify(p.rating)}</span>
        <span data-testid="editing">{String(p.editing)}</span>
        <button onClick={p.onRate}>rate</button>
        <button onClick={p.onRemove}>remove</button>
      </div>
    );
  },
}));

const profile = { uuid: "u1", first_name: "Ann" } as any;

function setup(props: any = {}) {
  const handlers = {
    onRate: jest.fn(),
    onRated: jest.fn(),
    onRemoveRating: jest.fn(),
  };
  const utils = render(
    <CreateSession
      profile={profile}
      sessionId={undefined}
      isManager={true}
      isDesktop={true}
      sessionNumber={3}
      {...handlers}
      {...props}
    />,
  );
  return { ...utils, ...handlers };
}

const current = () => JSON.parse(screen.getByTestId("rating").textContent!);

describe("CreateSession", () => {
  afterEach(() => jest.useRealTimers());

  it("shows a loading screen without a profile", () => {
    const { container } = setup({ profile: undefined });
    expect(screen.queryByTestId("rating")).toBeNull();
    expect(container.firstChild).toBeTruthy();
  });

  it("starts from a 30 minute default rounded up to five minutes", () => {
    jest.useFakeTimers().setSystemTime(new Date(2026, 5, 1, 10, 56));
    setup();
    expect(current().length).toBe(30);
    expect(current().subordinate_rating).toBe(0);
    expect(current().date).toContain("11:00");
    expect(screen.getByTestId("editing").textContent).toBe("false");
  });

  it("keeps a minute that is already on a five minute mark", () => {
    jest.useFakeTimers().setSystemTime(new Date(2026, 5, 1, 10, 55));
    setup();
    expect(current().date).toContain("10:55");
  });

  it("uses the rating it is given and marks the card as editing", () => {
    const rating = { date: "2026-01-01", length: 45, subordinate_rating: 4 };
    setup({ rating, sessionId: "s1" });
    expect(current()).toEqual(rating);
    expect(screen.getByTestId("editing").textContent).toBe("true");
  });

  it("changes duration, date and rating, and toggles the same star off", () => {
    setup();
    act(() => {
      card.onChangeDuration(60);
    });
    expect(card.rating.length).toBe(60);
    act(() => {
      card.onChangeDate(new Date(2026, 0, 2, 9, 5));
    });
    expect(card.rating.date).toContain("09:05");
    act(() => {
      card.onChangeRating(4);
    });
    expect(card.rating.subordinate_rating).toBe(4);
    act(() => {
      card.onChangeRating(4);
    });
    expect(card.rating.subordinate_rating).toBe(0);
  });

  it("sends the rating, confirms, then resets for a new session", () => {
    const { onRate, onRated } = setup();
    act(() => {
      card.onChangeDuration(15);
    });
    fireEvent.click(screen.getByText("rate"));
    expect(onRate).toHaveBeenCalledWith(
      expect.objectContaining({ length: 15 }),
    );
    expect(screen.getByText("Your session has been saved")).toBeTruthy();
    fireEvent.click(screen.getByText("OK"));
    expect(onRated).toHaveBeenCalledTimes(1);
    expect(card.rating.length).toBe(30);
  });

  it("keeps the edits after confirming an update", () => {
    const { onRated } = setup({
      sessionId: "s1",
      rating: { date: "d", length: 45, subordinate_rating: 2 },
    });
    fireEvent.click(screen.getByText("rate"));
    expect(screen.getByText("Your session has been updated")).toBeTruthy();
    fireEvent.click(screen.getByText("OK"));
    expect(onRated).toHaveBeenCalledTimes(1);
    expect(card.rating.length).toBe(45);
  });

  it("asks before removing, and can cancel", () => {
    const { onRemoveRating } = setup({ sessionId: "s1" });
    fireEvent.click(screen.getByText("remove"));
    expect(
      screen.getByText("Are you sure you want to remove the session?"),
    ).toBeTruthy();
    fireEvent.click(screen.getByText("No"));
    expect(onRemoveRating).not.toHaveBeenCalled();
    expect(
      screen.queryByText("Are you sure you want to remove the session?"),
    ).toBeNull();
  });

  it("removes the session after confirming", async () => {
    const { onRemoveRating } = setup({ sessionId: "s1" });
    fireEvent.click(screen.getByText("remove"));
    await act(async () => {
      fireEvent.click(screen.getByText("Yes"));
    });
    expect(onRemoveRating).toHaveBeenCalledTimes(1);
  });
});
