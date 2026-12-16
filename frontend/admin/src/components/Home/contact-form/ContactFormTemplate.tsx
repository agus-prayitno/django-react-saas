import { FunctionComponent } from "react";
import { Row, Col, Card, Form, Button } from "react-bootstrap";
import style from "./ContactFormTemplate.module.scss";
import faqStyle from "../Faq.module.scss";

type ContactFormTemplateProps = {
  onSubmit: any;
  setContactContent: any;
  contactContent: string;
  isWaitingForResponse: boolean;
};

const contactInstructions = () => {
  return { __html: window.gettext("CONTACT-FORM-CONTENTS") };
};

const getSection = () => {
  return {
    __html: window.gettext("FAQ_ADMIN_SECTION"),
  };
};

const ContactFormTemplate: FunctionComponent<ContactFormTemplateProps> = ({
  onSubmit,
  setContactContent,
  isWaitingForResponse,
}) => (
  <Row className={faqStyle.faqPage}>
    <Col>
      <Card>
        <Card.Body>
          <Card.Title>{window.gettext("HELP-PAGE")}</Card.Title>
          <Form>
            <br />
            <h5>{window.gettext("FREQUENTLY-ASKED-QUESTIONS")}</h5>
            <br />
            {/* The markup comes from our own translated strings, not user input. */}
            {/* eslint-disable-next-line @eslint-react/dom-no-dangerously-set-innerhtml */}
            <p dangerouslySetInnerHTML={getSection()} />

            <h6>{window.gettext("HELP-IF-PROBLEM-PERSISTS")}</h6>

            <br />

            {/* The markup comes from our own translated strings, not user input. */}
            {/* eslint-disable-next-line @eslint-react/dom-no-dangerously-set-innerhtml */}
            <div dangerouslySetInnerHTML={contactInstructions()} />

            <Form.Group controlId="exampleForm.ControlTextarea1">
              <Form.Control
                as="textarea"
                placeholder={window.gettext("CONTACT-TEXTAREA-HELP-TEXT")}
                onChange={setContactContent}
                className={style.contactContents}
              />
              {window.gettext("CONTACT-FORM-CONTENT-HELP")}
              <br />
            </Form.Group>

            <Button
              variant="primary"
              type="button"
              onClick={onSubmit}
              disabled={isWaitingForResponse}
            >
              {window.gettext("CONTACT-SEND")}
            </Button>
          </Form>
        </Card.Body>
      </Card>
    </Col>
  </Row>
);

export default ContactFormTemplate;
