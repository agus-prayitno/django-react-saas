import FontAwesomeIcon from "_common/components/FontAwesomeIcon";
import style from "./RatingStars.module.scss";

const MAX_RATING = 5;

export const RatingStars = (props: {
  onChangeRating: (rating: number) => void;
  rating: number;
  maxRating?: number;
  className?: string;
}) => {
  const maxRating =
    props.maxRating === undefined ? MAX_RATING : props.maxRating;
  const onRate = (rating: number) => (event) => props.onChangeRating(rating);
  return (
    <div className={`${style.rating} ${props.className}`}>
      <div>
        {Array(maxRating)
          .fill(1)
          .map((v, idx) => (
            <button
              data-rating={props.rating >= v + idx}
              key={idx}
              onClick={onRate(v + idx)}
            >
              <FontAwesomeIcon
                icon={`${props.rating >= v + idx ? "fas" : ""} fa-star`}
              />
            </button>
          ))}
      </div>
    </div>
  );
};
