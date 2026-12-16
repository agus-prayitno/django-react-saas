import { makeObservable, observable, action } from "mobx";
import { observer } from "mobx-react";
import { Component } from "react";
import { Button, Form } from "react-bootstrap";
import { Link } from "react-router-dom";
import style from "./AuthPage.module.scss";

@observer
export class LoginForm extends Component<
  {
    title?: string;
    error?: string;
    companyId?: string;
    onLogin: (email: string, password: string) => void;
    onLoginWithCompanyId: (
      companyId: string,
      employeeId: string,
      password: string,
    ) => void;
  },
  any
> {
  @observable email = "";
  @observable employeeId = "";
  @observable password = "";

  onLogin = (e: React.SyntheticEvent) => {
    e.preventDefault();
    this.props.onLogin(this.email, this.password);
  };

  @action
  onChangeEmployee = (e: React.ChangeEvent<HTMLInputElement>) => {
    this.employeeId = e.target.value;
  };

  @action
  onChangeEmail = (e: React.ChangeEvent<HTMLInputElement>) => {
    this.email = e.target.value;
  };

  @action
  onChangePassword = (e: React.ChangeEvent<HTMLInputElement>) => {
    this.password = e.target.value;
  };

  onLoginWithCompanyId = (e: React.SyntheticEvent) => {
    e.preventDefault();

    this.props.onLoginWithCompanyId(
      this.props.companyId!,
      this.employeeId,
      this.password,
    );
  };

  render() {
    const pageTitle = this.props.title ? <h1>{this.props.title}</h1> : "";

    return (
      <div>
        <div className={style.authLoginBackground} />
        <div className={style.loginForm}>
          <strong className={style.appName}>Team Sessions Demo</strong>

          <div className={style.loginErrors}>
            {this.props.error && <p>{window.gettext(this.props.error)}</p>}
          </div>

          {this.props.companyId ? (
            <Form onSubmit={this.onLoginWithCompanyId}>
              {pageTitle}

              <Form.Group controlId="formEmployeeId">
                <Form.Control
                  type="text"
                  placeholder={window.gettext(
                    "LOGIN.ENTER_EMPLOYEE_ID_PLACEHOLDER",
                  )}
                  onChange={this.onChangeEmployee}
                  value={this.employeeId}
                />
              </Form.Group>

              <Form.Group controlId="formPassword-company">
                <Form.Control
                  type="password"
                  placeholder={window.gettext(
                    "LOGIN.ENTER_PASSWORD_PLACEHOLDER",
                  )}
                  onChange={this.onChangePassword}
                  value={this.password}
                />
              </Form.Group>

              <Link to={`/reset`} className={style.resetPasswordUrl}>
                {window.gettext("Forgot your password?")}
              </Link>

              <Button variant="primary" type="submit" block={true}>
                {window.gettext("Login")}
              </Button>
            </Form>
          ) : (
            <Form onSubmit={this.onLogin}>
              {pageTitle}

              <Form.Group controlId="formEmail">
                <Form.Control
                  type="email"
                  placeholder={window.gettext("Enter your E-mail")}
                  onChange={this.onChangeEmail}
                  value={this.email}
                />
              </Form.Group>

              <Form.Group controlId="formPassword-email">
                <Form.Control
                  type="password"
                  placeholder={window.gettext("Enter your password")}
                  onChange={this.onChangePassword}
                  value={this.password}
                />
              </Form.Group>

              <Link to={`/reset`} className={style.resetPasswordUrl}>
                {window.gettext("Forgot your password?")}
              </Link>

              <Button variant="primary" type="submit" block={true}>
                {window.gettext("Login")}
              </Button>
            </Form>
          )}
        </div>
      </div>
    );
  }
  constructor(...args: any[]) {
    super(args[0]);
    makeObservable(this);
  }
}

export default LoginForm;
