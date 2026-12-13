import { makeObservable, observable, action, runInAction } from "mobx";
import { inject, observer } from "mobx-react";
import { Component } from "react";
import { Link, Route, Switch } from "react-router-dom";
import { ITokenService } from "_common/services/TokenService";
import FontAwesomeIcon from "_common/components/FontAwesomeIcon";
import CompanyDetail from "./CompanyDetail";
import CompanyEdit from "./CompanyEdit";
import UserDetail from "./UserDetail";
import CompanyList from "./CompanyList";
import CSVUpload from "./CSVUpload";
import ContactForm from "./ContactForm";

import homeStyle from "./Home.module.scss";
import { Nav, Button, Row, Container } from "react-bootstrap";
import { IUserService } from "_common/services/UserService";
import Services from "_common/services/Services";
import { UserStore } from "_common/stores/UserStore";
import { NotFound } from "_common/components/ErrorPages/NotFound";

@inject("user", "service", "userStore")
@observer
export class Home extends Component<
  {
    user: IUserService;
    service: Services;
    userStore: UserStore;
    history: any;
  },
  any
> {
  @observable error = "";

  @observable userStatusLoaded = false;
  profile;

  tokens: ITokenService;

  constructor(props) {
    super(props);
    makeObservable(this);

    this.tokens = props.service.tokens;
  }

  @action
  async componentDidMount() {
    this.profile = await this.props.user.getProfile();
    runInAction(() => {
      this.userStatusLoaded = true;
    });
    if (!(this.profile.profile.hr_user || this.profile.profile.demo_admin)) {
      this.props.userStore.logout();
      this.props.history.push("/");
    }
  }

  /**
   * Event handler for when the user decides to logout
   */
  onLogout = () => {
    this.props.userStore.logout();
    this.props.service.language.refreshLanguage();
  };

  render() {
    let companyLink = <div />;

    if (this.userStatusLoaded) {
      if (this.profile.profile.hr_user) {
        companyLink = (
          <Link to={`/home/company/show/${this.profile.profile.company}`}>
            <FontAwesomeIcon icon={"fa-building"} />
            {window.gettext("ADMIN_HOME")}{" "}
            <span className="sr-only">(current)</span>
          </Link>
        );
      } else if (this.profile.profile.demo_admin) {
        companyLink = (
          <Link to="/home">
            <FontAwesomeIcon icon={"fa-building"} />
            {window.gettext("ADMIN_HOME")}{" "}
            <span className="sr-only">(current)</span>
          </Link>
        );
      }

      return (
        <Container fluid={true} className="p-0">
          <header className={homeStyle.appHeader}>
            <strong className={homeStyle.brandName}>Team Sessions Demo</strong>
          </header>
          <Row className={homeStyle.appBody}>
            <div className={homeStyle.sidebar}>
              <div>
                <Nav>
                  <Nav.Item className={homeStyle.navItem}>
                    {companyLink}
                  </Nav.Item>
                  <Nav.Item className={homeStyle.navItem}>
                    <Link to="/home/contact">
                      <FontAwesomeIcon icon={"fa-envelope-square"} />
                      {window.gettext("HELP-PAGE")}{" "}
                      <span className="sr-only">(current)</span>
                    </Link>
                  </Nav.Item>
                  <Nav.Item className={homeStyle.navItem}>
                    <Button
                      variant="link"
                      onClick={this.onLogout}
                      className="border-0 rounded-0"
                    >
                      <FontAwesomeIcon icon={"fa-sign-out-alt"} />
                      {window.gettext("Log out")}{" "}
                      <span className="sr-only">(current)</span>
                    </Button>
                  </Nav.Item>
                </Nav>
              </div>
            </div>
            <div className={homeStyle.main}>
              <Switch>
                <Route exact={true} path="/home" component={CompanyList} />
                <Route
                  exact={true}
                  path="/home/company/create"
                  component={CompanyEdit}
                />
                <Route
                  exact={true}
                  path="/home/company/:uuid/edit"
                  component={CompanyEdit}
                />
                <Route
                  exact={true}
                  path="/home/company/csvUpload/:uuid/"
                  component={CSVUpload}
                />
                <Route
                  exact={true}
                  path="/home/company/show/:uuid"
                  component={CompanyDetail}
                />
                <Route
                  exact={true}
                  path="/home/company/:companyId/user/create"
                  component={UserDetail}
                />
                <Route
                  exact={true}
                  path="/home/company/:companyId/user/:uuid/edit"
                  component={UserDetail}
                />
                <Route
                  exact={true}
                  path="/home/contact"
                  component={ContactForm}
                />
                <Route path="*" component={NotFound} />
              </Switch>
            </div>
          </Row>
        </Container>
      );
    } else {
      return <span />;
    }
  }
}

export default Home;
