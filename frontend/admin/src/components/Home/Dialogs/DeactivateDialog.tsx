import { Modal, Button } from "react-bootstrap";
import React from "react";
import { UserProfile } from "_common/services/UserService";

type DeactivationProps = {
  show: boolean;
  selectedUsers: UserProfile[];
  onHide: () => void;
  onDeactivate: () => void;
};

export const DeactivateDialog: React.FunctionComponent<DeactivationProps> = ({
  show,
  selectedUsers,
  onHide,
  onDeactivate,
}) => {
  return (
    <Modal
      show={show}
      onHide={onHide}
      animation={false}
      dialogAs={Modal.Dialog}
    >
      <Modal.Header closeButton={true}>
        <Modal.Title>{window.gettext("Confirm Deactivation")}</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {window.gettext(
          "Are you sure you want to deactivate the selected users?",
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
        <Button variant="primary" onClick={onDeactivate}>
          {window.gettext("Deactivate")}
        </Button>
      </Modal.Footer>
    </Modal>
  );
};
