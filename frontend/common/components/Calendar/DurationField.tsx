import { makeObservable, observable, action } from "mobx";
import { observer } from "mobx-react";
import React from "react";
import FontAwesomeIcon from "_common/components/FontAwesomeIcon";
import { Duration } from "_common/components/Calendar/Duration";
import { FormField } from "_common/components/Form/FormField";

@observer
export class DurationField extends React.Component<{
  className?: string;
  onChange: (length: number) => void;
  length: number;
  language?: string;
}> {
  @observable showDuration = false;

  @action
  onShowDuration = () => (this.showDuration = true);
  @action
  onCloseDuration = () => (this.showDuration = false);

  onSaveDuration = (length: number) => {
    this.props.onChange(length);
    this.onCloseDuration();
  };

  render() {
    return (
      <>
        <FormField className={this.props.className}>
          <FontAwesomeIcon icon="fa-clock" />
          <div onClick={this.onShowDuration}>
            {this.props.length} {window.gettext("min")}
          </div>
        </FormField>

        {this.showDuration && (
          <Duration
            show={this.showDuration}
            selectedDuration={this.props.length}
            onSave={this.onSaveDuration}
            onClose={this.onCloseDuration}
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
