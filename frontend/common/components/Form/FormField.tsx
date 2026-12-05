import React from "react";
import style from "./FormField.module.scss";

export const FormField: React.FC<JSX.IntrinsicElements["div"]> = (props) => {
  return (
    <div className={`${style.formField} ${props.className}`}>
      {props.children}
    </div>
  );
};
