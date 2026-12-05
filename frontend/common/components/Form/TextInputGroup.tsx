import { Form } from "react-bootstrap";
import { InputGroupShell, IInputGroupShellPropsType } from "./InputGroupShell";

export interface ITextInputGroupPropsType extends IInputGroupShellPropsType {
  value: string;
  style?: any;
  onChange: (event: any) => void;
  maxLength?: number;
}

export function TextInputGroup(props: ITextInputGroupPropsType): JSX.Element {
  const optionals = { ...(props.maxLength && { maxLength: props.maxLength }) };
  return (
    <InputGroupShell
      controlId={props.controlId}
      labelText={props.labelText}
      required={props.required}
      style={props.style}
    >
      <Form.Control
        type="text"
        required={props.required}
        value={props.value}
        onChange={props.onChange}
        {...optionals}
      />
    </InputGroupShell>
  );
}
