import { Component } from "react";
import { Modal } from "react-bootstrap";
import FontAwesomeIcon from "_common/components/FontAwesomeIcon";
import style from "./ErrorScreen.module.scss";

export class ErrorScreen extends Component<{}, any> {
  render() {
    return (
      <Modal show={true} animation={false} dialogAs={Modal.Dialog}>
        <Modal.Header closeButton={false}>
          <Modal.Title className={style.titleWrapper}>
            <div className={style.title}>
              <FontAwesomeIcon icon="fa-exclamation-triangle" />
            </div>
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <p>
            エラーが発生しました。このエラーの内容は自動的にコーチ・エイのスタッフに送信されます。ページをリロードするか、またしばらく待ってから、もう一度開いて見てください。
          </p>

          <p>
            An error has occurred. This error will be reported to the support
            team automatically. Please reload this page,or wait for a while and
            then reopen it.
          </p>

          <p>
            网页出错了。这个错误将会自动发送给高起日本的职员。请刷新该网页，或者尝试稍等一会后，从新打开。
          </p>
        </Modal.Body>
      </Modal>
    );
  }
}

// For lazy loading purposes
export default ErrorScreen;
