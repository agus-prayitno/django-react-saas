import { FunctionComponent } from "react";
import { Row, Col, Card } from "react-bootstrap";
import style from "./NotFound.module.scss";

export const NotFound: FunctionComponent = () => (
  <Row className={`${style.mainRow} text-center`}>
    <Col md={{ span: 10 }} className={`${style.mainPage}`}>
      <Card className={`${style.mainCard} shadow-lg bg-white rounded  `}>
        <Card.Body>
          <Card.Title className={style.pageTitle}>
            {window.gettext("500")}
          </Card.Title>
          <Col>
            <div className={style.textBox}>
              <div className={style.textBoxContent}>
                <span className={style.pageTextJp}> 内部サーバーエラー。</span>
                <br />
                <span className={style.pageText}>Internal Server Error</span>
                <br />
                <span className={style.pageTextJp}>服务器内部错误！ </span>
              </div>
            </div>
          </Col>
        </Card.Body>
      </Card>
    </Col>
  </Row>
);
