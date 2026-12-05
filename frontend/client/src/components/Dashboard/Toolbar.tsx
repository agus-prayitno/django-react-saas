import {
  Button,
  ButtonToolbar,
  Container,
  ToggleButton,
  ToggleButtonGroup,
} from "react-bootstrap";

import FontAwesomeIcon from "_common/components/FontAwesomeIcon";
import { Scale } from "_common/services/GraphService";

import style from "./Dashboard.module.scss";

interface IToobarPropsType {
  canSwitchScale: boolean;
  description: string;
  hasNext: boolean;
  hasPrev: boolean;
  rangeName: string;
  scale: Scale;
  sourceName: string;
  title: string;

  nextData(): void;
  onScaleChanged(scale: Scale): void;
  prevData(): void;
}

export function Toolbar(props: IToobarPropsType) {
  return (
    <Container fluid={true} className={`${style.toolbar}`}>
      <div className={`d-flex`}>
        <div className={`flex-grow-1`}>
          <h1 className={`${style.title}`}>{props.title}</h1>
          <p className={`${style.description}`}>{props.description}</p>
        </div>
      </div>

      <ScaleSwitch {...props} />

      <div className={`d-flex ${style["nav-area"]}`}>
        <div className="flex-shrink-1">
          <Button
            variant="link"
            className={`nav-link ${style["page-btn"]}`}
            disabled={!props.hasPrev}
            onClick={props.prevData}
          >
            <FontAwesomeIcon icon="fa-angle-left" />
          </Button>
        </div>
        <div className="flex-grow-1 m-auto text-center">
          <div>{props.rangeName}</div>
        </div>
        <div className="flex-shrink-1">
          <Button
            variant="link"
            className={`nav-link ${style["page-btn"]}`}
            disabled={!props.hasNext}
            onClick={props.nextData}
          >
            <FontAwesomeIcon icon="fa-angle-right" />
          </Button>
        </div>
      </div>
    </Container>
  );
}

function ScaleSwitch(props: IToobarPropsType): JSX.Element | null {
  if (!props.canSwitchScale) {
    return null;
  }
  return (
    <div className="d-flex">
      <div className="flex-grow-1">
        <ButtonToolbar className={`${style["scale-area"]}`}>
          <ToggleButtonGroup
            className="w-100"
            type="radio"
            name="scale"
            defaultValue={props.scale}
            onChange={props.onScaleChanged}
          >
            <ToggleButton
              className={`${style["scale-btn"]}`}
              value={Scale.Weekly}
            >
              {window.gettext("Weekly")}
            </ToggleButton>
            <ToggleButton
              className={`${style["scale-btn"]}`}
              value={Scale.Monthly}
            >
              {window.gettext("Monthly")}
            </ToggleButton>
          </ToggleButtonGroup>
        </ButtonToolbar>
      </div>
    </div>
  );
}
