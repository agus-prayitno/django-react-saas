import { Button } from "react-bootstrap";

import FontAwesomeIcon from "_common/components/FontAwesomeIcon";
import { Tooltip } from "_common/components/Tooltip";

import {
  IPropsType as ISearchCardPropsType,
  withSearchCard,
} from "../Search/SearchCard";

import style from "./Dashboard.module.scss";

interface IPropsType extends ISearchCardPropsType {
  openDashboard: () => void;
}

function DashboardSearchCard(props: IPropsType) {
  return (
    <div className={`${style["search-btn"]}`}>
      <Tooltip
        id="tooltip-dashboard"
        placement="bottom"
        text={window.gettext("Open dashboard")}
      >
        <Button className="btn-circle" onClick={props.openDashboard}>
          <FontAwesomeIcon icon="fa-chart-bar" />
        </Button>
      </Tooltip>
    </div>
  );
}

export const SearchCard = withSearchCard(DashboardSearchCard);
