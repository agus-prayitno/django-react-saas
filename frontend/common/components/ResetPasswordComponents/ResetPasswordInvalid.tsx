import { Component } from "react";
import style from "../AuthPage.module.scss";
import { Form, Button } from "react-bootstrap";
import { inject, observer } from "mobx-react";
import { makeObservable, observable, action, runInAction } from "mobx";
import AuthService from "_common/services/AuthService";

@inject("service")
@observer
export class ResetPasswordInvalid extends Component<any, any> {
  @observable email = "";
  @observable message = "";

  auth: AuthService;

  constructor(props: any) {
    super(props);
    makeObservable(this);
    this.auth = props.service.auth;
  }

  @action
  resendPassword = async (event: React.SyntheticEvent) => {
    event.preventDefault();
    const postData = {
      bounceback_url: window.location.protocol + "//" + window.location.host,
      email: this.email,
    };

    const json = await this.auth.resetRequest(postData);
    if (json.detail) {
      this.props.history.push("/reset_instructions");
    } else if (json.email) {
      runInAction(() => {
        this.message = json.email as string;
      });
    }
  };

  onChangeEmail = (e: React.ChangeEvent<HTMLInputElement>) => {
    this.email = e.target.value;
  };

  render() {
    return (
      <div className={style.authLoginBackground}>
        <Form
          onSubmit={(e) => void this.resendPassword(e)}
          className={`${style.loginForm} ${style.passwordResetForm}`}
        >
          <p>{window.gettext("Sorry your token is invalid or expired!")}</p>
          <p>
            {window.gettext("We will need to resend your authentication email")}
          </p>
          <Form.Group controlId="formPassword">
            <Form.Control
              type="email"
              placeholder={window.gettext("Email")}
              onChange={this.onChangeEmail}
            />
          </Form.Group>
          <div className={style.loginErrors}>
            {window.gettext(this.message)}
          </div>
          <Button variant="primary" type="submit">
            {window.gettext("Resend Email")}
          </Button>
        </Form>
      </div>
    );
  }
}
