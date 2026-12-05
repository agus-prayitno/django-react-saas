import { Modal } from "react-bootstrap";

import { StatisticData } from "_common/services/GraphService";

import { StatisticView } from "./StatisticView";
import { FetchDataFunction } from "./Types";

import style from "./Dashboard.module.scss";
import FontAwesomeIcon from "_common/components/FontAwesomeIcon";

interface IPropsType {
  show: boolean;
  fetchData: FetchDataFunction<StatisticData>;

  onClose: () => void;
}

export function UserDashboardView(props: IPropsType): JSX.Element {
  return (
    <Modal
      className={`${style["user-modal"]}`}
      show={props.show}
      onHide={props.onClose}
      animation={false}
      dialogAs={Modal.Dialog}
    >
      <StatisticView fetchData={props.fetchData} />
      <a className={style.close} onClick={props.onClose}>
        <FontAwesomeIcon icon={"fa-times"} />
      </a>
    </Modal>
  );
}
