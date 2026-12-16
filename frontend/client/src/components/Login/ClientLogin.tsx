import { inject, observer } from "mobx-react";
import { Component } from "react";
import { Redirect } from "react-router-dom";
import Services from "_common/services/Services";
import { UserStore } from "_common/stores/UserStore";
import { get } from "lodash";
import { RouteComponentPropsType } from "_common/utils/RouteUtils";
import LoginForm from "_common/components/LoginForm";

@inject("service", "userStore")
@observer
export class ClientLogin extends Component<
  {
    userStore: UserStore;
    service: Services;
    employeeId?: string;
  } & RouteComponentPropsType<
    {
      company_uuid?: string;
    },
    {}
  >,
  {}
> {
  onLogin = (email: string, password: string) => {
    void this.props.userStore.login(email, password);
  };

  onLoginWithCompanyId = (
    companyId: string,
    employeeId: string,
    password: string,
  ) => {
    void this.props.userStore.loginWithCompanyId(
      companyId,
      employeeId,
      password,
    );
  };

  render() {
    if (this.props.service.tokens.isLoggedIn) {
      return (
        <Redirect
          to={get(this.props, "history.location.state.from", "/home")}
        />
      );
    }

    return (
      <LoginForm
        error={this.props.userStore.error}
        onLogin={this.onLogin}
        onLoginWithCompanyId={this.onLoginWithCompanyId}
        companyId={this.props.match.params.company_uuid}
      />
    );
  }
}

export default ClientLogin;
