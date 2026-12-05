import { inject, observer } from "mobx-react";
import { Component } from "react";
import { Link } from "react-router-dom";
import { Form } from "react-bootstrap";
import style from "./AuthPage.module.scss";

import XButton from "../public/xbutton_03.png";

@inject("service")
@observer
export class ResetPasswordInstructions extends Component<any, any> {
  render() {
    return (
      <div className={style.authLoginBackground}>
        <Form className={`${style.loginForm} ${style.passwordResetForm}`}>
          <Link to={`/`} className={style.closeButton}>
            <img src={XButton} />
          </Link>
          <div className={style.instructionText}>
            {window.gettext(
              "An email has been sent to your registered e-mail account containing instructions on how to reset your password.  Please check your e-mail.",
            )}
          </div>
        </Form>
      </div>
    );
  }
}

// For lazy loading purposes
export default ResetPasswordInstructions;
