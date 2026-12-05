import { fireEvent, render, screen } from "@testing-library/react";
import { DeleteDialog } from "../Dialogs/DeleteDialog";

describe("DeleteDialog", () => {
  it("shows the selected user and closes when dismissed", () => {
    const onHide = jest.fn();
    const onDelete = jest.fn();

    render(
      <DeleteDialog
        show={true}
        selectedUsers={[
          { uuid: "user-1", email: "person@example.test" } as any,
        ]}
        onHide={onHide}
        onDelete={onDelete}
      />,
    );

    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByText("person@example.test")).toBeTruthy();

    fireEvent.click(screen.getAllByRole("button", { name: "Close" })[1]);

    expect(onHide).toHaveBeenCalledTimes(1);
    expect(onDelete).not.toHaveBeenCalled();
  });
});
