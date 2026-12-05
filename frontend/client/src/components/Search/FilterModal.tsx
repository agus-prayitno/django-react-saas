import React from "react";
import { Modal, Form, Button } from "react-bootstrap";

interface IPropsType {
  show: boolean;
  items: Array<string | null> | null;
  current: string;
  onChange: (event: React.FormEvent<HTMLFormElement>) => void;
  onClose: () => void;
}

export function FilterModal(props: IPropsType): JSX.Element {
  return (
    <Modal
      show={props.show}
      onHide={props.onClose}
      animation={false}
      dialogAs={Modal.Dialog}
    >
      <Form onSubmit={props.onChange}>
        <Modal.Header closeButton={true}>
          <Modal.Title>{window.gettext("Filter")}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Form.Check
            type="radio"
            label={window.gettext("All")}
            name="department"
            defaultChecked={props.current === ""}
            value={""}
          />
          {props.items &&
            props.items
              .filter((d): d is string => d !== "" && d !== null)
              .map((d) => (
                <Form.Check
                  key={d}
                  type="radio"
                  label={d}
                  name="department"
                  value={d}
                  defaultChecked={props.current === d}
                />
              ))}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="primary" type="submit">
            {window.gettext("Save Changes")}
          </Button>
        </Modal.Footer>
      </Form>
    </Modal>
  );
}
