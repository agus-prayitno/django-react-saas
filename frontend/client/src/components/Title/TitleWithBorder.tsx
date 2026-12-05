import React from "react";
import style from "./TitleWithBorder.module.scss";

export const TitleWithBorder: React.FunctionComponent<{
  noGutters?: boolean;
  children?: React.ReactNode;
}> = (props) => {
  return (
    <h5
      className={`${style.titleWithBorder} ${
        props.noGutters ? style.noGutters : ""
      }`}
    >
      <span>{props.children}</span>
    </h5>
  );
};
