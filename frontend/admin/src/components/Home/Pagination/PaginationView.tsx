import { Pagination } from "react-bootstrap";

import { SubPaginationView } from "./SubPaginationView";

export interface IPaginatedViewPropsType {
  count: number;
  current: number;

  onGotoPage: (page: number) => void;
  showGotoPage: () => void;
}

/* tslint:disable:jsx-no-lambda */
export function PaginationView(props: IPaginatedViewPropsType): JSX.Element {
  return (
    <Pagination>
      <Pagination.First
        disabled={props.current <= 1}
        onClick={(): void => {
          if (props.current !== 1) {
            props.onGotoPage(1);
          }
        }}
      />
      <Pagination.Prev
        disabled={props.current <= 1}
        onClick={(): void => {
          props.onGotoPage(props.current - 1);
        }}
      />
      <SubPaginationView
        count={props.count}
        current={props.current}
        onGotoPage={props.onGotoPage}
        showGotoPage={props.showGotoPage}
      />
      <Pagination.Next
        disabled={props.current >= props.count}
        onClick={(): void => {
          props.onGotoPage(props.current + 1);
        }}
      />
      <Pagination.Last
        disabled={props.current >= props.count}
        onClick={(): void => {
          if (props.current !== props.count) {
            props.onGotoPage(props.count);
          }
        }}
      />
    </Pagination>
  );
}
