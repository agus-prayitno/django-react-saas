import { inject, observer } from "mobx-react";
import { UserStore } from "_common/stores/UserStore";
import { ViewStore } from "_common/stores/ViewStore";
import { ProfileSidebar } from "../Profile/ProfileSidebar";
import { Modal, Col } from "react-bootstrap";
import { RouteComponentPropsType } from "_common/utils/RouteUtils";
import { Route, Switch } from "react-router-dom";

import style from "./HomeScreen.module.scss";

export const Sidebar = () => (
  <Switch>
    <Route path="/session/:uuid" component={SidebarComponent} />
    <Route
      path="/profile/edit"
      // tslint:disable-next-line: jsx-no-lambda
      render={() => <div />}
    />
    <Route
      path="/profile/photo"
      // tslint:disable-next-line: jsx-no-lambda
      render={() => <div />}
    />
    <Route path="/" component={SidebarComponent} />
  </Switch>
);

const SidebarComponent = inject(
  "userStore",
  "viewStore",
)(
  observer(
    (
      props: RouteComponentPropsType<{ uuid?: string }> & {
        userStore?: UserStore;
        viewStore?: ViewStore;
      },
    ) => {
      const uuid = props.match.params.uuid;

      return props.viewStore!.desktop ? (
        <Col lg={2} className={style.sideBar}>
          <ProfileSidebar
            profile={
              uuid !== undefined
                ? props.match.params.uuid!
                : props.userStore!.userProfile!.profile
            }
          />
        </Col>
      ) : (
        <Modal
          show={props.viewStore!.showSidebar}
          className={style.sideBar}
          dialogClassName={style.sideBarDialog}
          backdropClassName={style.sideBarBackdrop}
          onHide={props.viewStore!.onToggleSidebar}
          animation={false}
          dialogAs={Modal.Dialog}
        >
          <ProfileSidebar profile={props.userStore!.userProfile!.profile} />
        </Modal>
      );
    },
  ),
);
