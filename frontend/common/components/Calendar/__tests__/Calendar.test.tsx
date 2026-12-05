import { fireEvent, render, screen } from "@testing-library/react";
import { Calendar } from "../Calendar";

describe("Calendar", () => {
  it("AC-3 saves the selected date from the open calendar dialog", () => {
    const selectedDate = new Date(2026, 4, 12, 9, 30);
    const onSave = jest.fn();
    const onClose = jest.fn();

    render(
      <Calendar
        show={true}
        selectedDate={selectedDate}
        onSave={onSave}
        onClose={onClose}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "OK" }));

    expect(onSave).toHaveBeenCalledWith(selectedDate);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("AC-3 closes the calendar when the user cancels", () => {
    const onSave = jest.fn();
    const onClose = jest.fn();

    render(<Calendar show={true} onSave={onSave} onClose={onClose} />);

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onSave).not.toHaveBeenCalled();
  });

  it("AC-3 navigates to another month and saves a selected day", () => {
    const onSave = jest.fn();
    render(
      <Calendar
        show={true}
        selectedDate={new Date(2026, 3, 12)}
        onSave={onSave}
        onClose={jest.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /next month/i }));
    fireEvent.click(screen.getByRole("button", { name: /may 20th, 2026/i }));
    fireEvent.click(screen.getByRole("button", { name: "OK" }));

    expect(onSave).toHaveBeenCalledWith(new Date(2026, 4, 20));
  });
});
