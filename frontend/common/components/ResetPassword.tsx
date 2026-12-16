import { makeObservable, observable, action, runInAction } from "mobx";
import { inject, observer } from "mobx-react";
import { Component } from "react";
import { Button, Form } from "react-bootstrap";
import { Link } from "react-router-dom";
import AuthService from "_common/services/AuthService";
import style from "./AuthPage.module.scss";

import XButton from "../public/xbutton_03.png";
import Services from "_common/services/Services";
import { RouteComponentPropsType } from "_common/utils/RouteUtils";

type ResetPasswordProperty = {
  service?: Services;
  admin?: boolean;
};

@inject("service")
@observer
export class ResetPassword extends Component<
  ResetPasswordProperty & RouteComponentPropsType,
  any
> {
  @observable email = "";
  @observable message = "";

  auth: AuthService;

  constructor(props: any) {
    super(props);
    makeObservable(this);
    this.auth = props.service.auth;
  }

  @action
  resetPassword = async (event: React.SyntheticEvent) => {
    event.preventDefault();
    const postData = {
      bounceback_url: this.props.admin ? "admin" : "client",
      email: this.email,
    };

    try {
      const json = await this.auth.resetRequest(postData);
      if (json.detail) {
        this.props.history.push("/reset_instructions");
      } else if (json.email) {
        runInAction(() => {
          this.message = json.email as string;
        });
      } else if (json.ip_message) {
        runInAction(() => {
          this.message = json.ip_message as string;
        });
      } else if (json.company_error) {
        runInAction(() => {
          this.message = json.company_error as string;
        });
      }

      // Redirect goes here.
    } catch (error: any) {
      // not implemented
    }
  };

  @action
  onChangeEmail = (e: React.ChangeEvent<HTMLInputElement>) => {
    this.email = e.target.value;
  };

  resetMessage = () => {
    return {
      __html: window.gettext(
        "Please enter your registered e-mail address.  We'll send you an email containing instructions on resetting your password.",
      ),
    };
  };

  render() {
    return (
      <div className={style.authLoginBackground}>
        <Form
          onSubmit={(e) => void this.resetPassword(e)}
          className={`${style.loginForm} ${style.passwordResetForm}`}
        >
          <Link to={`/`} className={style.closeButton}>
            <img src={XButton} />
          </Link>

          <h4>{window.gettext("Reset Password")}</h4>
          {/* The markup comes from our own translated string, not user input. */}
          {/* eslint-disable-next-line @eslint-react/dom-no-dangerously-set-innerhtml */}
          <p dangerouslySetInnerHTML={this.resetMessage()} />
          <Form.Group controlId="formPassword">
            <Form.Control
              type="email"
              placeholder={window.gettext("E-mail")}
              onChange={this.onChangeEmail}
              value={this.email}
            />
          </Form.Group>
          <div className={`${style.loginErrors}`}>
            {window.gettext(this.message)}
          </div>
          <Button variant="primary" type="submit">
            {window.gettext("Send")}
          </Button>
        </Form>
      </div>
    );
  }
}

export const ResetClientPassword = (props: RouteComponentPropsType<{}, {}>) => (
  <ResetPassword {...props} admin={false} />
);

export const ResetAdminPassword = (props: RouteComponentPropsType<{}, {}>) => (
  <ResetPassword {...props} admin={true} />
);

export default ResetPassword;
