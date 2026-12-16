import { RouteComponentProps } from "react-router-dom";
import { RouteComponentPropsType } from "_common/utils/RouteUtils";

import { Component } from "react";
import { inject, observer } from "mobx-react";

import SessionList from "../Session/SessionList";
import { UserStore } from "_common/stores/UserStore";
import style from "./HomeScreen.module.scss";
import { action, makeObservable, observable, runInAction } from "mobx";
import { Redirect } from "react-router";
import { Button, Modal } from "react-bootstrap";
import { NavigationBar } from "../Screen/NavigationBar";

export const SessionListScreenNavbar = (props: RouteComponentProps) => (
  <NavigationBar
    {...props}
    mobileBack={true}
    desktopBack={false}
    title={window.gettext("SESSION_LIST")}
  />
);

type PropType = {
  userStore: UserStore;
} & RouteComponentPropsType<
  {
    uuid: string;
  },
  { redirected?: boolean }
>;

@inject("userStore")
@observer
export class SessionListScreen extends Component<PropType> {
  @observable showModalConfirm: any = false;

  componentDidMount() {
    void this.props.userStore.loadRatingListForUuid(
      this.props.match.params.uuid,
    );
    const redirected = Boolean(this.props.history.location.state?.redirected);
    runInAction(() => {
      this.showModalConfirm = redirected;
    });
    void this.props.userStore.loadUserProfile(this.props.match.params.uuid);
  }

  @action
  onCloseRedirectModal = () => {
    this.props.history.push(this.props.location.pathname);
    this.showModalConfirm = false;
  };

  render() {
    const uuid: string = this.props.match.params.uuid;
    const isManager: boolean = this.props.userStore.isManager(uuid);
    const onViewSession = (uid: string, sid: string): void => {
      this.props.history.push(`/session/${uid}/view/${sid}`);
    };
    const userProfile = this.props.userStore.profile!.profile;

    if (this.props.userStore.error) {
      return (
        <Redirect to={{ pathname: `/home`, state: { redirected: true } }} />
      );
    }

    return (
      <div className={style.mobileContent}>
        <Modal
          show={this.showModalConfirm}
          centered={true}
          onHide={this.onCloseRedirectModal}
          animation={false}
          dialogAs={Modal.Dialog}
        >
          <Modal.Body>
            {window.gettext("REDIRECT_NON_EXISTING_SESSION")}
          </Modal.Body>
          <Modal.Footer>
            <Button variant="link" onClick={this.onCloseRedirectModal}>
              {window.gettext("Close")}
            </Button>
          </Modal.Footer>
        </Modal>

        <SessionList
          language={userProfile.active_language}
          uuid={uuid}
          isManager={isManager}
          onViewSession={onViewSession}
          ratings={this.props.userStore.ratings.get(uuid)}
          userProfile={userProfile}
        />
      </div>
    );
  }
  constructor(...args: any[]) {
    super(args[0]);
    makeObservable(this);
  }
}
