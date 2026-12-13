import { fireEvent, render, screen } from "@testing-library/react";
import { EditSession } from "../EditSession";

jest.mock("../EditSession.module.scss", () => ({
  current: "current",
  inactiveButton: "inactiveButton",
  trash: "trash",
}));
jest.mock("_common/components/Calendar/CalendarField", () => ({
  CalendarField: (p: any) => (
    <button onClick={() => p.onChange(new Date(2026, 1, 3, 14, 30))}>
      calendar {p.date.getFullYear()}
    </button>
  ),
}));
jest.mock("_common/components/Calendar/DurationField", () => ({
  DurationField: (p: any) => (
    <button onClick={() => p.onChange(90)}>duration {p.length}</button>
  ),
}));
jest.mock("../RatingStars", () => ({
  RatingStars: (p: any) => (
    <button onClick={() => p.onChangeRating(5)}>stars {p.rating}</button>
  ),
}));
jest.mock("../MemoEditor", () => ({
  MemoEditor: (p: any) => (
    <button onClick={() => p.onChange("new memo")}>
      memo {p.initialValue} suggestions={String(p.showSuggestionButton)}
    </button>
  ),
}));

const rating = {
  uuid: "r1",
  date: "2026-01-01T10:00:00",
  length: 30,
  subordinate_rating: 3,
};

function setup(props: any = {}) {
  const handlers = {
    onRate: jest.fn(),
    onMemo: jest.fn(),
    onRated: jest.fn(),
    onRemoveRating: jest.fn(),
  };
  const utils = render(
    <EditSession
      profile={{ uuid: "u1" } as any}
      sessionId="r1"
      isManager={true}
      rating={rating}
      sessionNumber={2}
      sessionMemo="old memo"
      sessionMemoLastSaved={0}
      language="en"
      {...handlers}
      {...props}
    />,
  );
  return { ...utils, ...handlers };
}

describe("EditSession", () => {
  it.each([
    [
      "profile and rating are both missing",
      { profile: undefined, rating: undefined },
    ],
    ["only the rating is missing", { rating: undefined }],
    ["only the profile is missing", { profile: undefined }],
  ])("shows a loading screen when %s", (_name, props) => {
    setup(props);
    expect(screen.queryByText("calendar 2026")).toBeNull();
    expect(screen.queryByText(/old memo/)).toBeNull();
  });

  it("renders the session number and the memo", () => {
    setup();
    expect(screen.getByText("2")).toBeTruthy();
    expect(screen.getByText(/old memo/)).toBeTruthy();
  });

  it("marks the number as current while unrated", () => {
    const { container } = setup({
      rating: { ...rating, subordinate_rating: 0 },
    });
    expect(container.querySelector("nav span")!.className).toContain("current");
  });

  it("does not mark the number as current once rated", () => {
    const { container } = setup();
    expect(container.querySelector("nav span")!.className).not.toContain(
      "current",
    );
  });

  it("saves a changed date, duration and rating through onRate", () => {
    const { onRate } = setup();
    fireEvent.click(screen.getByText("calendar 2026"));
    expect(onRate).toHaveBeenLastCalledWith(
      expect.objectContaining({
        uuid: "r1",
        date: expect.stringContaining("14:30"),
      }),
    );
    fireEvent.click(screen.getByText("duration 30"));
    expect(onRate).toHaveBeenLastCalledWith(
      expect.objectContaining({ length: 90 }),
    );
    fireEvent.click(screen.getByText("stars 3"));
    expect(onRate).toHaveBeenLastCalledWith(
      expect.objectContaining({ subordinate_rating: 5 }),
    );
  });

  it("saves the memo against the session uuid", () => {
    const { onMemo } = setup();
    fireEvent.click(screen.getByText(/old memo/));
    expect(onMemo).toHaveBeenCalledWith({ memo: "new memo", session: "r1" });
  });

  it("hides stars for employees and offers suggestions to them", () => {
    setup({ isManager: false });
    expect(screen.queryByText(/stars/)).toBeNull();
    expect(screen.getByText(/suggestions=true/)).toBeTruthy();
  });

  it("wires the previous, next and remove buttons", () => {
    const onPrevious = jest.fn();
    const onNext = jest.fn();
    const { onRemoveRating, container } = setup({ onPrevious, onNext });
    const buttons = container.querySelectorAll("nav button");
    fireEvent.click(buttons[0]);
    fireEvent.click(buttons[1]);
    fireEvent.click(buttons[2]);
    expect(onPrevious).toHaveBeenCalledTimes(1);
    expect(onNext).toHaveBeenCalledTimes(1);
    expect(onRemoveRating).toHaveBeenCalledTimes(1);
  });

  it("renders inactive buttons without previous and next", () => {
    const { container } = setup();
    const buttons = container.querySelectorAll("nav button");
    expect(buttons).toHaveLength(3);
    expect(buttons[0].className).toContain("inactiveButton");
    expect(buttons[1].className).toContain("inactiveButton");
    expect(buttons[2].className).not.toContain("inactiveButton");
  });
});
