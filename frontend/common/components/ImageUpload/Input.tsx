import { Component } from "react";

export default class Input extends Component<
  { onChange: (e: React.ChangeEvent<HTMLInputElement>) => void },
  {}
> {
  render() {
    return (
      <div className="buttons fadein">
        <div className="button">
          <input type="file" id="single" onChange={this.props.onChange} />
        </div>
      </div>
    );
  }
}
