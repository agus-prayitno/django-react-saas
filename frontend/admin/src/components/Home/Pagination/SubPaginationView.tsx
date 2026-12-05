import { IPaginatedViewPropsType } from "./PaginationView";
import { Pagination } from "react-bootstrap";

/* tslint:disable:jsx-no-lambda */
export function SubPaginationView(props: IPaginatedViewPropsType): JSX.Element {
  if (props.count <= 5) {
    // possible cases:
    // 1 2 3 4 5
    return (
      <>
        {[...range(1, props.count)].map((i: number): JSX.Element => (
          <Pagination.Item
            key={i}
            active={i === props.current}
            onClick={() => {
              if (i !== props.current) {
                props.onGotoPage(i);
              }
            }}
          >
            {i}
          </Pagination.Item>
        ))}
      </>
    );
  }
  // possible cases:
  // 1 ... 3 4 5 6 7 ... 9
  // 1 2 3 4 5 ... 9
  // 1 ... 5 6 7 8 9
  const minRange = Math.max(2, props.current - 2);
  const maxRange = Math.min(props.current + 2, props.count - 1);
  return (
    <>
      <Pagination.Item
        active={1 === props.current}
        onClick={() => {
          if (1 !== props.current) {
            props.onGotoPage(1);
          }
        }}
      >
        {1}
      </Pagination.Item>

      {props.current > 4 && (
        <Pagination.Ellipsis onClick={props.showGotoPage} />
      )}

      {[...range(minRange, maxRange)].map((i: number): JSX.Element => (
        <Pagination.Item
          key={i}
          active={i === props.current}
          onClick={() => {
            if (i !== props.current) {
              props.onGotoPage(i);
            }
          }}
        >
          {i}
        </Pagination.Item>
      ))}

      {Math.abs(props.current - props.count) > 3 && (
        <Pagination.Ellipsis onClick={props.showGotoPage} />
      )}

      <Pagination.Item
        active={props.count === props.current}
        onClick={() => {
          if (props.count !== props.current) {
            props.onGotoPage(props.count);
          }
        }}
      >
        {props.count}
      </Pagination.Item>
    </>
  );
}

function* range(min: number, max: number): IterableIterator<number> {
  if (min > max) {
    return;
  }
  for (let i = min; i <= max; ++i) {
    yield i;
  }
}
