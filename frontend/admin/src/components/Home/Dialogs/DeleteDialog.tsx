import { Modal, Button } from "react-bootstrap";
import React from "react";
import { UserProfile } from "_common/services/UserService";

type DeleteProps = {
  show: boolean;
  selectedUsers: UserProfile[];
  onHide: () => void;
  onDelete: () => void;
};

export const DeleteDialog: React.FunctionComponent<DeleteProps> = ({
  show,
  selectedUsers,
  onHide,
  onDelete,
}) => {
  return (
    <Modal
      show={show}
      onHide={onHide}
      animation={false}
      dialogAs={Modal.Dialog}
    >
      <Modal.Header closeButton={true}>
        <Modal.Title>{window.gettext("Confirm deleting")}</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {window.gettext("Are you sure you want to delete the selected users?")}
        <br />
        {selectedUsers.map((user) => {
          return <div key={user.uuid}>{user.email}</div>;
        })}
      </Modal.Body>
      <Modal.Footer>
        <Button variant="secondary" onClick={onHide}>
          {window.gettext("Close")}
        </Button>
        <Button variant="primary" onClick={onDelete}>
          {window.gettext("Delete")}
        </Button>
      </Modal.Footer>
    </Modal>
  );
};
