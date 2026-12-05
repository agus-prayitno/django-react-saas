import { Modal, Button, FormControl } from "react-bootstrap";
import React from "react";
import { observer } from "mobx-react";

type PageJumpDialogProps = {
  show: boolean;
  onHide: () => void;
  onJump: (page: number) => void;
};

@observer
export class PageJumpDialog extends React.Component<PageJumpDialogProps> {
  // FIXME I cannot set the correct type for FormControl, because
  // react-bootstrap team don't really know what are they doing.
  // See react-bootstrap/react-bootstrap#3568, react-bootstrap/react-bootstrap#3583
  pageInput = React.createRef<any>();

  onJump = () => {
    if (!this.pageInput.current) {
      return;
    }
    const input: HTMLInputElement = this.pageInput.current;
    const page = parseInt(input.value, 10);
    input.value = "";

    this.props.onJump(page);
  };

  render() {
    const { show, onHide } = this.props;
    return (
      <Modal
        show={show}
        onHide={onHide}
        animation={false}
        dialogAs={Modal.Dialog}
      >
        <Modal.Header closeButton={true}>
          <Modal.Title>{window.gettext("Jump to Page")}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <FormControl
            ref={this.pageInput}
            placeholder={window.gettext("Page Number")}
          />
        </Modal.Body>
        <Modal.Footer>
          <Button onClick={this.onJump}>{window.gettext("Jump")}</Button>
        </Modal.Footer>
      </Modal>
    );
  }
}
