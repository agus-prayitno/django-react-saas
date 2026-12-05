/// <reference types="vite/client" />
import type * as React from "react";

declare module "*.csv";

declare global {
  namespace JSX {
    interface Element extends React.JSX.Element {}
    interface ElementClass extends React.JSX.ElementClass {}
    interface ElementChildrenAttribute
      extends React.JSX.ElementChildrenAttribute {}
    interface IntrinsicAttributes extends React.JSX.IntrinsicAttributes {}
    interface IntrinsicElements extends React.JSX.IntrinsicElements {}
  }
}
