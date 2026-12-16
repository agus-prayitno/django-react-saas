import { Component } from "react";
import { DayPicker } from "@daypicker/react";
import { observer } from "mobx-react";

import { Form } from "react-bootstrap";

import "@daypicker/react/style.css";

import style from "./DatePicker.module.scss";

import moment from "moment-timezone";

@observer
export class DatePicker extends Component<any, any> {
  onChangeDate = (day?: Date) => {
    if (!day) return;
    this.props.updateDay(moment(day).format("Y-MM-DD"));
  };

  onChangeHour = (e: React.ChangeEvent<HTMLSelectElement>) => {
    this.props.updateHour(e.target.value);
  };

  onChangeMinute = (e: React.ChangeEvent<HTMLSelectElement>) => {
    this.props.updateMinute(e.target.value);
  };

  render() {
    const day = moment(this.props.selectedDay).toDate();

    const hoursOptions: any[] = [];
    [...Array(24).keys()].forEach((hour) => {
      hoursOptions.push(
        <option key={hour}>{String(hour).padStart(2, "0")}</option>,
      );
    });

    const minutesOptions: any[] = [];
    [...Array(60).keys()].forEach((minute) => {
      minutesOptions.push(
        <option key={minute}>{String(minute).padStart(2, "0")}</option>,
      );
    });

    return (
      <div className={style.datePicker}>
        <DayPicker mode="single" onSelect={this.onChangeDate} selected={day} />
        <div className={style.datePickerPulldownArea}>
          <div>
            {window.gettext("Time:")}
            <br />
            <Form.Group
              controlId="hourSelectPulldown"
              className={style.selectPulldownFormGroup}
            >
              <select
                value={this.props.selectedHour}
                onChange={this.onChangeHour}
                className={`custom-select custom-select-sm ${
                  style.datePickerPulldown
                }`}
              >
                {hoursOptions}
              </select>
            </Form.Group>
            <Form.Group
              controlId="minuteSelectPulldown"
              className={style.selectPulldownFormGroup}
            >
              :
              <select
                value={this.props.selectedMinute}
                onChange={this.onChangeMinute}
                className={`custom-select custom-select-sm ${
                  style.datePickerPulldown
                }`}
              >
                {minutesOptions}
              </select>
            </Form.Group>
          </div>
        </div>
      </div>
    );
  }
}
