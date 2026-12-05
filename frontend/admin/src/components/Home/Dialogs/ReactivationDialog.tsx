import { Modal, Button } from "react-bootstrap";
import React from "react";
import { UserProfile } from "_common/services/UserService";

type ReactivationProps = {
  show: boolean;
  selectedUsers: UserProfile[];
  onHide: () => void;
  onReactivate: () => void;
};

export const ReactivationDialog: React.FunctionComponent<ReactivationProps> = ({
  show,
  selectedUsers,
  onHide,
  onReactivate,
}) => {
  return (
    <Modal
      show={show}
      onHide={onHide}
      animation={false}
      dialogAs={Modal.Dialog}
    >
      <Modal.Header closeButton={true}>
        <Modal.Title>
          {window.gettext("Confirm Resending Activation Mail")}
        </Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {window.gettext(
          "Are you sure you want to resend the activation mail to the selected users?",
        )}
        <br />
        {selectedUsers.map((user) => {
          return <div key={user.uuid}>{user.email}</div>;
        })}
      </Modal.Body>
      <Modal.Footer>
        <Button variant="secondary" onClick={onHide}>
          {window.gettext("Close")}
        </Button>
        <Button variant="primary" onClick={onReactivate}>
          {window.gettext("Resend")}
        </Button>
      </Modal.Footer>
    </Modal>
  );
};
