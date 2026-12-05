import { observer } from "mobx-react";
import React, { Component } from "react";
import style from "./Duration.module.scss";

@observer
export class TimeSelector extends Component<
  {
    onChangeMinute: (value: number) => void;
    onChangeHour: (value: number) => void;
    hour: number;
    minute: number;
  },
  any
> {
  onChangeHour = (hour: string) => {
    this.props.onChangeHour(Number.parseInt(hour, 10));
  };

  onChangeMinute = (minute: string) => {
    this.props.onChangeMinute(Number.parseInt(minute, 10));
  };

  render() {
    const hours = [...Array(24).keys()].map((h) => `${h}`.padStart(2, "0"));
    const minutes = [...Array(12).keys()].map((m) =>
      `${m * 5}`.padStart(2, "0"),
    );

    return (
      <div className={style.duration}>
        <div className={style.fadeTop} />
        <div className={`${style.content} d-flex`}>
          <RangeSelector
            values={hours}
            selectedValue={`${this.props.hour}`.padStart(2, "0")}
            onChange={this.onChangeHour}
          />
          <RangeSelector
            values={minutes}
            selectedValue={`${this.props.minute}`.padStart(2, "0")}
            onChange={this.onChangeMinute}
          />
        </div>
        <div className={style.fadeBottom} />
      </div>
    );
  }
}

@observer
class RangeSelector extends React.Component<{
  values: string[];
  selectedValue: string;
  onChange: (value: string) => void;
}> {
  contentRef = React.createRef<HTMLDivElement>();
  selectedRef = React.createRef<HTMLSpanElement>();

  componentDidMount() {
    this.scrollToSelectedRef(true);
  }

  componentDidUpdate() {
    this.scrollToSelectedRef();
  }

  scrollToSelectedRef = (fast = false) => {
    if (this.selectedRef && this.selectedRef.current) {
      const element = this.selectedRef.current;

      // Middle of the box
      const y = element.offsetTop + element.offsetHeight * 0.5;

      this.contentRef.current!.scrollTo({
        behavior: !fast ? "smooth" : "auto",
        left: 0,
        top: y - this.contentRef.current!.offsetHeight * 0.5,
      });
    }
  };

  onChange = (value: any, e) => {
    this.props.onChange(value);
  };

  render() {
    return (
      <div ref={this.contentRef}>
        {this.props.values.map((m, idx) => {
          const selected = m === this.props.selectedValue;
          return (
            <span
              key={idx}
              ref={selected ? this.selectedRef : null}
              className={selected ? style.selected : ""}
              onClick={this.onChange.bind(this, m)}
            >
              {m}
            </span>
          );
        })}
      </div>
    );
  }
}
