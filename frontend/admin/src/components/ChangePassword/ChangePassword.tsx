import { inject, observer } from "mobx-react";
import { ChangeEvent, Component, FormEvent } from "react";
import { Button, Container, Form } from "react-bootstrap";
import { makeObservable, observable, action, runInAction } from "mobx";
import AuthService from "_common/services/AuthService";

@inject("service")
@observer
export class ChangePassword extends Component<any, any> {
  @observable oldPassword = "";
  @observable password = "";
  @observable passwordConfirm = "";
  @observable error = "";
  @observable message = "";

  auth: AuthService;

  constructor(props: any) {
    super(props);
    makeObservable(this);

    this.auth = props.service.auth;
  }

  @action
  changePassword = async (event: FormEvent) => {
    event.preventDefault();
    const postData = {
      old_password: this.oldPassword,
      password: this.password,
      password_confirm: this.passwordConfirm,
    };

    try {
      const response = await this.auth.changePassword(postData);
      const json = await response.json();
      runInAction(() => {
        this.message = json.detail;
      });
    } catch (error: any) {
      // Not Implemented
    }
  };

  @action
  onChangeOldPassword = (
    e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>,
  ) => {
    this.oldPassword = e.target.value;
  };

  @action
  onChangePassword = (
    e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>,
  ) => {
    this.password = e.target.value;
  };

  @action
  onChangeConfirmPassword = (
    e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>,
  ) => {
    this.passwordConfirm = e.target.value;
  };

  render() {
    return (
      <Container
        className="justify-content-md-center text-center"
        style={{ alignItems: "center" }}
      >
        <Form
          style={{ maxWidth: "300px", width: "100%", margin: "0 auto" }}
          onSubmit={(e) => void this.changePassword(e)}
        >
          {this.error && <p>{this.error}</p>}
          <Form.Group controlId="oldPassword">
            <Form.Control
              type="password"
              placeholder="Old Password"
              onChange={this.onChangeOldPassword}
              value={this.oldPassword}
            />
          </Form.Group>
          <Form.Group controlId="formPassword">
            <Form.Control
              type="password"
              placeholder="Password"
              onChange={this.onChangePassword}
              value={this.password}
            />
          </Form.Group>
          <Form.Group controlId="formPasswordConfirm">
            <Form.Control
              type="password"
              placeholder="Confirm Password"
              onChange={this.onChangeConfirmPassword}
              value={this.passwordConfirm}
            />
          </Form.Group>
          {this.message}
          <Button variant="primary" type="submit">
            Submit
          </Button>
        </Form>
      </Container>
    );
  }
}

export default ChangePassword;
