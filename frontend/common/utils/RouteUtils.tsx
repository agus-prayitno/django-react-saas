import React from "react";
import { StaticContext } from "react-router";
import { Link, RouteComponentProps as RCP } from "react-router-dom";
import { History } from "history";

export type RouteComponentPropsType<
  M extends { [K in keyof M]?: string } = {},
  S = {},
> = RCP<M, StaticContext, S>;

type AnchorPropsType = React.AnchorHTMLAttributes<HTMLAnchorElement>;

interface ILinkPropsType<T> extends AnchorPropsType {
  to: History.LocationDescriptor<T>;
  children?: React.ReactNode;
  replace?: boolean;
  innerRef?: (node: HTMLAnchorElement | null) => void;
}

function LinkWithState<T>(props: ILinkPropsType<T>): JSX.Element {
  const { to, replace, innerRef, ...rest } = props;
  return <Link to={to} replace={replace} innerRef={innerRef} {...rest} />;
}

export function withTypedLink<StateType>(): React.ComponentType<
  ILinkPropsType<StateType>
> {
  return (props: ILinkPropsType<StateType>): JSX.Element => {
    return <LinkWithState {...props} />;
  };
}
