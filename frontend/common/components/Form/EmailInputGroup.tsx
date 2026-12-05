import { Form } from "react-bootstrap";
import { InputGroupShell, IInputGroupShellPropsType } from "./InputGroupShell";

export interface IEmailInputGroupPropsType extends IInputGroupShellPropsType {
  value: string;
  onChange: (event: any) => void;
}

export function EmailInputGroup(props: IEmailInputGroupPropsType): JSX.Element {
  return (
    <InputGroupShell
      controlId={props.controlId}
      labelText={props.labelText}
      required={props.required}
    >
      <Form.Control
        type="email"
        required={props.required}
        value={props.value}
        onChange={props.onChange}
      />
    </InputGroupShell>
  );
}
