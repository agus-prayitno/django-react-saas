import { observer, Provider } from "mobx-react";
import { makeObservable, observable, runInAction } from "mobx";
import { Component } from "react";
import { BrowserRouter as Router, Route, Switch } from "react-router-dom";
import { CompatRouter } from "react-router-dom-v5-compat";
import { ResetAdminPassword } from "_common/components/ResetPassword";
import { ResetPasswordConfirm } from "_common/components/ResetPasswordConfirm";
import { ResetPasswordInstructions } from "_common/components/ResetPasswordInstructions";
import { LoadingScreen } from "_common/components/LoadingScreen";
import { ErrorScreen } from "_common/components/ErrorScreen";
import { ChangePassword } from "./ChangePassword/ChangePassword";
import { ChangeLanguage } from "./ChangeLanguage/ChangeLanguage";
import { AdminLogin } from "./Login/AdminLogin";
import { SentryErrorBoundary } from "_common/components/SentryErrorBoundary";
import Home from "./Home/Home";
import Services from "_common/services/Services";
import { UserServiceFactory } from "../services/UserService";
import { PrivateRoute } from "_common/components/PrivateRoute";
import { UserStore } from "_common/stores/UserStore";
import { NotFound } from "_common/components/ErrorPages/NotFound";

const service = new Services();
const userServiceFactory = new UserServiceFactory();
const userStore = new UserStore(
  service.tokens,
  service.user,
  service.relationship,
  service.rating,
  service.language,
  service.sessionMemo,
);

const LANGUAGE_NOT_LOADED = "not_loaded";
const LANGUAGE_LOADED = "loaded";
const LANGUAGE_ERROR = "error";

declare global {
  // tslint:disable-next-line:interface-name
  interface Window {
    gettext: any;
  }
}

@observer
export class App extends Component {
  @observable languageLoaded = LANGUAGE_NOT_LOADED;

  componentDidMount() {
    void this.loadLanguage();
  }

  async loadLanguage() {
    try {
      await service.language.refreshLanguage();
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
            service={service}
            http={service.http}
            session={service.session}
            company={service.company}
            user={service.user}
            tokens={service.tokens}
            userServiceFactory={userServiceFactory}
            language={service.language}
          >
            <Router>
              <CompatRouter>
                <Switch>
                  <Route exact={true} path="/" component={AdminLogin} />
                  <Route
                    exact={true}
                    path="/login/:company_uuid/"
                    component={AdminLogin}
                  />
                  <Route path="/reset" component={ResetAdminPassword} />
                  <Route
                    path="/reset_instructions"
                    component={ResetPasswordInstructions}
                  />
                  <Route
                    path="/reset_confirm/:user_id/:token"
                    component={ResetPasswordConfirm}
                  />

                  <Route path="/change" component={ChangePassword} />
                  <Route path="/language" component={ChangeLanguage} />

                  <PrivateRoute
                    userStore={userStore}
                    path="/home"
                    component={Home}
                  />
                  <Route path="*" component={NotFound} />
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

export default App;
