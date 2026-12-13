import { observer } from "mobx-react";
import React, { Component } from "react";
import { IInputGroupShellPropsType, InputGroupShell } from "./InputGroupShell";
import { makeObservable, observable, action } from "mobx";
import {
  createLocalDateFromString,
  formatDateToString,
} from "_common/utils/DateUtils";
import { InputGroup, Button, Form } from "react-bootstrap";
import { Calendar } from "../Calendar/Calendar";
import FontAwesomeIcon from "_common/components/FontAwesomeIcon";

interface IDateInputGroupPropsType extends IInputGroupShellPropsType {
  as?: React.ElementType;
  asString: boolean;
  value: string;
  onChange: (value: Date | string) => void;
  placeholder?: string;
  language?: string;
  canReset?: boolean;
  onReset?: (e: any) => void;
}

@observer
export class DateInputGroup extends Component<IDateInputGroupPropsType, any> {
  static defaultProps = {
    asString: true,
    canReset: false,
  };

  @observable showCalendar = false;

  // tslint:disable-next-line: no-empty
  onChange = () => {};

  @action
  onToggleCalendar = () => {
    this.showCalendar = !this.showCalendar;
  };

  onSaveDate = (date: Date) => {
    this.onToggleCalendar();
    this.props.onChange(
      this.props.asString === true ? formatDateToString(date) : date,
    );
  };

  render() {
    const date =
      this.props.value === ""
        ? new Date()
        : createLocalDateFromString(this.props.value);
    const value =
      this.props.value === ""
        ? ""
        : date.toLocaleDateString(this.props.language);

    return (
      <>
        <InputGroupShell
          as={this.props.as}
          controlId={this.props.controlId}
          labelText={this.props.labelText}
          required={this.props.required}
        >
          <InputGroup>
            <Form.Control
              onClick={this.onToggleCalendar}
              value={value}
              placeholder={this.props.placeholder}
              onChange={this.onChange}
            />
            {this.props.canReset && (
              <InputGroup.Append>
                <Button variant="danger" onClick={this.props.onReset}>
                  <FontAwesomeIcon icon="fa-trash" />
                </Button>
              </InputGroup.Append>
            )}
          </InputGroup>
        </InputGroupShell>
        {this.showCalendar && (
          <Calendar
            show={this.showCalendar}
            onClose={this.onToggleCalendar}
            onSave={this.onSaveDate}
            language={this.props.language}
            selectedDate={date}
          />
        )}
      </>
    );
  }
  constructor(...args: any[]) {
    super(args[0]);
    makeObservable(this);
  }
}
