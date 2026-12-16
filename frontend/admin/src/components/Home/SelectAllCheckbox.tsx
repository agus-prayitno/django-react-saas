import React from "react";

import { Form } from "react-bootstrap";

interface ISelecteAllCheckboxPropsType {
  full: boolean;
  empty: boolean;
  selectAll: () => void;
  deselectAll: () => void;
}

/* tslint:disable:jsx-no-lambda */
export function SelectAllCheckbox(
  props: ISelecteAllCheckboxPropsType,
): JSX.Element {
  // FIXME I cannot find a proper type for Form.Check
  const checkboxRef = React.useRef<any>(null);

  // componentDidUpdate
  React.useEffect(() => {
    if (!checkboxRef.current) {
      return;
    }
    const input: HTMLInputElement = checkboxRef.current;

    // half state
    input.indeterminate = !props.empty && !props.full;

    // if user manually fill or empty selection, update the status
    if (props.empty) {
      input.checked = false;
    } else if (props.full) {
      input.checked = true;
    }
  }, [props.full, props.empty]);

  return (
    <Form.Check
      ref={checkboxRef}
      onChange={(event: React.ChangeEvent<HTMLInputElement>) => {
        const input = event.target;
        if (input.checked) {
          props.selectAll();
        } else {
          props.deselectAll();
        }
      }}
    />
  );
}
