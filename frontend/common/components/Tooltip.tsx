import React, { useRef, useState } from "react";
import { Overlay, Tooltip as BSTooltip } from "react-bootstrap";

export const Tooltip: React.FC<{
  id: string;
  placement: "left" | "right" | "bottom" | "top";
  text: string;
  children: React.ReactElement;
}> = (props) => {
  const targetRef = useRef<HTMLSpanElement>(null);
  const [show, setShow] = useState(false);

  return (
    <>
      <span
        ref={targetRef}
        onMouseEnter={() => setShow(true)}
        onMouseLeave={() => setShow(false)}
        onFocusCapture={() => setShow(true)}
        onBlurCapture={() => setShow(false)}
      >
        {props.children}
      </span>
      <Overlay
        placement={props.placement}
        show={show}
        target={targetRef.current}
        transition={false}
      >
        <BSTooltip id={props.id}>{props.text}</BSTooltip>
      </Overlay>
    </>
  );
};
