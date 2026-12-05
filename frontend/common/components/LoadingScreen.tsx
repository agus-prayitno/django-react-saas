import { Component } from "react";
import LoadingScreenIcon from "../public/loading_spinner.svg";
import style from "./LoadingScreen.module.scss";

export class LoadingScreen extends Component<{}, any> {
  render() {
    return <img className={style.icon} src={LoadingScreenIcon} />;
  }
}
