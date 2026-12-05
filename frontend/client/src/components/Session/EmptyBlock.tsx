import { Container } from "react-bootstrap";
import FontAwesomeIcon from "_common/components/FontAwesomeIcon";
import React from "react";

import style from "./EmptyBlock.module.scss";

export const EmptyBlock: React.FunctionComponent<{
  icon: string;
  text: string;
  withBackground?: boolean;
}> = (props) => {
  return (
    <Container fluid={true} className={`${style.emptyBlock}`}>
      <div
        className={`d-flex flex-column justify-content-center ${style.shell} ${
          props.withBackground ? style.withBackground : ""
        }`}
      >
        <div className={`d-flex justify-content-center ${style.icon}`}>
          <FontAwesomeIcon icon={props.icon} />
        </div>
        <div className={`d-flex justify-content-center ${style.message}`}>
          {props.text}
        </div>
      </div>
    </Container>
  );
};
