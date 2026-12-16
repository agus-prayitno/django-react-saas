import style from "../AuthPage.module.scss";
import { Component } from "react";
import { Button, Form } from "react-bootstrap";
import { makeObservable, observable, action, runInAction } from "mobx";
import { inject, observer } from "mobx-react";
import AuthService from "_common/services/AuthService";
import { ITokenService } from "_common/services/TokenService";

@inject("service", "userStore")
@observer
export class ResetPasswordValid extends Component<any, any> {
  @observable token = "";
  @observable password = "";
  @observable passwordConfirm = "";
  @observable message = "";
  @observable userId = "";
  @observable activateView = false;

  auth: AuthService;
  tokens: ITokenService;

  constructor(props: any) {
    super(props);
    makeObservable(this);
    this.auth = props.service.auth;
    this.userId = this.props.id;
    this.token = this.props.token;
    this.tokens = props.service.tokens;
    if (this.props.location.pathname.match(/activate/)) {
      this.activateView = true;
    }
  }

  @action
  onChangePassword = (e: React.ChangeEvent<HTMLInputElement>) => {
    this.password = e.target.value;
  };

  @action
  onChangeConfirmPassword = (e: React.ChangeEvent<HTMLInputElement>) => {
    this.passwordConfirm = e.target.value;
  };

  @action
  resetPassword = async (event: React.SyntheticEvent) => {
    event.preventDefault();
    const postData = {
      password: this.password,
      password_confirm: this.passwordConfirm,
      token: this.token,
      userid: this.userId,
    };

    const json = await this.auth.resetPassword(postData);
    if (json.refresh && json.access) {
      this.tokens.token = {
        access: json.access as string,
        refresh: json.refresh as string,
      };
      if (this.activateView) {
        this.props.history.push("/profile/edit");
      } else {
        await this.props.userStore.loadProfile();
        this.props.history.push("/");
      }
    } else if (json.password) {
      runInAction(() => {
        this.message = json.password as string;
      });
    } else if (json.userid) {
      runInAction(() => {
        this.message = json.userid as string;
      });
    } else if (json.password_confirm) {
      runInAction(() => {
        this.message = json.password_confirm as string;
      });
    } else if (json.token) {
      runInAction(() => {
        this.message = json.token as string;
      });
    } else if (json.non_field_errors) {
      runInAction(() => {
        this.message = json.non_field_errors as string;
      });
    }
  };

  render() {
    return (
      <div className={style.authLoginBackground}>
        <Form
          onSubmit={(e) => void this.resetPassword(e)}
          className={`${style.loginForm} ${style.passwordResetForm}`}
        >
          <h4>
            {this.activateView
              ? window.gettext("Set Password")
              : window.gettext("Reset Password")}
          </h4>
          <p>
            {this.activateView
              ? window.gettext("Please set a password to login.")
              : window.gettext("Please enter a new password.")}
          </p>
          <p>{window.gettext("PASSWORD_COMPLEXITY_RULE")}</p>

          <Form.Group controlId="formPassword">
            <Form.Control
              type="password"
              placeholder={window.gettext("Password")}
              onChange={this.onChangePassword}
              value={this.password}
            />
          </Form.Group>
          <Form.Group controlId="formPasswordConfirm">
            <Form.Control
              type="password"
              placeholder={window.gettext("Password (confirm)")}
              onChange={this.onChangeConfirmPassword}
              value={this.passwordConfirm}
            />
          </Form.Group>
          <div className={style.loginErrors}>
            {window.gettext(this.message)}
          </div>
          <Button variant="primary" type="submit">
            {window.gettext("Set Password")}
          </Button>
        </Form>
      </div>
    );
  }
}
