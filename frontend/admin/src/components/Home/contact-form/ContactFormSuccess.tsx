import { FunctionComponent } from "react";
import { Row, Col, Card } from "react-bootstrap";

const thankYouContent = () => {
  return { __html: window.gettext("CONTACT_FORM_THANK_YOU_BODY") };
};

const ContactFormSuccess: FunctionComponent = () => (
  <Row>
    <Col>
      <Card>
        <Card.Body>
          <Card.Title>
            {window.gettext("CONTACT_FORM_THANK_YOU_TITLE")}
          </Card.Title>
          {/* The markup comes from our own translated strings, not user input. */}
          {/* eslint-disable-next-line @eslint-react/dom-no-dangerously-set-innerhtml */}
          <span dangerouslySetInnerHTML={thankYouContent()} />
        </Card.Body>
      </Card>
    </Col>
  </Row>
);

export default ContactFormSuccess;
