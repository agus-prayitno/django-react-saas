import { observer, Provider } from "mobx-react";
import { makeObservable, observable, runInAction } from "mobx";
import React, { Component, Suspense } from "react";
import { BrowserRouter as Router, Route, Switch } from "react-router-dom";
import { CompatRouter } from "react-router-dom-v5-compat";

import Services from "_common/services/Services";
import { ClientLogin } from "./Login/ClientLogin";
import { SentryErrorBoundary } from "_common/components/SentryErrorBoundary";
import { PrivateRoute } from "_common/components/PrivateRoute";
import { LoadingScreen } from "_common/components/LoadingScreen";

import { UserServiceFactory } from "_common/services/UserService";
import { UserStore } from "_common/stores/UserStore";
import { ViewStore } from "_common/stores/ViewStore";

const HomeScreen = React.lazy(() => import("./Screen/HomeScreen"));
const ResetClientPassword = React.lazy(
  () => import("_common/components/ResetPassword"),
);
const ResetPasswordConfirm = React.lazy(
  () => import("_common/components/ResetPasswordConfirm"),
);
const ResetPasswordInstructions = React.lazy(
  () => import("_common/components/ResetPasswordInstructions"),
);
const ErrorScreen = React.lazy(() => import("_common/components/ErrorScreen"));

const services = new Services();
const userServiceFactory = new UserServiceFactory();

const userStore = new UserStore(
  services.tokens,
  services.user,
  services.relationship,
  services.rating,
  services.language,
  services.sessionMemo,
);
const viewStore = new ViewStore();

const LANGUAGE_NOT_LOADED = "not_loaded";
const LANGUAGE_LOADED = "loaded";
const LANGUAGE_ERROR = "error";

@observer
export class App extends Component {
  @observable languageLoaded = LANGUAGE_NOT_LOADED;

  componentDidMount() {
    void this.loadLanguage();
  }

  async loadLanguage() {
    try {
      await services.language.refreshLanguage();
      runInAction(() => {
        this.languageLoaded = LANGUAGE_LOADED;
      });
    } catch (_error) {
      runInAction(() => {
        this.languageLoaded = LANGUAGE_ERROR;
      });
    }
  }

  render() {
    if (this.languageLoaded === LANGUAGE_LOADED) {
      return (
        <SentryErrorBoundary userStore={userStore}>
          <Provider
            userStore={userStore}
            viewStore={viewStore}
            service={services}
            user={services.user}
            relationship={services.relationship}
            session={services.session}
            tokens={services.tokens}
            userServiceFactory={userServiceFactory}
            rating={services.rating}
            language={services.language}
            graph={services.graph}
          >
            <Router>
              <CompatRouter>
                <Switch>
                  <Route exact={true} path="/" component={ClientLogin} />
                  <Route
                    exact={true}
                    path="/login/:company_uuid/"
                    component={ClientLogin}
                  />
                  <Route
                    path="/reset"
                    component={WaitingComponent(ResetClientPassword)}
                  />
                  <Route
                    path="/reset_instructions"
                    component={WaitingComponent(ResetPasswordInstructions)}
                  />
                  <Route
                    path="/activate/:user_id/:token"
                    component={WaitingComponent(ResetPasswordConfirm)}
                  />
                  <Route
                    path="/reset_confirm/:user_id/:token"
                    component={WaitingComponent(ResetPasswordConfirm)}
                  />
                  <PrivateRoute
                    userStore={userStore}
                    path="/home"
                    component={WaitingComponent(HomeScreen)}
                  />
                  <PrivateRoute
                    userStore={userStore}
                    path="/people"
                    component={WaitingComponent(HomeScreen)}
                  />
                  <PrivateRoute
                    userStore={userStore}
                    path="/profile"
                    component={WaitingComponent(HomeScreen)}
                  />
                  <PrivateRoute
                    userStore={userStore}
                    path="/faq"
                    component={WaitingComponent(HomeScreen)}
                  />
                  <PrivateRoute
                    userStore={userStore}
                    path="/dashboard_faq"
                    component={WaitingComponent(HomeScreen)}
                  />
                  <PrivateRoute
                    userStore={userStore}
                    path="/session"
                    component={WaitingComponent(HomeScreen)}
                  />
                  <PrivateRoute
                    userStore={userStore}
                    path="/dashboard"
                    component={WaitingComponent(HomeScreen)}
                  />
                  <PrivateRoute
                    userStore={userStore}
                    path="*"
                    component={WaitingComponent(HomeScreen)}
                  />
                </Switch>
              </CompatRouter>
            </Router>
          </Provider>
        </SentryErrorBoundary>
      );
    } else if (this.languageLoaded === LANGUAGE_ERROR) {
      return <ErrorScreen />;
    } else {
      return <LoadingScreen />;
    }
  }
  constructor(...args: any[]) {
    super(args[0]);
    makeObservable(this);
  }
}

function WaitingComponent<P extends object>(C: React.ComponentType<P>) {
  return (props: P) => (
    <Suspense fallback={<LoadingScreen />}>
      <C {...props} />
    </Suspense>
  );
}

export default App;
