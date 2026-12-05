import { UserProfile } from "_common/services/UserService";
import placeholderPhoto from "./managercard-200_200.png";
import style from "./Photo.module.scss";

export function Photo(
  props: JSX.IntrinsicElements["img"] & { profile: UserProfile },
) {
  const photo = props.profile.registration_photo_thumbnail2;
  const classList: string[] = [];
  if (!photo) {
    classList.push("placeholder");
  }
  if (props.onClick) {
    classList.push("clickable");
  }
  if (!photo) {
    return (
      <img
        className={`${props.className} ${classList.join(" ")}`}
        src={placeholderPhoto}
        onClick={props.onClick}
      />
    );
  }

  return (
    <img
      {...props}
      className={`${style.photo} ${props.className || ""} ${classList.join(
        " ",
      )}`}
      src={photo}
    />
  );
}
