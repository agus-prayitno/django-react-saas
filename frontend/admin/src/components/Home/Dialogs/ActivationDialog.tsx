import { Modal, Button } from "react-bootstrap";
import React from "react";
import { DatePicker } from "_common/components/DatePicker";
import { UserProfile } from "_common/services/UserService";
import { makeObservable, observable, action } from "mobx";
import moment from "moment-timezone";
import { observer } from "mobx-react";

export type ActivateData = {
  activationTime: string;
  activationDay: string;
  activationHour: string;
  activationMinute: string;
};

type ActivationProps = {
  show: boolean;
  selectedUsers: UserProfile[];
  onHide: () => void;
  onActivate: (data: ActivateData) => void;
};

export enum Activation {
  IMMEDIATELY = "immediately",
  LATER = "later",
}

@observer
export class ActivationDialog extends React.Component<ActivationProps> {
  @observable activationTime = Activation.IMMEDIATELY;
  @observable activationDay = moment().format("Y-MM-DD");
  @observable activationHour = moment().format("HH");
  @observable activationMinute = moment().format("mm");

  checkActivationTime = (activationTime: string) => {
    return activationTime === this.activationTime;
  };

  @action
  onImmediatelyClicked = () => {
    this.activationTime = Activation.IMMEDIATELY;
  };

  @action
  onLaterClicked = () => {
    this.activationTime = Activation.LATER;
  };

  @action
  updateActivationDay = (date: string) => {
    this.activationDay = date;
  };

  @action
  updateActivationHour = (hour: string) => {
    this.activationHour = hour;
  };

  @action
  updateActivationMinute = (minute: string) => {
    this.activationMinute = minute;
  };

  onActivate = () => {
    this.props.onActivate({
      activationDay: this.activationDay,
      activationHour: this.activationHour,
      activationMinute: this.activationMinute,
      activationTime: this.activationTime,
    });
  };

  render() {
    const { show, selectedUsers, onHide } = this.props;
    return (
      <Modal
        show={show}
        onHide={onHide}
        animation={false}
        dialogAs={Modal.Dialog}
      >
        <Modal.Header closeButton={true}>
          <Modal.Title>{window.gettext("Confirm Activation")}</Modal.Title>
        </Modal.Header>
        <Modal.Body className="d-flex flex-column align-items-center">
          <div className="my-2">
            <strong>
              {window.gettext(
                "You have chosen to activate the following users:",
              )}
            </strong>
            {selectedUsers.map((user) => {
              return <div key={user.uuid}>{user.email}</div>;
            })}
          </div>
          <div className={"d-flex flex-column align-items-center my-3"}>
            <div>
              <div>
                <strong>
                  {window.gettext(
                    "Please select when you would like to send the welcome mail:",
                  )}
                </strong>
              </div>
              <div className="my-1">
                <input
                  type="radio"
                  name="activationTime[]"
                  value={Activation.IMMEDIATELY}
                  onChange={this.onImmediatelyClicked}
                  checked={this.checkActivationTime(Activation.IMMEDIATELY)}
                />{" "}
                {window.gettext("Immediately")}
              </div>
              <div className="my-1">
                <input
                  type="radio"
                  name="activationTime[]"
                  value={Activation.LATER}
                  onChange={this.onLaterClicked}
                  checked={this.checkActivationTime(Activation.LATER)}
                />{" "}
                {window.gettext("Later (please select a time)")}
              </div>
            </div>
            <div>
              {this.checkActivationTime("later") && (
                <DatePicker
                  selectedDay={this.activationDay}
                  selectedHour={this.activationHour}
                  selectedMinute={this.activationMinute}
                  updateDay={this.updateActivationDay}
                  updateHour={this.updateActivationHour}
                  updateMinute={this.updateActivationMinute}
                />
              )}
            </div>
          </div>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={onHide}>
            {window.gettext("Close")}
          </Button>
          <Button variant="primary" onClick={this.onActivate}>
            {window.gettext("Activate")}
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
