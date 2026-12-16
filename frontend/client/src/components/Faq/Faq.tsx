import { Component } from "react";
import { Container, Card, Row, Col } from "react-bootstrap";
import style from "./Faq.module.scss";

export class GenericFaq extends Component<any, any> {
  render() {
    return (
      <Faq
        tag={window.gettext("FAQ_GENERAL_SECTION")}
        title={window.gettext("FAQ")}
      />
    );
  }
}

export class DashboardFaq extends Component<any, any> {
  render() {
    return (
      <Faq
        tag={window.gettext("Dashboard")}
        title={window.gettext("Dashboard FAQ")}
      />
    );
  }
}

class Faq extends Component<any, any> {
  getSection = () => {
    return {
      __html: window.gettext(this.props.tag),
    };
  };

  render() {
    return (
      <Container>
        <Row>
          <Col>
            <Card className={style.faqCard}>
              <Card.Title className={style.cardTitle}>
                <h3>{window.gettext(this.props.title)}</h3>
              </Card.Title>
              <Card.Body>
                {/* The markup comes from our own translated strings, not user input. */}
                {/* eslint-disable-next-line @eslint-react/dom-no-dangerously-set-innerhtml */}
                <div dangerouslySetInnerHTML={this.getSection()} />
              </Card.Body>
            </Card>
          </Col>
        </Row>
      </Container>
    );
  }
}
