import { RouteComponentProps } from "react-router-dom";
import { Row, Col, Card, Nav, Tab, Modal, Button } from "react-bootstrap";
import SafeAnchor from "react-bootstrap/SafeAnchor";
import React from "react";
import { action, makeObservable, observable } from "mobx";
import { inject, observer, Provider } from "mobx-react";
import { Redirect } from "react-router";
import { RouteComponentPropsType } from "_common/utils/RouteUtils";
import { EditSession } from "../Session/EditSession";
import { CommentArea } from "../Session/CommentArea";

import tabStyle from "../Utils/Tabs.module.scss";
import { ViewStore } from "_common/stores/ViewStore";
import { UserStore } from "_common/stores/UserStore";
import { compareRatingsByDate, Rating } from "_common/services/RatingService";
import { LoadingScreen } from "_common/components/LoadingScreen";
import { UserProfile } from "_common/services/UserService";
import { CommentStore } from "_common/stores/CommentStore";
import { SuggestionStore } from "_common/stores/SuggestionStore";
import { SessionMemo } from "_common/services/SessionMemoService";
import Services from "_common/services/Services";
import style from "./ViewSessionScreen.module.scss";
import { NavigationBar } from "./NavigationBar";

export const ViewSessionScreenNavbar = inject("userStore")(
  observer(
    (
      props: RouteComponentProps<{ uuid: string }> & { userStore: UserStore },
    ) => {
      const uuid = props.match.params.uuid;
      const profile = props.userStore.profiles.get(uuid);
      return (
        <NavigationBar
          {...props}
          mobileBack={true}
          desktopBack={true}
          title={
            profile === undefined
              ? ""
              : `${profile.last_name} ${profile.first_name}`
          }
        />
      );
    },
  ),
);

type PropTypes = {
  userStore: UserStore;
  viewStore: ViewStore;
  service: Services;
} & RouteComponentPropsType<{
  uuid: string;
  sessionId: string;
}>;

/**
 * Main screen for viewing sessions, handles both desktop and mobile
 */
@inject("service", "viewStore", "userStore")
@observer
export class ViewSessionScreen extends React.Component<PropTypes> {
  @observable showConfirmRemove = false;

  commentStore: CommentStore;
  suggestionStore: SuggestionStore;
  timer?: NodeJS.Timeout;
  refreshInterval?: NodeJS.Timeout;

  constructor(props: PropTypes) {
    super(props);
    makeObservable(this);
    this.commentStore = new CommentStore(this.props.service.comment);
    this.suggestionStore = new SuggestionStore(this.props.service.suggestion);
  }

  componentDidMount() {
    const uuid = this.props.match.params.uuid;
    const sessionId = this.props.match.params.sessionId;
    void this.props.userStore.loadUserProfile(uuid);
    void this.props.userStore.loadRatingListForUuid(uuid);
    void this.props.userStore.getMemo(sessionId);
    this.refreshInterval = setInterval(this.refreshComments.bind(this), 5000);
    this.refreshComments();
  }

  componentWillUnmount() {
    if (this.refreshInterval) {
      clearInterval(this.refreshInterval);
    }
    if (this.timer) {
      clearTimeout(this.timer);
    }
  }

  refreshComments() {
    const sessionId = this.props.match.params.sessionId;
    void this.commentStore.loadComments(sessionId);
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
    void this.props.userStore.createOrEditRating(profile!, !isManager, rating);
  };

  onMemo = (sessionMemo: SessionMemo) => {
    // OK so this code is a bit complicated, but basically it is because updating the memo in the user store
    // loses the IME mode if we are typing Japanese.  So we can't update the store until _after_ the user is
    // done typing.  So we wait 2 seconds, if they haven't typed anything in 2 seconds, we update the store.
    // Doesn't lose the IME mode.

    if (this.timer) {
      clearTimeout(this.timer);
    }

    this.timer = setTimeout(() => {
      void this.props.userStore.createOrUpdateMemo(sessionMemo);
    }, 2000);
  };

  onRated = (): void => {
    const uuid = this.props.match.params.uuid;
    // Only go back on mobile version
    if (!this.props.viewStore.desktop) {
      this.props.history.goBack();
    }

    void this.props.userStore.loadRatingListForUuid(uuid);
  };

  onRemoveRating = () => {
    const uuid = this.props.match.params.uuid;
    const sessionId = this.props.match.params.sessionId;
    void this.props.userStore.removeRating(uuid, sessionId);
    this.props.history.goBack();
  };

  @action
  onConfirmRemoveRating = () => {
    this.showConfirmRemove = true;
  };

  @action
  onCloseConfirmRemove = () => {
    this.showConfirmRemove = false;
  };

  /*
   * Return ratings, sorted by date
   */
  get sortedRatings() {
    const uuid = this.props.match.params.uuid;
    const ratings = this.props.userStore.ratings.get(uuid);
    return ratings !== undefined
      ? ratings.sessions.slice().sort(compareRatingsByDate)
      : [];
  }

  /*
   * Returns the neighbors of the current session
   */
  get nextPrevSessionIndicies(): { next: number; prev: number } {
    const sessionId = this.props.match.params.sessionId;
    const nextSessionIndex =
      this.sortedRatings.findIndex((r) => r.uuid === sessionId) + 1;
    const prevSessionIndex =
      this.sortedRatings.findIndex((r) => r.uuid === sessionId) - 1;

    return { next: nextSessionIndex, prev: prevSessionIndex };
  }

  /**
   * Navigate to the next session, and reload comments.
   */
  onNextSession = () => {
    const uuid = this.props.match.params.uuid;
    const idx = this.nextPrevSessionIndicies;

    if (idx.next < this.sortedRatings.length) {
      const sessionId = this.sortedRatings[idx.next].uuid;
      this.props.history.replace(`/session/${uuid}/view/${sessionId}`);
      void this.props.userStore.getMemo(sessionId!);
      void this.commentStore.loadComments(sessionId!);
    }
  };

  /**
   * Navigate to the previous session, and reload comments.
   */
  onPreviousSession = () => {
    const uuid = this.props.match.params.uuid;
    const idx = this.nextPrevSessionIndicies;

    if (idx.prev >= 0) {
      const sessionId = this.sortedRatings[idx.prev].uuid;
      this.props.history.replace(`/session/${uuid}/view/${sessionId}`);
      void this.props.userStore.getMemo(sessionId!);
      void this.commentStore.loadComments(sessionId!);
    }
  };

  render(): JSX.Element {
    const uuid = this.props.match.params.uuid;
    const sessionId = this.props.match.params.sessionId;
    const isManager: boolean = this.props.userStore.isManager(uuid);
    const userProfile = this.props.userStore.profile!.profile;
    const profile = this.props.userStore.profiles.get(uuid);
    const sessionNumber =
      this.sortedRatings.length !== 0
        ? this.getSessionNumber(this.sortedRatings, sessionId)
        : 1;
    const previous =
      this.nextPrevSessionIndicies.prev > -1
        ? this.onPreviousSession
        : undefined;
    const next =
      this.nextPrevSessionIndicies.next < this.sortedRatings.length
        ? this.onNextSession
        : undefined;

    const current = this.sortedRatings.find((r) => r.uuid === sessionId)!;
    if (current === undefined && this.sortedRatings.length > 0) {
      if (this.props.viewStore.desktop) {
        return (
          <Redirect
            to={{ pathname: `/session/${uuid}`, state: { redirected: true } }}
          />
        );
      } else {
        return (
          <Redirect
            to={{
              pathname: `/session/${uuid}/list`,
              state: { redirected: true },
            }}
          />
        );
      }
    } else if (this.props.userStore.error) {
      return (
        <Redirect to={{ pathname: `/home/`, state: { redirected: true } }} />
      );
    }

    if (profile === undefined || current === undefined) {
      return <LoadingScreen />;
    }

    const sessionMemo = this.props.userStore.userMemo.memo;
    const sessionMemoLastSaved =
      this.props.userStore.sessionMemoLastSaved &&
      this.props.userStore.sessionMemoLastSaved.sessionId ===
        this.props.userStore.userMemo.session
        ? this.props.userStore.sessionMemoLastSaved.timestamp
        : 0;
    return (
      <Provider
        commentStore={this.commentStore}
        suggestionStore={this.suggestionStore}
      >
        <>
          {this.props.viewStore.desktop ? (
            <DesktopLayout
              userProfile={userProfile}
              peerProfile={profile}
              rating={current}
              sessionMemo={sessionMemo}
              sessionId={sessionId}
              sessionNumber={sessionNumber}
              sessionMemoLastSaved={sessionMemoLastSaved}
              isManager={isManager}
              onRated={this.onRated}
              onRate={this.onRate}
              onMemo={this.onMemo}
              onRemoveRating={this.onConfirmRemoveRating}
              onPrevious={previous}
              onNext={next}
            />
          ) : (
            <MobileLayout
              userProfile={userProfile}
              peerProfile={profile}
              rating={current}
              sessionMemo={sessionMemo}
              sessionId={sessionId}
              sessionNumber={sessionNumber}
              sessionMemoLastSaved={sessionMemoLastSaved}
              isManager={isManager}
              onRated={this.onRated}
              onRate={this.onRate}
              onMemo={this.onMemo}
              onRemoveRating={this.onConfirmRemoveRating}
              onPrevious={previous}
              onNext={next}
            />
          )}

          {/* Remove confirmation dialog */}
          <Modal
            show={this.showConfirmRemove}
            centered={true}
            onHide={this.onCloseConfirmRemove}
            animation={false}
            dialogAs={Modal.Dialog}
          >
            <Modal.Body>
              {window.gettext("Are you sure you want to remove the session?")}
            </Modal.Body>
            <Modal.Footer>
              <Button variant="link" onClick={this.onCloseConfirmRemove}>
                {window.gettext("No")}
              </Button>
              <Button variant="link" onClick={this.onRemoveRating}>
                {window.gettext("Yes")}
              </Button>
            </Modal.Footer>
          </Modal>
        </>
      </Provider>
    );
  }
}

type ViewSessionProps = {
  userProfile: UserProfile;
  peerProfile: UserProfile;
  rating: Rating;
  sessionMemo: string;
  sessionId: string;
  sessionNumber: number;
  sessionMemoLastSaved: number;
  isManager: boolean;
  onRated: () => void;
  onRate: (rating: Rating) => void;
  onMemo: (sessionMemo: SessionMemo) => void;
  onRemoveRating: () => void;
  onPrevious?: () => void;
  onNext?: () => void;
};

/**
 * Comment area on the left and session info with memo on the left
 */
const DesktopLayout = observer((props: ViewSessionProps) => (
  <Row noGutters={true} className="flex-nowrap flex-grow-1">
    <div className={`mb-4 ${style.commentAreaColumn}`}>
      <Card className={`flex-grow-1 ${style.commentAreaCard}`}>
        <CommentArea
          language={props.userProfile.active_language}
          myProfile={props.userProfile}
          profile={props.peerProfile}
          sessionId={props.sessionId}
          sessionNumber={props.sessionNumber}
          isManager={props.isManager}
          completed={
            props.rating &&
            props.rating.subordinate_rating !== undefined &&
            props.rating.subordinate_rating > 0
          }
        />
      </Card>
    </div>

    <div
      className={`d-flex bg-white mb-4 border-bottom border-left rounded-bottom ${
        style.editSession
      }`}
    >
      <EditSession
        language={props.userProfile.active_language}
        profile={props.peerProfile}
        sessionMemo={props.sessionMemo}
        rating={props.rating}
        sessionId={props.sessionId}
        sessionNumber={props.sessionNumber}
        sessionMemoLastSaved={props.sessionMemoLastSaved}
        isManager={props.isManager}
        onRated={props.onRated}
        onRate={props.onRate}
        onMemo={props.onMemo}
        onRemoveRating={props.onRemoveRating}
        onPrevious={props.onPrevious}
        onNext={props.onNext}
      />
    </div>
  </Row>
));

enum TabChoice {
  Comments = "comments",
  Session = "session",
}

/**
 * Two tabs with comment area and session info with memo.
 */
@observer
class MobileLayout extends React.Component<ViewSessionProps> {
  @observable currentTab = TabChoice.Comments;

  @action
  onChangeTab = (eventKey: string | null) => {
    if (eventKey) this.currentTab = eventKey as TabChoice;
  };

  render() {
    return (
      <Row noGutters={true} className="flex-grow-1">
        <Col className="d-flex flex-column flex-grow-1 px-0">
          <Tab.Container
            activeKey={this.currentTab}
            id="session-tabs"
            onSelect={this.onChangeTab}
          >
            <Nav
              as="nav"
              className={`${
                tabStyle.tabs
              } justify-content-center shadow-sm bg-white nav nav-pills`}
            >
              <Nav.Link
                as={SafeAnchor}
                className="nav-item"
                eventKey={TabChoice.Comments}
              >
                {window.gettext("TAB.COMMENTS")}
              </Nav.Link>
              <Nav.Link
                as={SafeAnchor}
                className="nav-item"
                eventKey={TabChoice.Session}
              >
                {window.gettext("TAB.SESSION")}
              </Nav.Link>
            </Nav>

            <Tab.Content className={`${tabStyle.flexTabsContent} flex-grow-1`}>
              <Tab.Pane
                className="flex-grow-1"
                eventKey={TabChoice.Comments}
                transition={false}
              >
                <Card className="flex-grow-1 m-2">
                  <CommentArea
                    language={this.props.userProfile.active_language}
                    myProfile={this.props.userProfile}
                    profile={this.props.peerProfile}
                    sessionId={this.props.sessionId}
                    sessionNumber={this.props.sessionNumber}
                    isManager={this.props.isManager}
                    completed={
                      this.props.rating &&
                      this.props.rating.subordinate_rating !== undefined &&
                      this.props.rating.subordinate_rating > 0
                    }
                  />
                </Card>
              </Tab.Pane>
              <Tab.Pane
                className="flex-grow-1"
                eventKey={TabChoice.Session}
                transition={false}
              >
                <Card className="d-flex flex-grow-1 m-2">
                  <EditSession
                    language={this.props.userProfile.active_language}
                    profile={this.props.peerProfile}
                    rating={this.props.rating}
                    sessionId={this.props.sessionId}
                    sessionMemo={this.props.sessionMemo}
                    sessionNumber={this.props.sessionNumber}
                    sessionMemoLastSaved={this.props.sessionMemoLastSaved}
                    isManager={this.props.isManager}
                    onRated={this.props.onRated}
                    onRate={this.props.onRate}
                    onMemo={this.props.onMemo}
                    onRemoveRating={this.props.onRemoveRating}
                    onPrevious={this.props.onPrevious}
                    onNext={this.props.onNext}
                  />
                </Card>
              </Tab.Pane>
            </Tab.Content>
          </Tab.Container>
        </Col>
      </Row>
    );
  }
  constructor(...args: any[]) {
    super(args[0]);
    makeObservable(this);
  }
}
