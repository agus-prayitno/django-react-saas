import { Form } from "react-bootstrap";
import { InputGroupShell, IInputGroupShellPropsType } from "./InputGroupShell";

export interface ITextAreaInputGroupPropsType extends IInputGroupShellPropsType {
  value: string;
  onChange: (event: any) => void;
}

export function TextAreaInputGroup(
  props: ITextAreaInputGroupPropsType,
): JSX.Element {
  return (
    <InputGroupShell
      controlId={props.controlId}
      labelText={props.labelText}
      required={props.required}
    >
      <Form.Control
        as="textarea"
        rows={6}
        required={props.required}
        value={props.value}
        onChange={props.onChange}
      />
    </InputGroupShell>
  );
}
