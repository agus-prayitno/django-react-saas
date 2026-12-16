import { makeObservable, observable, action } from "mobx";
import { observer } from "mobx-react";
import { Component } from "react";
import { Button, Modal } from "react-bootstrap";
import style from "./Duration.module.scss";
import { RangeSelector } from "./RangeSelector";

const MINUTES = [
  5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95,
  100, 105, 110, 115, 120,
];

@observer
export class Duration extends Component<
  {
    show: boolean;
    onSave: (duration: number) => void;
    onClose: () => void;
    selectedDuration?: number;
  },
  any
> {
  @observable duration = this.props.selectedDuration
    ? this.props.selectedDuration
    : 30;

  onChangeDuration = (duration: number) => {
    this.duration = duration;
  };

  @action
  onClose = () => {
    this.props.onClose();
  };

  onSave = (event: React.SyntheticEvent) => {
    this.props.onSave(this.duration);
  };

  render() {
    return (
      <Modal
        show={this.props.show}
        centered={true}
        onHide={this.onClose}
        animation={false}
        dialogAs={Modal.Dialog}
      >
        <Modal.Header className={style.header}>
          <h1>{window.gettext("Duration")}</h1>
        </Modal.Header>
        <Modal.Body>
          <RangeSelector
            range={MINUTES.map((m) => ({
              text: window.interpolate(
                window.gettext("%(min)s min"),
                { min: m },
                true,
              ),
              value: m,
            }))}
            selectedValue={this.duration}
            onChange={this.onChangeDuration}
          />
        </Modal.Body>
        <Modal.Footer>
          <Button variant="link" onClick={this.onClose}>
            {window.gettext("Cancel")}
          </Button>
          <Button variant="link" onClick={this.onSave}>
            {window.gettext("OK")}
          </Button>
        </Modal.Footer>
      </Modal>
    );
  }
  constructor(...args: any[]) {
    super(args[0]);
    makeObservable(this);
  }
}
