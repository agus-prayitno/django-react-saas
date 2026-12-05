import { observer } from "mobx-react";
import { Component } from "react";
import { Route, Redirect, RouteProps } from "react-router-dom";
import { UserStore, LoginMethod } from "_common/stores/UserStore";

interface IPrivateRouteProps extends RouteProps {
  userStore: UserStore;
}

@observer
export class PrivateRoute extends Component<IPrivateRouteProps, any> {
  render() {
    const { component, ...rest } = this.props;
    const store: UserStore = this.props.userStore;
    if (store.isLoggedIn) {
      return <Route {...this.props} />;
    } else {
      return (
        <Route
          {...rest}
          // tslint:disable-next-line:jsx-no-lambda
          render={() => (
            <Redirect
              to={{
                pathname:
                  store.loginMethod === LoginMethod.COMPANY
                    ? `/login/${store.companyId}`
                    : "/",
                state: { from: rest.location },
              }}
            />
          )}
        />
      );
    }
  }
}
