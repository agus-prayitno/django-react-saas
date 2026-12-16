import { inject, observer } from "mobx-react";
import { Component } from "react";
import { Redirect } from "react-router-dom";
import LoginForm from "_common/components/LoginForm";
import Services from "_common/services/Services";
import { IUserService } from "_common/services/UserService";
import { UserStore } from "_common/stores/UserStore";
import { RouteComponentPropsType } from "_common/utils/RouteUtils";

@inject("service", "user", "userStore")
@observer
export class AdminLogin extends Component<
  {
    user: IUserService;
    service: Services;
    userStore: UserStore;
  } & RouteComponentPropsType<
    {
      company_uuid?: string;
    },
    {}
  >
> {
  constructor(props: any) {
    super(props);
    props.userStore.loadProfile();
  }

  onLogin = (email: string, password: string) => {
    void this.props.userStore.login(email, password, true);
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
      true,
    );
  };

  render() {
    if (
      this.props.service.tokens.isLoggedIn &&
      this.props.userStore.userProfile
    ) {
      const profile = this.props.userStore.userProfile;
      if (profile.profile && profile.profile.hr_user) {
        return (
          <Redirect to={`/home/company/show/${profile.profile.company}`} />
        );
      } else if (profile.profile && profile.profile.demo_admin) {
        return <Redirect to={`/home`} />;
      }
    }

    return (
      <LoginForm
        title={window.gettext("Admin login")}
        error={this.props.userStore.error}
        onLogin={this.onLogin}
        onLoginWithCompanyId={this.onLoginWithCompanyId}
        companyId={this.props.match.params.company_uuid}
      />
    );
  }
}

export default AdminLogin;
