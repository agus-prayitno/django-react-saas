import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { Calendar } from "../Calendar";
import { CalendarField } from "../CalendarField";
import { Duration } from "../Duration";
import { DurationField } from "../DurationField";
import { RangeSelector } from "../RangeSelector";
import { TimeSelector } from "../TimeSelector";
import { DatePicker } from "../../DatePicker";
import {
  createLocalDateFromString,
  formatDateToString,
  formatDateToTimeString,
} from "../../../utils/DateUtils";
import { withTypedLink } from "../../../utils/RouteUtils";

beforeAll(() => {
  Element.prototype.scrollTo = jest.fn() as any;
});

describe("RangeSelector", () => {
  const range = [
    { value: 1, text: "one" },
    { value: 2, text: "two" },
  ];

  it("marks the selected value and reports a new choice", () => {
    const onChange = jest.fn();
    render(
      <RangeSelector range={range} selectedValue={1} onChange={onChange} />,
    );
    fireEvent.click(screen.getByText("two"));
    expect(onChange).toHaveBeenCalledWith(2);
    expect(Element.prototype.scrollTo).toHaveBeenCalled();
  });
});

describe("TimeSelector", () => {
  it("reports the hour and the minute as numbers", () => {
    const onChangeHour = jest.fn();
    const onChangeMinute = jest.fn();
    render(
      <TimeSelector
        hour={9}
        minute={5}
        onChangeHour={onChangeHour}
        onChangeMinute={onChangeMinute}
      />,
    );
    fireEvent.click(screen.getByText("13"));
    expect(onChangeHour).toHaveBeenCalledWith(13);
    fireEvent.click(screen.getByText("30"));
    expect(onChangeMinute).toHaveBeenCalledWith(30);
  });
});

describe("Duration", () => {
  it("defaults to 30 minutes and saves the chosen length", () => {
    const onSave = jest.fn();
    render(<Duration show={true} onSave={onSave} onClose={jest.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "OK" }));
    expect(onSave).toHaveBeenLastCalledWith(30);
  });

  it("starts from the given length and can be cancelled", () => {
    const onSave = jest.fn();
    const onClose = jest.fn();
    render(
      <Duration
        show={true}
        selectedDuration={45}
        onSave={onSave}
        onClose={onClose}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "OK" }));
    expect(onSave).toHaveBeenCalledWith(45);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalled();
  });
});

describe("DurationField", () => {
  it("opens the duration dialog and passes the new length up", () => {
    const onChange = jest.fn();
    render(<DurationField length={30} onChange={onChange} />);
    expect(screen.getByText(/30 min/)).toBeTruthy();
    fireEvent.click(screen.getByText(/30 min/));
    fireEvent.click(screen.getByRole("button", { name: "OK" }));
    expect(onChange).toHaveBeenCalledWith(30);
    expect(screen.queryByRole("button", { name: "OK" })).toBeNull();
  });

  it("closes the dialog without saving when cancelled", () => {
    const onChange = jest.fn();
    render(<DurationField length={15} onChange={onChange} />);
    fireEvent.click(screen.getByText(/15 min/));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
  });
});

describe("CalendarField", () => {
  it("opens the calendar and passes the saved date up", () => {
    const onChange = jest.fn();
    const date = new Date(2026, 4, 12, 9, 30);
    render(
      <CalendarField
        date={date}
        onChange={onChange}
        language="en"
        className="x"
      />,
    );
    fireEvent.click(screen.getByText(/2026/));
    fireEvent.click(screen.getByRole("button", { name: "OK" }));
    expect(onChange).toHaveBeenCalledWith(date);
    expect(screen.queryByRole("button", { name: "OK" })).toBeNull();
  });

  it("closes the calendar on cancel", () => {
    const onChange = jest.fn();
    render(<CalendarField date={new Date(2026, 4, 12)} onChange={onChange} />);
    fireEvent.click(screen.getByText(/2026/));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe("Calendar header modes", () => {
  const open = (props: object = {}) => {
    const onSave = jest.fn();
    const date = new Date(2026, 4, 12, 9, 30);
    const view = render(
      <Calendar
        show={true}
        withTime={true}
        selectedDate={date}
        onSave={onSave}
        onClose={jest.fn()}
        language="en"
        {...props}
      />,
    );
    const header = () => document.body.querySelectorAll("[data-active]");
    return { onSave, date, header, ...view };
  };

  it("changes the year from the year list", () => {
    const { onSave, header } = open();
    fireEvent.click(header()[0]);
    fireEvent.click(screen.getByText("2030"));
    fireEvent.click(screen.getByRole("button", { name: "OK" }));
    expect(onSave.mock.calls[0][0].getFullYear()).toBe(2030);
  });

  it("changes the time from the time lists", () => {
    const { onSave, header } = open();
    fireEvent.click(header()[2]);
    fireEvent.click(screen.getByText("14"));
    fireEvent.click(screen.getByText("45"));
    fireEvent.click(screen.getByRole("button", { name: "OK" }));
    const saved: Date = onSave.mock.calls[0][0];
    expect([saved.getHours(), saved.getMinutes()]).toEqual([14, 45]);
  });

  it("returns to the day view and follows a new selected date", () => {
    const { header, rerender } = open();
    fireEvent.click(header()[0]);
    fireEvent.click(header()[1]);
    expect(screen.getByRole("grid")).toBeTruthy();
    rerender(
      <Calendar
        show={true}
        withTime={true}
        selectedDate={new Date(2027, 0, 5)}
        onSave={jest.fn()}
        onClose={jest.fn()}
        language="en"
      />,
    );
    expect(screen.getByText(/January 2027/)).toBeTruthy();
  });

  it("hides the time when it is not needed", () => {
    const { header } = open({ withTime: false });
    expect(header()).toHaveLength(2);
  });
});

describe("DatePicker", () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: new Date(2026, 4, 15) });
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it("reports the day, hour and minute the user picks", () => {
    const updateDay = jest.fn();
    const updateHour = jest.fn();
    const updateMinute = jest.fn();
    render(
      <DatePicker
        selectedDay="2026-05-12"
        selectedHour="09"
        selectedMinute="30"
        updateDay={updateDay}
        updateHour={updateHour}
        updateMinute={updateMinute}
      />,
    );
    const [hour, minute] = screen.getAllByRole("combobox");
    fireEvent.change(hour, { target: { value: "13" } });
    fireEvent.change(minute, { target: { value: "45" } });
    expect(updateHour).toHaveBeenCalledWith("13");
    expect(updateMinute).toHaveBeenCalledWith("45");
    fireEvent.click(screen.getByRole("button", { name: /may 20th, 2026/i }));
    expect(updateDay).toHaveBeenCalledWith("2026-05-20");
  });

  it("ignores an unselect", () => {
    const updateDay = jest.fn();
    render(
      <DatePicker
        selectedDay="2026-05-12"
        selectedHour="09"
        selectedMinute="30"
        updateDay={updateDay}
        updateHour={jest.fn()}
        updateMinute={jest.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /may 12th, 2026/i }));
    expect(updateDay).not.toHaveBeenCalled();
  });
});

describe("date and route helpers", () => {
  it("formats days and times with leading zeros", () => {
    const d = new Date(2026, 0, 5, 7, 3);
    expect(formatDateToString(d)).toBe("2026-01-05");
    expect(formatDateToTimeString(d)).toBe("2026-01-05 07:03");
  });

  it("keeps the utc clock reading for a local date", () => {
    const d = createLocalDateFromString("2026-05-12T09:30:00Z");
    expect([
      d.getFullYear(),
      d.getMonth(),
      d.getDate(),
      d.getHours(),
      d.getMinutes(),
    ]).toEqual([2026, 4, 12, 9, 30]);
  });

  it("builds a typed link", () => {
    const Link = withTypedLink<{ from: string }>();
    render(
      <MemoryRouter>
        <Link to={{ pathname: "/a", state: { from: "x" } }} className="c">
          go
        </Link>
      </MemoryRouter>,
    );
    expect(screen.getByText("go").getAttribute("href")).toBe("/a");
  });
});
