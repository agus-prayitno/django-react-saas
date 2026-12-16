import { RouteComponentProps } from "react-router-dom";
import { Button, Modal } from "react-bootstrap";
import React from "react";
import { inject, observer } from "mobx-react";

import {
  IGraphService,
  Scale,
  OptionalOffsetType,
  StatisticDataResponse,
} from "_common/services/GraphService";

import { RouteComponentPropsType } from "_common/utils/RouteUtils";
import SessionList from "../Session/SessionList";
import { CreateSession } from "../Session/CreateSession";
import { StatisticView } from "../Dashboard/StatisticView";
import { TitleWithBorder } from "../Title/TitleWithBorder";

import style from "./HomeScreen.module.scss";
import { ViewStore } from "_common/stores/ViewStore";
import { UserStore } from "_common/stores/UserStore";
import { compareRatingsByDate, Rating } from "_common/services/RatingService";
import { LoadingScreen } from "_common/components/LoadingScreen";
import { action, makeObservable, observable, runInAction } from "mobx";
import { Redirect } from "react-router";
import { NavigationBar } from "./NavigationBar";

export const ScheduleSessionScreenNavbar = (props: RouteComponentProps) => (
  <NavigationBar
    {...props}
    mobileBack={true}
    desktopBack={false}
    title={window.gettext("SESSION")}
  />
);

type PropTypes = {
  graph?: IGraphService;
  userStore: UserStore;
  viewStore: ViewStore;
} & RouteComponentPropsType<
  {
    uuid: string;
    sessionId?: string;
  },
  {
    redirected?: boolean;
  }
>;

@inject("graph", "viewStore", "userStore")
@observer
export class ScheduleSessionScreen extends React.Component<PropTypes> {
  @observable showModalConfirm: any = false;

  componentDidMount() {
    const uuid = this.props.match.params.uuid;
    void this.props.userStore.loadRatingListForUuid(uuid);
    void this.props.userStore.loadUserProfile(uuid);
    const redirected = Boolean(this.props.history.location.state?.redirected);
    runInAction(() => {
      this.showModalConfirm = redirected;
    });
  }

  getSessionNumber(ratings: Rating[], sessionId?: string) {
    if (sessionId) {
      // Find this session
      const idx = ratings.findIndex((r) => r.uuid === sessionId);
      return idx + 1;
    } else {
      // New session
      return ratings.length + 1;
    }
  }

  onRate = (rating: Rating) => {
    const uuid = this.props.match.params.uuid;
    const profile = this.props.userStore.profiles.get(uuid);
    const isManager: boolean = this.props.userStore.isManager(uuid);

    if (rating.subordinate_rating === 0) {
      delete rating.subordinate_rating;
    }

    void this.props.userStore.createOrEditRating(profile!, !isManager, rating);
  };

  onRated = (): void => {
    const uuid = this.props.match.params.uuid;
    // Only go back on mobile version
    if (!this.props.viewStore.desktop) {
      this.props.history.replace(`/session/${uuid}/list`);
    }

    void this.props.userStore.loadRatingListForUuid(uuid);
  };

  onRemoveRating = () => {
    const uuid = this.props.match.params.uuid;
    const sessionId = this.props.match.params.sessionId;
    void this.props.userStore.removeRating(uuid, sessionId!);
    this.props.history.goBack();
  };

  @action
  onCloseRedirectModal = () => {
    this.props.history.push(this.props.location.pathname);
    this.showModalConfirm = false;
  };

  onViewSession = (uid: string, sid: string, manager: boolean): void => {
    this.props.history.push({
      pathname: `/session/${uid}/view/${sid}`,
    });
  };

  render(): JSX.Element {
    const uuid = this.props.match.params.uuid;
    const sessionId = this.props.match.params.sessionId
      ? this.props.match.params.sessionId
      : undefined;
    const isManager: boolean = this.props.userStore.isManager(uuid);
    const userProfile = this.props.userStore.profile!.profile;
    const ratings = this.props.userStore.ratings.get(uuid);
    const sortedRatings =
      ratings !== undefined
        ? ratings.sessions.slice().sort(compareRatingsByDate)
        : undefined;
    const profile = this.props.userStore.profiles.get(uuid);
    const sessionNumber = sortedRatings
      ? this.getSessionNumber(sortedRatings, sessionId)
      : 1;
    if (this.props.userStore.error) {
      return (
        <Redirect to={{ pathname: `/home`, state: { redirected: true } }} />
      );
    }

    if (profile === undefined) {
      return <LoadingScreen />;
    }

    return (
      <>
        {this.props.viewStore.desktop ? (
          <div className={style.desktopContent}>
            <div className={style.leftColumn}>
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

              <div>
                <TitleWithBorder>
                  {window.gettext("Schedule a session")}
                </TitleWithBorder>
                <CreateSession
                  language={userProfile.active_language}
                  profile={profile}
                  sessionId={sessionId}
                  sessionNumber={sessionNumber}
                  isManager={isManager}
                  isDesktop={this.props.viewStore.desktop}
                  onRated={this.onRated}
                  onRate={this.onRate}
                  onRemoveRating={this.onRemoveRating}
                />
              </div>
              <div>
                <TitleWithBorder>
                  {window.gettext("Previous sessions")}
                </TitleWithBorder>
                <div>
                  <SessionList
                    language={userProfile.active_language}
                    uuid={uuid}
                    isManager={isManager}
                    onViewSession={this.onViewSession}
                    ratings={this.props.userStore.ratings.get(uuid)}
                    userProfile={userProfile}
                  />
                </div>
              </div>
            </div>
            <div className={style.rightColumn}>
              {!isManager && (
                <>
                  <TitleWithBorder>{window.gettext("Report")}</TitleWithBorder>
                  <StatisticView
                    className="in-profile"
                    chartTextColor="#595fa5"
                    chartTextReverseColor="white"
                    chartBackgroundColor="#595fa5"
                    chartLineColor="orange"
                    fetchData={this.fetchData}
                  />
                </>
              )}
            </div>
          </div>
        ) : (
          <div className={style.mobileContent}>
            <CreateSession
              language={userProfile.active_language}
              profile={profile}
              sessionId={sessionId}
              sessionNumber={sessionNumber}
              isManager={isManager}
              isDesktop={this.props.viewStore.desktop}
              onRated={this.onRated}
              onRate={this.onRate}
              onRemoveRating={this.onRemoveRating}
              rating={sortedRatings?.find((r) => r.uuid === sessionId)}
            />
          </div>
        )}
      </>
    );
  }

  fetchData = async (
    scale: Scale,
    offset: OptionalOffsetType,
  ): Promise<StatisticDataResponse> => {
    const uuid = this.props.match.params.uuid;
    const graph = this.props.graph!;
    return graph.getUserStats(uuid, scale, offset);
  };
  constructor(...args: any[]) {
    super(args[0]);
    makeObservable(this);
  }
}
