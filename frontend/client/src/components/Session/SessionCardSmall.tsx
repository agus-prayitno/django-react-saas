import { observer } from "mobx-react";
import { Component } from "react";
import { Card } from "react-bootstrap";
import { Rating } from "_common/services/RatingService";
import style from "./SessionCardSmall.module.scss";
import FontAwesomeIcon from "_common/components/FontAwesomeIcon";

const RATING_STARS = 5;

const Rating = (props) => {
  return (
    <div className={`${style.rating} ${props.extraClass}`}>
      {Array(RATING_STARS)
        .fill(1)
        .map((v, idx) => (
          <span
            data-rating={props.rating.subordinate_rating! >= v + idx}
            key={idx}
          >
            <FontAwesomeIcon
              icon={`${
                props.rating.subordinate_rating! >= v + idx ? "fas" : ""
              } fa-star`}
            />
          </span>
        ))}
    </div>
  );
};

@observer
export class SessionCardSmall extends Component<
  {
    rating: Rating;
    sessionNumber: number;
    language?: any;
    onClick?: () => void;
    history?: any;
  },
  any
> {
  render() {
    const date = new Date(this.props.rating.date);

    return (
      <Card className={style.sessionCardSmall} onClick={this.props.onClick}>
        <div className={style.sessionNumber}>{this.props.sessionNumber}</div>
        <div className={style.time}>
          <div className={style.year}>
            {date.getFullYear()}
            <Rating
              rating={this.props.rating}
              extraClass={style.mobileRating}
            />
          </div>
          <div className={style.dateDayLength}>
            <span className={style.date}>
              {String(date.getMonth() + 1).padStart(2, "0")}.
              {String(date.getDate()).padStart(2, "0")}
            </span>
            <span className={style.day}>
              (
              {date.toLocaleDateString(this.props.language, {
                weekday: "short",
              })}
              )
            </span>
            <span className={style.sessionTime}>
              {String(date.getHours()).padStart(2, "0")}:
              {String(date.getMinutes()).padStart(2, "0")}
            </span>
            <span className={style.length}>
              {this.props.rating.length}
              {window.gettext("min")}
            </span>
          </div>
        </div>
        <Rating rating={this.props.rating} extraClass={style.pcRating} />
      </Card>
    );
  }
}
