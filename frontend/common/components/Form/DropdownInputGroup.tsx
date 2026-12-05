import { Form } from "react-bootstrap";
import { InputGroupShell, IInputGroupShellPropsType } from "./InputGroupShell";

export interface IDropdownInputGroupPropsType extends IInputGroupShellPropsType {
  value: string;
  options: IOptionType[];
  onChange: (event: any) => void;
}

export interface IOptionType {
  text: string;
  value: string;
}

export function DropdownInputGroup(
  props: IDropdownInputGroupPropsType,
): JSX.Element {
  return (
    <InputGroupShell
      controlId={props.controlId}
      labelText={props.labelText}
      required={props.required}
    >
      <Form.Control as="select" value={props.value} onChange={props.onChange}>
        {props.options.map(
          (option: IOptionType, index: number): JSX.Element => (
            <option key={index} value={option.value}>
              {option.text}
            </option>
          ),
        )}
      </Form.Control>
    </InputGroupShell>
  );
}
