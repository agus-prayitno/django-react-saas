import React from "react";
import { Card } from "react-bootstrap";

import { UserProfile } from "_common/services/UserService";

import { Titles } from "../Profile/Titles";

import style from "../Profile/ProfileCard.module.scss";
import { Photo } from "../Profile/Photo";

export interface IPropsType {
  className?: string;
  profile: UserProfile;
  onPhotoClick?: (profile: UserProfile) => void;
}

export function withSearchCard<T extends IPropsType>(
  Component: React.ComponentType<T>,
): React.ComponentType<T> {
  return function SearchCard(props: IPropsType & T) {
    const { profile, onPhotoClick } = props;
    const classes = [
      style.profileCard,
      style.noBackground,
      "no-gutters",
      "shadow-sm",
    ];
    if (props.className) {
      classes.push(props.className);
    }
    return (
      <Card className={classes.join(" ")}>
        <div className={style.primary}>
          <div className={`${style.photo} justify-content-center`}>
            <Photo
              profile={profile}
              // tslint:disable-next-line: jsx-no-lambda
              onClick={() => onPhotoClick && onPhotoClick(profile)}
            />
          </div>
          <Titles
            className={style.titles}
            firstName={profile.first_name}
            lastName={profile.last_name}
            department={profile.department}
            jobTitle={profile.job_title}
            email={profile.email}
            employeeId={profile.employee_id}
          />
          <Component {...props} />
        </div>
      </Card>
    );
  };
}
