import { inject, observer } from "mobx-react";
import React from "react";
import { Col } from "react-bootstrap";
import { Route, Switch } from "react-router-dom";
import { NotFound } from "_common/components/ErrorPages/NotFound";
import Services from "_common/services/Services";
import { ITokenService } from "_common/services/TokenService";
import { IUserService } from "_common/services/UserService";
import { UserStore } from "_common/stores/UserStore";
import { ViewStore } from "_common/stores/ViewStore";
import { RouteComponentPropsType } from "_common/utils/RouteUtils";
import { DashboardViewNavbar, DashboardView } from "../Dashboard/DashboardView";
import {
  DashboardFaqScreenNavbar,
  DashboardFaqScreen,
} from "./DashboardFaqScreen";
import { FaqScreenNavbar, FaqScreen } from "./FaqScreen";
import style from "./HomeScreen.module.scss";
import { NotFoundScreenNavbar, NotFoundScreen } from "./NotFoundScreen";
import { PeopleListScreen, PeopleListScreenNavbar } from "./PeopleListScreen";
import {
  ProfileEditScreenNavbar,
  ProfileEditScreen,
} from "./ProfileEditScreen";
import {
  ProfilePhotoScreenNavbar,
  ProfilePhotoScreen,
} from "./ProfilePhotoScreen";
import {
  ProfileViewScreenNavbar,
  ProfileViewScreen,
} from "./ProfileViewScreen";
import {
  ScheduleSessionScreenNavbar,
  ScheduleSessionScreen,
} from "./ScheduleSessionScreen";
import { SearchScreen, SearchScreenNavbar } from "./SearchScreen";
import {
  SessionListScreenNavbar,
  SessionListScreen,
} from "./SessionListScreen";
import { Sidebar } from "./Sidebar";
import {
  ViewSessionScreenNavbar,
  ViewSessionScreen,
} from "./ViewSessionScreen";

interface IHomeScreenPropsType extends RouteComponentPropsType<{}, {}> {
  service: Services;
  userStore: UserStore;
  viewStore: ViewStore;
}

@inject("service", "userStore", "viewStore")
@observer
export class HomeScreen extends React.Component<
  IHomeScreenPropsType & RouteComponentPropsType
> {
  tokens: ITokenService;
  userService: IUserService;

  constructor(props: IHomeScreenPropsType) {
    super(props);

    this.tokens = props.service.tokens;
    this.userService = props.service.user;

    props.userStore.loadProfile();
  }

  render() {
    if (this.props.userStore.userProfile === undefined) {
      return <div />;
    }

    return (
      <div className={`${style.container} px-0 d-flex flex-column`}>
        <Switch>
          <Route component={PeopleListScreenNavbar} path="/home" exact={true} />
          <Route
            component={ScheduleSessionScreenNavbar}
            path={"/session/:uuid"}
            exact={true}
          />
          <Route
            component={SearchScreenNavbar}
            path="/people/search"
            exact={true}
          />
          <Route
            component={SessionListScreenNavbar}
            path={"/session/:uuid/list"}
            exact={true}
          />
          <Route
            component={ProfileEditScreenNavbar}
            path={"/profile/edit"}
            exact={true}
          />
          <Route component={FaqScreenNavbar} path={"/faq"} exact={true} />
          <Route
            component={NotFoundScreenNavbar}
            path={"/dashboard_faq"}
            exact={true}
          />
          <Route
            component={DashboardFaqScreenNavbar}
            path={"/dashboard_faq"}
            exact={true}
          />
          <Route
            component={ProfilePhotoScreenNavbar}
            path={"/profile/photo"}
            exact={true}
          />
          <Route
            component={ProfileViewScreenNavbar}
            path={"/profile/view/:uuid"}
            exact={true}
          />
          <Route
            component={ViewSessionScreenNavbar}
            path={"/session/:uuid/view/:sessionId"}
            exact={true}
          />
          <Route
            component={DashboardViewNavbar}
            path={"/dashboard"}
            exact={true}
          />
          <Route component={NotFoundScreenNavbar} path={"*"} exact={true} />
        </Switch>

        <main className={style.body}>
          <Sidebar key="sidebar" />

          <Col className={`p-0 d-flex flex-column flex-grow-1`}>
            <Switch>
              <Route component={PeopleListScreen} path="/home" exact={true} />
              <Route
                component={ScheduleSessionScreen}
                path={"/session/:uuid"}
                exact={true}
              />
              <Route
                component={SearchScreen}
                path="/people/search"
                exact={true}
              />
              <Route
                component={SessionListScreen}
                path={"/session/:uuid/list"}
                exact={true}
              />
              <Route
                component={ProfileEditScreen}
                path={"/profile/edit"}
                exact={true}
              />
              <Route component={FaqScreen} path={"/faq"} exact={true} />
              <Route
                component={NotFoundScreen}
                path={"/dashboard_faq"}
                exact={true}
              />
              <Route
                component={DashboardFaqScreen}
                path={"/dashboard_faq"}
                exact={true}
              />
              <Route
                component={ProfilePhotoScreen}
                path={"/profile/photo"}
                exact={true}
              />
              <Route
                component={ProfileViewScreen}
                path={"/profile/view/:uuid"}
                exact={true}
              />
              <Route
                component={ViewSessionScreen}
                path={"/session/:uuid/view/:sessionId"}
                exact={true}
              />
              <Route
                component={DashboardView}
                path={"/dashboard"}
                exact={true}
              />
              <Route component={NotFound} path={"*"} exact={true} />
            </Switch>
          </Col>
        </main>
      </div>
    );
  }
}

export default HomeScreen;
