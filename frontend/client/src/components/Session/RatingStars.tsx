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
  const onRate = (rating: number) => (event: React.MouseEvent) =>
    props.onChangeRating(rating);
  return (
    <div className={`${style.rating} ${props.className}`}>
      <div>
        {Array.from({ length: maxRating }, (_, i) => i + 1).map((star) => (
          <button
            data-rating={props.rating >= star}
            key={star}
            onClick={onRate(star)}
          >
            <FontAwesomeIcon
              icon={`${props.rating >= star ? "fas" : ""} fa-star`}
            />
          </button>
        ))}
      </div>
    </div>
  );
};
