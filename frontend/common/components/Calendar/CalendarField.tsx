import { makeObservable, observable, action } from "mobx";
import { observer } from "mobx-react";
import React from "react";
import FontAwesomeIcon from "_common/components/FontAwesomeIcon";
import { Calendar } from "_common/components/Calendar/Calendar";
import { FormField } from "_common/components/Form/FormField";

@observer
export class CalendarField extends React.Component<{
  className?: string;
  onChange: (day: Date) => void;
  date: Date;
  language?: string;
}> {
  @observable showCalendar = false;

  @action
  onShowCalendar = () => (this.showCalendar = true);
  @action
  onCloseCalendar = () => (this.showCalendar = false);

  onSaveCalendarDate = (day: Date) => {
    this.props.onChange(day);
    this.onCloseCalendar();
  };

  render() {
    return (
      <>
        <FormField className={this.props.className}>
          <FontAwesomeIcon icon="fa-calendar" />
          <div onClick={this.onShowCalendar}>
            {this.props.date.toLocaleString(this.props.language, {
              day: "numeric",
              hour: "numeric",
              minute: "numeric",
              month: "short",
              weekday: "long",
              year: "numeric",
            })}
          </div>
        </FormField>

        {this.showCalendar && (
          <Calendar
            language={this.props.language}
            show={this.showCalendar}
            withTime={true}
            selectedDate={this.props.date}
            onSave={this.onSaveCalendarDate}
            onClose={this.onCloseCalendar}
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
