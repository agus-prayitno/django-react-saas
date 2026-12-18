import { makeObservable, observable, action } from "mobx";
import { observer } from "mobx-react";
import { Component } from "react";
import { Button, Modal } from "react-bootstrap";
import { LoadingScreen } from "_common/components/LoadingScreen";
import { Rating } from "_common/services/RatingService";
import { UserProfile } from "_common/services/UserService";
import { formatDateToTimeString } from "_common/utils/DateUtils";
import { SessionCard } from "../Profile/SessionCard";

type CreateSessionProps = {
  profile: UserProfile;
  sessionId: string | undefined;
  isManager: boolean;
  isDesktop: boolean;
  onRate: (rating: Rating) => void;
  onRated: () => void;
  onRemoveRating: () => void;
  rating?: Rating;
  sessionNumber: number;
  language?: string;
};

@observer
export class CreateSession extends Component<CreateSessionProps, any> {
  @observable rating: Rating = this.defaultRating();
  @observable showRatedSuccessfully = false;
  @observable showConfirmRemove = false;

  constructor(props: CreateSessionProps) {
    super(props);
    makeObservable(this);

    this.rating =
      props.rating !== undefined ? props.rating : this.defaultRating();
  }

  defaultRating() {
    return {
      date: formatDateToTimeString(roundMinutes(new Date())),
      length: 30,
      subordinate_rating: 0,
    };
  }

  @action
  onCloseShowRated = () => {
    this.showRatedSuccessfully = false;

    // Reset rating only if creating a new one
    if (this.props.sessionId === undefined) {
      this.rating = this.defaultRating();
    }

    this.props.onRated();
  };

  @action
  onRate = () => {
    this.props.onRate(this.rating);
    this.showRatedSuccessfully = true;
  };

  @action
  onConfirmRemoveRating = () => {
    this.showConfirmRemove = true;
  };

  @action
  onCloseConfirmRemove = () => {
    this.showConfirmRemove = false;
  };

  @action
  onRemoveRating = () => {
    this.showConfirmRemove = false;

    this.props.onRemoveRating();
  };

  /**
   * Callback for when a date is saved
   */
  onChangeDate = (day: Date) => {
    this.rating.date = formatDateToTimeString(day);
    this.forceUpdate();
  };

  /**
   * Callback for when a duration is saved
   */
  onChangeDuration = (duration: number) => {
    this.rating.length = duration;
    this.forceUpdate();
  };

  /**
   * Event handler for changing the rating/stars.
   */
  onChangeRating = (rating: number) => {
    // Reset rating if the user clicks the same rating
    this.rating.subordinate_rating =
      rating === this.rating.subordinate_rating ? 0 : rating;
  };

  render() {
    if (this.props.profile === undefined) {
      return <LoadingScreen />;
    }

    return (
      <>
        <SessionCard
          key={this.props.profile.uuid}
          profile={this.props.profile}
          sessionNumber={this.props.sessionNumber}
          rating={this.rating}
          editing={this.props.sessionId !== undefined}
          hideRating={true}
          isManager={this.props.isManager}
          isDesktop={this.props.isDesktop}
          language={this.props.language}
          onRate={this.onRate}
          onRemove={this.onConfirmRemoveRating}
          onChangeDate={this.onChangeDate}
          onChangeDuration={this.onChangeDuration}
          onChangeRating={this.onChangeRating}
        />

        <Modal
          show={this.showRatedSuccessfully}
          centered={true}
          onHide={this.onCloseShowRated}
          animation={false}
          dialogAs={Modal.Dialog}
        >
          <Modal.Body>
            {this.props.sessionId
              ? window.gettext("Your session has been updated")
              : window.gettext("Your session has been saved")}
          </Modal.Body>
          <Modal.Footer>
            <Button variant="link" onClick={this.onCloseShowRated}>
              {window.gettext("OK")}
            </Button>
          </Modal.Footer>
        </Modal>

        {/* Confirmation dialog */}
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
    );
  }
}

// Rounds minute base on 5 minutes.
// e.g. 10:56 -> 11:00
function roundMinutes(date: Date): Date {
  const newDate = new Date(date.getTime());
  const m = newDate.getMinutes();
  if (m % 5 !== 0) {
    const diff = 5 - (m % 5);
    newDate.setMinutes(m + diff);
  }
  return newDate;
}
