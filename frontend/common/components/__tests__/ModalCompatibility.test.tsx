import { fireEvent, render, screen } from "@testing-library/react";
import { Modal, Tab, Tabs } from "react-bootstrap";

describe("React 19 modal compatibility", () => {
  it("renders an open modal without relying on findDOMNode transitions", () => {
    render(
      <Modal
        show={true}
        animation={false}
        dialogAs={Modal.Dialog}
        onHide={() => undefined}
      >
        <Modal.Body>Dialog content</Modal.Body>
      </Modal>,
    );

    expect(screen.getByText("Dialog content")).toBeTruthy();
  });

  it("switches tabs without relying on findDOMNode transitions", () => {
    render(
      <Tabs defaultActiveKey="first" transition={false}>
        <Tab eventKey="first" title="First">
          First panel
        </Tab>
        <Tab eventKey="second" title="Second">
          Second panel
        </Tab>
      </Tabs>,
    );

    fireEvent.click(screen.getByRole("tab", { name: "Second" }));

    expect(
      screen.getByRole("tab", { name: "Second" }).getAttribute("aria-selected"),
    ).toBe("true");
    expect(
      screen.getByRole("tab", { name: "First" }).getAttribute("aria-selected"),
    ).toBe("false");
  });
});
