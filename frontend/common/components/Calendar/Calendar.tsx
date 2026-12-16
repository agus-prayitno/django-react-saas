import { Component } from "react";
import { Modal, Button } from "react-bootstrap";
import { DayPicker } from "@daypicker/react";
import { makeObservable, observable, action } from "mobx";
import { observer } from "mobx-react";
import style from "./Calendar.module.scss";
import { RangeSelector } from "./RangeSelector";
import { TimeSelector } from "./TimeSelector";
import FontAwesomeIcon from "../FontAwesomeIcon";

type CalendarProps = {
  show: boolean;
  onSave: (day: Date) => void;
  onClose: () => void;
  selectedDate?: Date;
  language?: string;
  withTime?: boolean;
  children?: React.ReactNode;
};

const YEARS = [...Array(200).keys()].map((i) => i + 1900);

enum TimeSelect {
  TIME = "time",
  DAY = "day",
  YEAR = "year",
}

@observer
export class Calendar extends Component<CalendarProps, any> {
  @observable date = new Date();
  @observable displayedMonth = new Date();
  @observable showSelect: TimeSelect = TimeSelect.DAY;

  constructor(props: any) {
    super(props);
    makeObservable(this);
  }

  @action
  componentDidMount() {
    if (this.props.selectedDate) {
      this.date = this.props.selectedDate;
      this.displayedMonth = this.props.selectedDate;
    }
  }

  @action
  componentDidUpdate(prevProps: CalendarProps) {
    if (
      prevProps.selectedDate !== this.props.selectedDate &&
      this.props.selectedDate !== undefined
    ) {
      this.date = this.props.selectedDate;
      this.displayedMonth = this.props.selectedDate;
    }
  }

  onChangeDate = (day?: Date) => {
    if (!day) return;
    this.date.setFullYear(day.getFullYear());
    this.date.setDate(day.getDate());
    this.date.setMonth(day.getMonth());
    this.onUpdateDate();
  };

  @action
  onClose = () => {
    this.props.onClose();
  };

  onSave = (event: React.SyntheticEvent) => {
    this.props.onSave(this.date);
  };

  @action
  onToggleSelectYear = () => {
    this.showSelect = TimeSelect.YEAR;
  };

  @action
  onToggleSelectTime = () => {
    this.showSelect = TimeSelect.TIME;
  };

  @action
  onToggleSelectDay = () => {
    this.showSelect = TimeSelect.DAY;
  };

  onChangeYear = (value: number) => {
    this.date.setFullYear(value);
    this.onUpdateDate();
  };

  onChangeHour = (value: number) => {
    this.date.setHours(value);
    this.onUpdateDate();
  };

  onChangeMinute = (value: number) => {
    this.date.setMinutes(value);
    this.onUpdateDate();
  };

  @action
  onUpdateDate = () => {
    this.date = new Date(this.date.getTime());
    this.displayedMonth = this.date;
  };

  formatDate() {
    return this.date.toLocaleDateString(this.props.language, {
      day: "numeric",
      month: "short",
      weekday: "short",
    });
  }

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
          <div>
            <span
              data-active={this.showSelect === TimeSelect.YEAR}
              onClick={this.onToggleSelectYear}
            >
              {this.date.getFullYear()}
              <FontAwesomeIcon icon={"fa-pen"} />
            </span>
            <h1
              data-active={this.showSelect === TimeSelect.DAY}
              onClick={this.onToggleSelectDay}
            >
              {this.formatDate()}
              <FontAwesomeIcon icon={"fa-pen"} />
            </h1>
            {this.props.withTime && (
              <time
                data-active={this.showSelect === TimeSelect.TIME}
                onClick={this.onToggleSelectTime}
              >
                {`${this.date.getHours()}`.padStart(2, "0")}:
                {`${this.date.getMinutes()}`.padStart(2, "0")}
                <FontAwesomeIcon icon={"fa-pen"} />
              </time>
            )}
          </div>
        </Modal.Header>
        {this.showSelect === TimeSelect.DAY && (
          <DayPicker
            mode="single"
            selected={this.date}
            onSelect={this.onChangeDate}
            month={this.displayedMonth}
            onMonthChange={action((month) => (this.displayedMonth = month))}
            classNames={{
              root: style.container,
              months: style.months,
              month: style.month,
              nav: style.navBar,
              button_previous: style.navButtonPrev,
              button_next: style.navButtonNext,
              month_caption: style.caption,
              weekdays: style.weekdays,
              weekday: style.weekday,
              weeks: style.body,
              week: style.week,
              day: style.day,
              day_button: style.dayButton,
              selected: style.selected,
              today: style.today,
              outside: style.outside,
              disabled: style.disabled,
            }}
            formatters={{
              formatWeekdayName: (day) =>
                day.toLocaleDateString(this.props.language, {
                  weekday: "short",
                }),
              formatCaption: (month) =>
                month.toLocaleDateString(this.props.language, {
                  month: "long",
                  year: "numeric",
                }),
            }}
          />
        )}
        {this.showSelect === TimeSelect.YEAR && (
          <RangeSelector
            range={YEARS.map((y) => ({ text: y.toString(10), value: y }))}
            selectedValue={this.date.getFullYear()}
            onChange={this.onChangeYear}
          />
        )}
        {this.showSelect === TimeSelect.TIME && (
          <TimeSelector
            hour={this.date.getHours()}
            minute={this.date.getMinutes()}
            onChangeMinute={this.onChangeMinute}
            onChangeHour={this.onChangeHour}
          />
        )}
        {this.props.children}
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
}
