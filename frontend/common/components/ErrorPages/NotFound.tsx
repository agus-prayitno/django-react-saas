import { FunctionComponent } from "react";
import { Row, Col, Card } from "react-bootstrap";
import style from "./NotFound.module.scss";

export const NotFound: FunctionComponent = () => (
  <Row className={`${style.mainRow} text-center`}>
    <Col md={{ span: 10 }} className={`${style.mainPage}`}>
      <Card className={`${style.mainCard} shadow-lg bg-white rounded  `}>
        <Card.Body>
          <Card.Title className={style.pageTitle}>
            {window.gettext("404")}
          </Card.Title>
          <Col>
            <div className={style.textBox}>
              <div className={style.textBoxContent}>
                <span className={style.pageTextJp}>ページが見つかりません</span>
                <br />
                <span className={style.pageText}>Page not found</span>
                <br />
                <span className={style.pageTextJp}>
                  对不起，该页面无法找到！
                </span>
              </div>
            </div>
          </Col>
        </Card.Body>
      </Card>
    </Col>
  </Row>
);
