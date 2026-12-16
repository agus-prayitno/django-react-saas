import { makeObservable, observable, action, runInAction } from "mobx";
import { inject, observer } from "mobx-react";
import { Component } from "react";
import AuthService from "_common/services/AuthService";
import { ResetPasswordValid } from "./ResetPasswordComponents/ResetPasswordValid";
import { ResetPasswordInvalid } from "./ResetPasswordComponents/ResetPasswordInvalid";

@inject("service")
@observer
export class ResetPasswordConfirm extends Component<any, any> {
  @observable token = "";
  @observable userId = "";
  @observable validToken = false;
  auth: AuthService;

  constructor(props: any) {
    super(props);
    makeObservable(this);
    this.auth = props.service.auth;
    this.token = this.props.match.params.token;
    this.userId = this.props.match.params.user_id;
  }

  componentDidMount(): void {
    void this.checkValidToken();
  }

  @action
  checkValidToken = async () => {
    const postData = {
      token: this.token,
      userid: this.userId,
    };
    const json = await this.auth.validateDjangoToken(postData);
    if (json.is_valid) {
      runInAction(() => {
        this.validToken = json.is_valid as boolean;
      });
    }
  };

  render() {
    if (this.validToken) {
      return (
        <ResetPasswordValid
          id={this.userId}
          token={this.token}
          history={this.props.history}
          location={this.props.location}
        />
      );
    } else {
      return <ResetPasswordInvalid history={this.props.history} />;
    }
  }
}

export default ResetPasswordConfirm;
