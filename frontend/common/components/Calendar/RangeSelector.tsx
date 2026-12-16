import { makeObservable, observable, action } from "mobx";
import { observer } from "mobx-react";
import React, { Component } from "react";
import style from "./Duration.module.scss";

type RangeType = {
  value: any;
  text: string;
};

@observer
export class RangeSelector extends Component<
  {
    onChange: (value: any) => void;
    selectedValue: any;
    range: RangeType[];
  },
  any
> {
  @observable selected = this.props.selectedValue;
  selectedRef = React.createRef<HTMLSpanElement>();
  contentRef = React.createRef<HTMLDivElement>();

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

  @action
  onChangeValue = (value: any, e: any) => {
    this.selected = value;
    this.props.onChange(this.selected);
  };

  render() {
    return (
      <div className={style.duration}>
        <div className={style.fadeTop} />
        <div ref={this.contentRef} className={style.content}>
          {this.props.range.map((m) => {
            const selected = m.value === this.selected;
            return (
              <span
                key={m.value}
                ref={selected ? this.selectedRef : null}
                className={selected ? style.selected : ""}
                onClick={this.onChangeValue.bind(this, m.value)}
              >
                {m.text}
              </span>
            );
          })}
        </div>
        <div className={style.fadeBottom} />
      </div>
    );
  }
  constructor(...args: any[]) {
    super(args[0]);
    makeObservable(this);
  }
}
