import { makeObservable, observable } from "mobx";
import { observer } from "mobx-react";
import { Component } from "react";
import { LoadingScreen } from "_common/components/LoadingScreen";
import { Rating } from "_common/services/RatingService";
import { UserProfile } from "_common/services/UserService";
import { formatDateToTimeString } from "_common/utils/DateUtils";
import FontAwesomeIcon from "_common/components/FontAwesomeIcon";
import { RatingStars } from "./RatingStars";
import { FormField } from "_common/components/Form/FormField";
import { CalendarField } from "_common/components/Calendar/CalendarField";
import { DurationField } from "_common/components/Calendar/DurationField";
import { MemoEditor } from "./MemoEditor";
import { Tooltip } from "_common/components/Tooltip";

import style from "./EditSession.module.scss";

@observer
export class EditSession extends Component<
  {
    profile: UserProfile;
    sessionId: string | undefined;
    isManager: boolean;
    onRate: (rating: Rating) => void;
    onMemo: (sessionMemo: any) => void;
    onRated: () => void;
    onRemoveRating: () => void;
    onNext?: () => void;
    onPrevious?: () => void;
    rating: Rating;
    sessionNumber: number;
    language?: string;
    sessionMemo: string;
    sessionMemoLastSaved: number;
  },
  any
> {
  @observable showRatedSuccessfully = false;
  @observable showConfirmRemove = false;

  onSaveMemo = (text: string) => {
    const memoText = {
      memo: text,
      session: this.props.rating.uuid,
    };
    this.props.onMemo(memoText);
  };

  /**
   * Callback for when a date is saved
   */
  onChangeDate = (day: Date) => {
    const sessionRating = {
      ...this.props.rating,
      date: formatDateToTimeString(day),
    };
    this.props.onRate(sessionRating);
  };

  /**
   * Callback for when a duration is saved
   */
  onChangeDuration = (duration: number) => {
    const sessionRating = {
      ...this.props.rating,
      length: duration,
    };
    this.props.onRate(sessionRating);
  };

  /**
   * Event handler for changing the rating/stars.
   */
  onChangeRating = (rating: number) => {
    const sessionRating = {
      ...this.props.rating,
      subordinate_rating: rating,
    };
    this.props.onRate(sessionRating);
  };

  render() {
    if (this.props.profile === undefined && this.props.rating === undefined) {
      return <LoadingScreen />;
    }

    const date = new Date(this.props.rating.date);

    return (
      <aside className="d-flex flex-column flex-grow-1 m-2">
        <nav className={style.nav}>
          <span
            className={`${style.sessionNumber} ${
              this.props.rating.subordinate_rating !== undefined &&
              this.props.rating.subordinate_rating > 0
                ? ""
                : style.current
            }`}
          >
            {this.props.sessionNumber}
          </span>
          <h3>
            {window.interpolate(
              window.gettext("%(sessionNumber)s SESSION.NUMBER"),
              {
                sessionNumber: this.props.sessionNumber,
              },
              true,
            )}
          </h3>

          <div className={style.navButtons}>
            {this.props.onPrevious ? (
              <Tooltip
                id="tooltip-previous"
                placement="bottom"
                text={window.gettext("TOOLTIP.PREVIOUS_SESSION")}
              >
                <button onClick={this.props.onPrevious}>
                  <FontAwesomeIcon icon="fa-arrow-alt-circle-down" />
                </button>
              </Tooltip>
            ) : (
              <button className={style.inactiveButton}>
                <FontAwesomeIcon icon="fa-arrow-alt-circle-down" />
              </button>
            )}
            {this.props.onNext ? (
              <Tooltip
                id="tooltip-next"
                placement="bottom"
                text={window.gettext("TOOLTIP.NEXT_SESSION")}
              >
                <button onClick={this.props.onNext}>
                  <FontAwesomeIcon icon="fa-arrow-alt-circle-up" />
                </button>
              </Tooltip>
            ) : (
              <button className={style.inactiveButton}>
                <FontAwesomeIcon icon="fa-arrow-alt-circle-up" />
              </button>
            )}
            <Tooltip
              id="tooltip-remove"
              placement="bottom"
              text={window.gettext("TOOLTIP.REMOVE_SESSION")}
            >
              <button
                className={style.trash}
                onClick={this.props.onRemoveRating}
              >
                <FontAwesomeIcon icon="fas fa-trash" />
              </button>
            </Tooltip>
          </div>
        </nav>

        <CalendarField
          className={`border mb-2 pr-5`}
          date={date}
          language={this.props.language}
          onChange={this.onChangeDate}
        />
        <DurationField
          className={`border mb-2 pr-5`}
          length={this.props.rating!.length}
          onChange={this.onChangeDuration}
        />

        {this.props.isManager && (
          <FormField className={`border mb-2 text-white`}>
            <RatingStars
              onChangeRating={this.onChangeRating}
              rating={this.props.rating.subordinate_rating!}
            />
          </FormField>
        )}

        {/* NOTE: When key changes, the component is recreated. */}
        <MemoEditor
          key={this.props.rating.uuid}
          initialValue={this.props.sessionMemo}
          showSuggestionButton={!this.props.isManager}
          onChange={this.onSaveMemo}
          lastSaved={this.props.sessionMemoLastSaved}
          language={this.props.language!}
        />
      </aside>
    );
  }
  constructor(...args: any[]) {
    super(args[0]);
    makeObservable(this);
  }
}
