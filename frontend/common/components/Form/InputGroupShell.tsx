import React from "react";
import { Form, Row } from "react-bootstrap";
import style from "./InputGroupShell.module.scss";

export interface IInputGroupShellPropsType {
  as?: React.ElementType;
  controlId: string;
  labelText?: string;
  required: boolean;
  style?: any;
}

export function InputGroupShell(
  props: React.PropsWithChildren<IInputGroupShellPropsType>,
): JSX.Element {
  return (
    <Form.Group
      as={props.as ? props.as : Row}
      controlId={props.controlId}
      style={props.style}
    >
      {props.labelText && (
        <Form.Label>
          {props.labelText}
          {renderEmphasisStar(props.required)}
        </Form.Label>
      )}
      {props.children}
    </Form.Group>
  );
}

function renderEmphasisStar(required: boolean): JSX.Element | null {
  if (!required) {
    return null;
  }
  return <span className={style.emphasis}> *</span>;
}
