import { Component } from "react";

export default class FontAwesomeIcon extends Component<{ icon: string }, any> {
  render() {
    const icon = this.props.icon.replace(/\bfal\b/, "far");
    const hasStyle = /\b(fas|far|fab)\b/.test(icon);

    return <i className={`${hasStyle ? "" : "fas "}${icon}`} />;
  }
}
