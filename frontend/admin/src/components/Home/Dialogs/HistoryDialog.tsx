import { Modal, Button, Table } from "react-bootstrap";
import React from "react";
import moment from "moment-timezone";
import { CompanyHistory } from "_common/services/CompanyService";
import style from "./HistoryDialog.module.scss";

type HistoryDialogProps = {
  show: boolean;
  companyHistory: CompanyHistory[];
  onHide: () => void;
};

export const HistoryDialog: React.FunctionComponent<HistoryDialogProps> = ({
  show,
  companyHistory,
  onHide,
}) => {
  return (
    <Modal
      show={show}
      onHide={onHide}
      dialogClassName={style.modalXxl}
      animation={false}
      dialogAs={Modal.Dialog}
    >
      <Modal.Header closeButton={true}>
        <Modal.Title>{window.gettext("Licence History")}</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        <Table>
          <thead>
            <tr>
              <th>{window.gettext("History Date")}</th>
              <th>{window.gettext("Name")}</th>
              <th>{window.gettext("Company From Date")}</th>
              <th>{window.gettext("Company To Date")}</th>
              <th>{window.gettext("Order Id")}</th>
              <th>{window.gettext("Volume")}</th>
            </tr>
          </thead>
          <tbody>
            {companyHistory.map((company) => (
              <tr key={company.history_id}>
                <td>
                  {moment(company.history_date).format("MMMM D YYYY, h:mm a")}
                </td>
                <td>{company.updated_by}</td>
                <td>
                  {moment(company.from_date).format("MMMM D YYYY, h:mm a")}
                </td>
                <td>
                  {company.to_date
                    ? moment(company.to_date).format("MMMM D YYYY, h:mm a")
                    : ""}
                </td>
                <td>{company.order_id}</td>
                <td>{company.volume}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Modal.Body>
      <Modal.Footer>
        <Button variant="secondary" onClick={onHide}>
          {window.gettext("Close")}
        </Button>
      </Modal.Footer>
    </Modal>
  );
};
