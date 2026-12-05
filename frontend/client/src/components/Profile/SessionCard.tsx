import { observer } from "mobx-react";
import { Component } from "react";
import { Button, Card, Col } from "react-bootstrap";
import FontAwesomeIcon from "_common/components/FontAwesomeIcon";
import { UserProfile } from "_common/services/UserService";
import style from "./SessionCard.module.scss";
import { Titles } from "./Titles";
import { Rating } from "_common/services/RatingService";
import { Photo } from "./Photo";
import { RatingStars } from "../Session/RatingStars";
import { CalendarField } from "_common/components/Calendar/CalendarField";
import { DurationField } from "_common/components/Calendar/DurationField";

@observer
export class SessionCard extends Component<
  {
    profile: UserProfile;
    sessionNumber: number;
    editing: boolean;
    rating: Rating;
    hideRating: boolean;
    isManager: boolean;
    isDesktop: boolean;
    language?: string;

    onChangeDate: (day: Date) => void;
    onChangeDuration: (length: number) => void;
    onChangeRating: (rating: number) => void;
    onRate: () => void;
    onRemove: () => void;
  },
  any
> {
  render() {
    const profile = this.props.profile;
    const date = new Date(this.props.rating.date.replace(/-/g, "/"));

    return (
      <Card
        className={`${style.sessionCard} ${
          this.props.isManager ? "" : style.altBackground
        } shadow-sm`}
      >
        {this.props.isDesktop ? (
          <div className={`${style.profileImageSpaceHack}`} />
        ) : (
          <>
            <Col className={`${style.photo} justify-content-center`}>
              <Photo profile={profile} />
            </Col>
            <Titles
              firstName={profile.first_name}
              lastName={profile.last_name}
            />
          </>
        )}
        <span className={style.sessionNumber}>{this.props.sessionNumber}</span>

        <div className={`${style.primaryActions}`}>
          <p>{window.gettext("When did you have the team session?")}</p>

          <CalendarField
            className={`${style.formField} mb-2 pr-5`}
            date={date}
            onChange={this.props.onChangeDate}
            language={this.props.language}
          />
          <DurationField
            className={`${style.formField} mb-2 pr-5`}
            length={this.props.rating!.length}
            onChange={this.props.onChangeDuration}
          />

          {!this.props.hideRating && (
            <p>{window.gettext("How would you rate this session?")}</p>
          )}
          {!this.props.hideRating && (
            <RatingStars
              className={style.rating}
              onChangeRating={this.props.onChangeRating}
              rating={this.props.rating.subordinate_rating!}
            />
          )}

          {this.props.hideRating ? (
            <SaveButtons
              editing={this.props.editing}
              onSave={this.props.onRate}
              onRemove={this.props.onRemove}
            />
          ) : (
            <RatingButtons
              editing={this.props.editing}
              rating={this.props.rating.subordinate_rating!}
              onRate={this.props.onRate}
              onRemove={this.props.onRemove}
            />
          )}
        </div>
      </Card>
    );
  }
}

class RatingButtons extends Component<
  {
    editing: boolean;
    onRate: () => void;
    onRemove: () => void;
    rating: number;
  },
  any
> {
  render() {
    if (this.props.editing) {
      return (
        <div className={style.primaryActions}>
          <Button variant="light" onClick={this.props.onRemove}>
            <FontAwesomeIcon icon="fa-trash" />
            <span>{window.gettext("Delete")}</span>
          </Button>
          <Button
            variant="light"
            onClick={this.props.onRate}
            disabled={this.props.rating === 0}
          >
            <FontAwesomeIcon icon="fa-edit" />
            <span>{window.gettext("Rate")}</span>
          </Button>
        </div>
      );
    } else {
      return (
        <Button
          variant="light"
          onClick={this.props.onRate}
          disabled={this.props.rating === 0}
        >
          <FontAwesomeIcon icon="fa-check-circle" />
          <span>
            {this.props.rating === 0
              ? window.gettext("Please select a rating")
              : window.gettext("Rate this session")}
          </span>
        </Button>
      );
    }
  }
}

class SaveButtons extends Component<
  {
    editing: boolean;
    onSave: () => void;
    onRemove: () => void;
  },
  any
> {
  render() {
    if (this.props.editing) {
      return (
        <div className={`${style.primaryActions} ${style.saveButtons}`}>
          <Button variant="light" onClick={this.props.onRemove}>
            <FontAwesomeIcon icon="fa-trash" />
            <span>{window.gettext("Delete")}</span>
          </Button>
          <Button variant="light" onClick={this.props.onSave}>
            <FontAwesomeIcon icon="fa-edit" />
            <span>{window.gettext("Save")}</span>
          </Button>
        </div>
      );
    }

    return (
      <Button
        className={style.saveButton}
        variant="light"
        onClick={this.props.onSave}
      >
        <FontAwesomeIcon icon="fa-check-circle" />
        <span>{window.gettext("Save this session")}</span>
      </Button>
    );
  }
}
