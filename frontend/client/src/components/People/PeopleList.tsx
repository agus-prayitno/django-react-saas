import { action, makeObservable, observable } from "mobx";
import { inject, observer } from "mobx-react";
import { Component } from "react";
import { Button, Col, Modal, Row, Tab, Tabs } from "react-bootstrap";
import FontAwesomeIcon from "_common/components/FontAwesomeIcon";
import { IRelationshipService } from "_common/services/RelationshipService";
import {
  IUserService,
  RelationshipStatus,
  sortProfilesByStatus,
  UserProfile,
  RelationshipData,
} from "_common/services/UserService";
import {
  IGraphService,
  Scale,
  OptionalOffsetType,
  StatisticDataResponse,
} from "_common/services/GraphService";
import { InvitationCard } from "../Profile/InvitationCard";
import { ProfileCard } from "../Profile/ProfileCard";
import { ProfileCardLarge } from "../Profile/ProfileCardLarge";
import { RouteComponentPropsType } from "_common/utils/RouteUtils";
import style from "./PeopleList.module.scss";
import tabStyle from "../Utils/Tabs.module.scss";
import { History } from "history";
import { UserDashboardView } from "../Dashboard/UserDashboardView";
import { LoadingScreen } from "_common/components/LoadingScreen";
import { UserStore } from "_common/stores/UserStore";
import { Link } from "react-router-dom";
import { TitleWithBorder } from "../Title/TitleWithBorder";
import placeholderPhoto from "./nouser-300_300.png";

interface IPeopleListProperty extends RouteComponentPropsType<
  {},
  { redirected?: boolean }
> {
  isDesktop: boolean;
  profile: RelationshipData;
  user?: IUserService;
  relationship?: IRelationshipService;
  graph?: IGraphService;
  userStore: UserStore;
  onRejectInvite: (userId: number) => void;
  onResendInvite: (userId: number) => void;
  onAcceptInvite: (userId: number) => void;
  loadProfile: () => void;
}

enum TabChoice {
  Managers = "managers",
  Subordinates = "subordinates",
}

@inject("user", "relationship", "graph", "userStore")
@observer
export default class PeopleList extends Component<IPeopleListProperty, any> {
  @observable confirmRejectId: number | null = null;
  @observable confirmResendId: number | null = null;
  @observable confirmRemoveId: number | null = null;
  @observable confirmationDialogType: "cancel" | "reject" | null = null;

  @observable showReport: boolean = false;
  @observable reportId: string = "";
  @observable showModelRedirect: any = false;

  graphService: IGraphService;

  constructor(props: IPeopleListProperty) {
    super(props);
    makeObservable(this);
    this.graphService = this.props.graph!;
  }

  @action
  componentDidMount() {
    this.props.loadProfile();
    if (this.props.location.state && this.props.location.state.redirected) {
      this.showModelRedirect = this.props.location.state.redirected;
      this.props.history.replace({
        pathname: this.props.location.pathname,
        state: { redirected: false },
      });
    }
  }

  @action
  onCloseRedirectModal = () => {
    this.showModelRedirect = false;
    this.props.userStore.error = null;
  };

  /**
   * Loads managers, subordinates and profile for this user
   */
  sortedProfile(data: RelationshipData) {
    const managers = data.manager.slice().sort(sortProfilesByStatus).reverse();
    const subordinates = data.subordinate
      .slice()
      .sort(sortProfilesByStatus)
      .reverse();
    const profile = data.profile ? data.profile : null;

    return { managers, subordinates, profile };
  }

  findProfile(profileId: number) {
    const managerProfile = this.props.profile.manager.find(
      (profile) => profile.id === profileId,
    );
    return managerProfile !== undefined
      ? managerProfile
      : this.props.profile.subordinate.find(
          (profile) => profile.id === profileId,
        );
  }

  /**
   * Event handler for when a user accepts an invitation from some card
   */
  onAcceptInvite = (profileId: number) => {
    this.props.onAcceptInvite(profileId);
  };

  /**
   * Event handler for when a user rejects an invitation from some card
   */
  onRejectInvite = (profileId: number) => {
    this.onCloseConfirmation();

    this.props.onRejectInvite(profileId);
  };

  /**
   * Event handler for when a user resends an invitation from some card
   */
  onResendInvite = (profileId: number) => {
    this.onCloseConfirmation();
    this.props.onResendInvite(profileId);
  };

  /**
   * Event handler for when a user wants to cancel a sent invitation
   */
  @action
  onOpenRejectConfirmation = (profileId: number) => {
    const profile = this.findProfile(profileId);
    const showReject = profile!.id === profile!.requester_id;

    this.confirmationDialogType = showReject ? "reject" : "cancel";
    this.confirmRejectId = profileId;
  };

  /**
   * Event handler for when a user wants to resend a sent invitation
   */
  @action
  onOpenResendConfirmation = (profileId: number) => {
    this.confirmResendId = profileId;
  };

  /**
   * Event handler for when a user closes the confirmation dialog
   */
  @action
  onCloseConfirmation = () => {
    this.confirmRejectId = null;
    this.confirmResendId = null;
    this.confirmRemoveId = null;
  };

  /**
   * Remove a manager or subordinate
   */
  @action
  onConfirmRemove = (id: number) => {
    this.confirmRemoveId = id;
  };

  @action
  onCloseReport = (): void => {
    this.showReport = false;
    this.reportId = "";
  };

  @action
  onViewDashboard = (uuid: string): void => {
    this.reportId = uuid;
    this.showReport = true;
  };

  onChangeTab = (eventKey: string | null, event: unknown) => {
    const { pathname } = this.props.location;
    this.props.history.push(`${pathname}?view=${eventKey}`);
  };

  fetchData = async (
    scale: Scale,
    offset: OptionalOffsetType,
  ): Promise<StatisticDataResponse> => {
    return this.graphService.getUserStats(this.reportId, scale, offset);
  };

  render() {
    if (this.props.profile === null) {
      return <LoadingScreen />;
    }

    const params = new URLSearchParams(this.props.location.search);
    const currentTab =
      params.get("view") === TabChoice.Subordinates
        ? TabChoice.Subordinates
        : TabChoice.Managers;

    const { profile, managers, subordinates } = this.sortedProfile(
      this.props.profile,
    );
    return (
      <div>
        <Modal
          show={this.showModelRedirect}
          centered={true}
          onHide={this.onCloseRedirectModal}
          animation={false}
          dialogAs={Modal.Dialog}
        >
          <Modal.Body>
            {window.gettext("REDIRECT_NON_EXISTING_USER")}
          </Modal.Body>
          <Modal.Footer>
            <Button variant="link" onClick={this.onCloseRedirectModal}>
              {window.gettext("Close")}
            </Button>
          </Modal.Footer>
        </Modal>

        {this.props.isDesktop ? (
          <DesktopLayout
            profile={profile}
            managers={managers}
            subordinates={subordinates}
            onAcceptInvite={this.onAcceptInvite}
            onRejectInvite={this.onOpenRejectConfirmation}
            onResendInvite={this.onOpenResendConfirmation}
            onRemove={this.onConfirmRemove}
            onViewDashboard={this.onViewDashboard}
            userStore={this.props.userStore}
          />
        ) : (
          <MobileLayout
            managers={managers}
            subordinates={subordinates}
            onAcceptInvite={this.onAcceptInvite}
            onRejectInvite={this.onOpenRejectConfirmation}
            onResendInvite={this.onOpenResendConfirmation}
            onRemove={this.onConfirmRemove}
            onViewDashboard={this.onViewDashboard}
            onChangeTab={this.onChangeTab}
            currentTab={currentTab}
            userStore={this.props.userStore}
          />
        )}

        {/* Remove invitation confirmation */}
        <Modal
          show={this.confirmRejectId !== null}
          centered={true}
          animation={false}
          dialogAs={Modal.Dialog}
        >
          <Modal.Body>
            {this.confirmationDialogType === "reject"
              ? window.gettext("CONFIRM_REJECT_INVITATION")
              : window.gettext("CONFIRM_CANCEL_INVITATION")}
          </Modal.Body>
          <Modal.Footer>
            <Button variant="link" onClick={this.onCloseConfirmation}>
              {window.gettext("No")}
            </Button>
            <Button
              variant="link"
              onClick={this.onRejectInvite.bind(this, this.confirmRejectId!)}
            >
              {window.gettext("Yes")}
            </Button>
          </Modal.Footer>
        </Modal>

        {/* Resend invitation confirmation */}
        <Modal
          show={this.confirmResendId !== null}
          centered={true}
          animation={false}
          dialogAs={Modal.Dialog}
        >
          <Modal.Body>{window.gettext("CONFIRM_RESEND_INVITATION")}</Modal.Body>
          <Modal.Footer>
            <Button variant="link" onClick={this.onCloseConfirmation}>
              {window.gettext("No")}
            </Button>
            <Button
              variant="link"
              onClick={this.onResendInvite.bind(this, this.confirmResendId!)}
            >
              {window.gettext("Yes")}
            </Button>
          </Modal.Footer>
        </Modal>

        {/* Remove relationship confirmation */}
        <Modal
          show={this.confirmRemoveId !== null}
          centered={true}
          animation={false}
          dialogAs={Modal.Dialog}
        >
          <Modal.Body>
            {window.gettext("Are you sure you want to remove this user?")}
          </Modal.Body>
          <Modal.Footer>
            <Button variant="link" onClick={this.onCloseConfirmation}>
              {window.gettext("No")}
            </Button>
            <Button
              variant="link"
              onClick={this.onRejectInvite.bind(this, this.confirmRemoveId!)}
            >
              {window.gettext("Yes")}
            </Button>
          </Modal.Footer>
        </Modal>

        {/* Show user report */}
        <UserDashboardView
          show={this.showReport}
          fetchData={this.fetchData}
          onClose={this.onCloseReport}
        />
      </div>
    );
  }
}

class MobileLayout extends Component<
  {
    managers: UserProfile[];
    subordinates: UserProfile[];
    onAcceptInvite: (id: number) => void;
    onRejectInvite: (id: number) => void;
    onResendInvite: (id: number) => void;
    onRemove: (id: number) => void;
    onViewDashboard: (uuid: string) => void;
    onChangeTab: (
      eventKey: string | null,
      event: React.SyntheticEvent<unknown>,
    ) => void;
    currentTab: TabChoice;
    userStore: UserStore;
  },
  any
> {
  render() {
    return (
      <>
        <Row noGutters={true}>
          <Col className="px-0">
            <Tabs
              className={`${
                tabStyle.tabs
              } justify-content-center shadow-sm bg-white`}
              variant="pills"
              activeKey={this.props.currentTab}
              transition={false}
              id="people-tabs"
              onSelect={this.props.onChangeTab}
            >
              <Tab
                eventKey={TabChoice.Managers}
                title={window.gettext("Managers")}
              >
                {this.props.managers.length > 0 ? (
                  <Col className="px-0">
                    {this.props.managers.map((m) =>
                      m.status === RelationshipStatus.APPROVED ? (
                        <ProfileCardLarge
                          key={m.uuid}
                          profile={m}
                          onRemove={this.props.onRemove.bind(this, m.id)}
                          userStore={this.props.userStore}
                        />
                      ) : (
                        <InvitationCard
                          key={m.uuid}
                          profile={m}
                          onAccept={this.props.onAcceptInvite}
                          onReject={this.props.onRejectInvite}
                          onResend={this.props.onResendInvite}
                        />
                      ),
                    )}
                  </Col>
                ) : (
                  <Col>
                    <EmptyBlock
                      text={window.gettext("You do not have any managers.")}
                    />
                  </Col>
                )}
              </Tab>
              <Tab
                eventKey={TabChoice.Subordinates}
                title={window.gettext("Subordinates")}
              >
                {this.props.subordinates.length > 0 ? (
                  <Col className="px-0">
                    {this.props.subordinates.map((s) =>
                      s.status === RelationshipStatus.APPROVED ? (
                        <ProfileCard
                          key={s.uuid}
                          profile={s}
                          isManager={false}
                          onViewDashboard={this.props.onViewDashboard}
                          onRemove={this.props.onRemove.bind(this, s.id)}
                          userStore={this.props.userStore}
                        />
                      ) : (
                        <InvitationCard
                          key={s.uuid}
                          profile={s}
                          onAccept={this.props.onAcceptInvite}
                          onReject={this.props.onRejectInvite}
                          onResend={this.props.onResendInvite}
                        />
                      ),
                    )}
                  </Col>
                ) : (
                  <Col>
                    <EmptyBlock
                      text={window.gettext("You do not have any subordinates.")}
                    />
                  </Col>
                )}
              </Tab>
            </Tabs>
          </Col>
        </Row>
        {/* Floating buttons etc. */}
        <Link
          className="floating-action-button shadow"
          to={`/people/search?manager=${
            this.props.currentTab === TabChoice.Managers
          }`}
        >
          <FontAwesomeIcon icon="fa-user-plus" />
        </Link>
      </>
    );
  }
}

class DesktopLayout extends Component<
  {
    profile: UserProfile | null;
    managers: UserProfile[];
    subordinates: UserProfile[];
    onAcceptInvite: (id: number) => void;
    onRejectInvite: (id: number) => void;
    onResendInvite: (id: number) => void;
    onRemove: (id: number) => void;
    onViewDashboard: (uuid: string) => void;
    userStore: UserStore;
  },
  any
> {
  render() {
    if (this.props.profile === null) {
      return <div />;
    }

    return (
      <>
        <div className={style.peopleList}>
          <TitleWithBorder noGutters={true}>
            {window.gettext("Managers")}
          </TitleWithBorder>
          <div>
            {this.props.managers.map((m) =>
              m.status === RelationshipStatus.APPROVED ? (
                <ProfileCard
                  key={m.uuid}
                  profile={m}
                  large={true}
                  isManager={true}
                  onRemove={this.props.onRemove.bind(this, m.id)}
                  onViewDashboard={this.props.onViewDashboard}
                  userStore={this.props.userStore}
                />
              ) : (
                <InvitationCard
                  key={m.uuid}
                  profile={m}
                  large={true}
                  onAccept={this.props.onAcceptInvite}
                  onReject={this.props.onRejectInvite}
                  onResend={this.props.onResendInvite}
                />
              ),
            )}

            <AddButton to={`/people/search?manager=${true}`}>
              <p className="my-2">{window.gettext("Add manager")}</p>
            </AddButton>
          </div>
        </div>
        <div className={style.peopleList}>
          <TitleWithBorder noGutters={true}>
            {window.gettext("Subordinates")}
          </TitleWithBorder>
          <div>
            {this.props.subordinates.map((s) =>
              s.status === RelationshipStatus.APPROVED ? (
                <ProfileCard
                  key={s.uuid}
                  profile={s}
                  large={true}
                  isManager={false}
                  onRemove={this.props.onRemove.bind(this, s.id)}
                  onViewDashboard={this.props.onViewDashboard}
                  userStore={this.props.userStore}
                />
              ) : (
                <InvitationCard
                  key={s.uuid}
                  profile={s}
                  large={true}
                  onAccept={this.props.onAcceptInvite}
                  onReject={this.props.onRejectInvite}
                  onResend={this.props.onResendInvite}
                />
              ),
            )}

            <AddButton to={`/people/search?manager=${false}`}>
              <p className="my-2">{window.gettext("Add subordinate")}</p>
            </AddButton>
          </div>
        </div>
      </>
    );
  }
}

class AddButton extends Component<
  {
    to: History.LocationDescriptor;
    children?: React.ReactNode;
  },
  any
> {
  render() {
    return (
      <div className={style.add}>
        <Link
          className={"shadow-sm btn btn-circle btn-xl btn-primary"}
          to={this.props.to}
        >
          <FontAwesomeIcon icon={"fa-plus"} />
        </Link>
        {this.props.children}
      </div>
    );
  }
}

function EmptyBlock(props: { text: string }): JSX.Element {
  return (
    <div className={`text-center ${style.peopleListEmpty}`}>
      <img src={placeholderPhoto} />
      <p>{props.text}</p>
    </div>
  );
}
