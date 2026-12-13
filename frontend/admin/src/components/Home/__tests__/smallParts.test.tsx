import { fireEvent, render, screen } from "@testing-library/react";
import { Provider } from "mobx-react";
import { MemoryRouter } from "react-router-dom";
import CompanyList from "../CompanyList";
import { SelectAllCheckbox } from "../SelectAllCheckbox";
import { ActivationDialog, Activation } from "../Dialogs/ActivationDialog";

describe("SelectAllCheckbox", () => {
  const props = (over: object = {}) => ({
    full: false,
    empty: true,
    selectAll: jest.fn(),
    deselectAll: jest.fn(),
    ...over,
  });

  it("selects and deselects everything from the checkbox", () => {
    const p = props();
    render(<SelectAllCheckbox {...p} />);
    const box = screen.getByRole("checkbox") as HTMLInputElement;
    fireEvent.click(box);
    expect(p.selectAll).toHaveBeenCalled();
    fireEvent.click(box);
    expect(p.deselectAll).toHaveBeenCalled();
  });

  it("shows the half state, the full state and the empty state", () => {
    const p = props();
    const { rerender } = render(<SelectAllCheckbox {...p} />);
    const box = screen.getByRole("checkbox") as HTMLInputElement;
    expect([box.checked, box.indeterminate]).toEqual([false, false]);
    rerender(<SelectAllCheckbox {...p} empty={false} full={false} />);
    expect(box.indeterminate).toBe(true);
    rerender(<SelectAllCheckbox {...p} empty={false} full={true} />);
    expect([box.checked, box.indeterminate]).toEqual([true, false]);
    rerender(<SelectAllCheckbox {...p} empty={true} full={false} />);
    expect(box.checked).toBe(false);
  });
});

describe("CompanyList", () => {
  it("lists companies and opens the create page", async () => {
    const getCompanies = jest.fn().mockResolvedValue([
      {
        uuid: "c1",
        name: "Acme",
        volume: 10,
        from_date: "2026-01-01",
        to_date: "2027-01-01",
      },
    ]);
    const history = { push: jest.fn() };
    render(
      <Provider service={{ company: { getCompanies } }}>
        <MemoryRouter>
          <CompanyList history={history} />
        </MemoryRouter>
      </Provider>,
    );
    expect(await screen.findByText("Acme")).toBeTruthy();
    expect(screen.getByText(/2026-01-01 - 2027-01-01/)).toBeTruthy();
    expect(document.querySelector("a")!.getAttribute("href")).toBe(
      "/home/company/show/c1",
    );
    fireEvent.click(screen.getByRole("button", { name: "Create company" }));
    expect(history.push).toHaveBeenCalledWith("/home/company/create");
  });
});

describe("ActivationDialog", () => {
  const users: any[] = [
    { uuid: "1", email: "a@example.test" },
    { uuid: "2", email: "b@example.test" },
  ];

  it("activates immediately by default", () => {
    const onActivate = jest.fn();
    render(
      <ActivationDialog
        show={true}
        selectedUsers={users}
        onHide={jest.fn()}
        onActivate={onActivate}
      />,
    );
    expect(screen.getByText("a@example.test")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Activate" }));
    expect(onActivate.mock.calls[0][0].activationTime).toBe(
      Activation.IMMEDIATELY,
    );
  });

  it("lets the user schedule the activation with the date picker", () => {
    const onActivate = jest.fn();
    const onHide = jest.fn();
    render(
      <ActivationDialog
        show={true}
        selectedUsers={users}
        onHide={onHide}
        onActivate={onActivate}
      />,
    );
    const [immediately, later] = screen.getAllByRole("radio");
    fireEvent.click(later);
    const [hour, minute] = screen.getAllByRole("combobox");
    fireEvent.change(hour, { target: { value: "07" } });
    fireEvent.change(minute, { target: { value: "15" } });
    fireEvent.click(screen.getByRole("button", { name: "Activate" }));
    const data = onActivate.mock.calls[0][0];
    expect([
      data.activationTime,
      data.activationHour,
      data.activationMinute,
    ]).toEqual(["later", "07", "15"]);
    fireEvent.click(immediately);
    expect(screen.queryAllByRole("combobox")).toHaveLength(0);
    fireEvent.click(screen.getAllByRole("button", { name: "Close" })[1]);
    expect(onHide).toHaveBeenCalled();
  });

  it("updates the picked day", () => {
    const onActivate = jest.fn();
    render(
      <ActivationDialog
        show={true}
        selectedUsers={users}
        onHide={jest.fn()}
        onActivate={onActivate}
      />,
    );
    fireEvent.click(screen.getAllByRole("radio")[1]);
    const day = screen.getAllByRole("button", { name: /\d{4}$/ })[3];
    fireEvent.click(day);
    fireEvent.click(screen.getByRole("button", { name: "Activate" }));
    expect(onActivate.mock.calls[0][0].activationDay).toMatch(
      /^\d{4}-\d{2}-\d{2}$/,
    );
  });
});
