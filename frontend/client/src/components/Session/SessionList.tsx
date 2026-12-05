import { observer } from "mobx-react";
import { Component } from "react";

import { Ratings, compareRatingsByDate } from "_common/services/RatingService";
import { SessionCardSmall } from "./SessionCardSmall";
import { UserProfile } from "_common/services/UserService";

import style from "./SessionList.module.scss";
import { EmptyBlock } from "./EmptyBlock";

type SessionListPropery = {
  uuid: string;
  isManager: boolean;
  userProfile: UserProfile;
  ratings?: Ratings;
  language?: string;
  onViewSession: (uuid: string, sessionId: string, isManager: boolean) => void;
};

@observer
export default class SessionList extends Component<SessionListPropery, any> {
  render() {
    if (
      this.props.ratings === undefined ||
      this.props.ratings.sessions.length <= 0
    ) {
      return (
        <EmptyBlock
          icon="fa-history"
          text={window.gettext("NO_SESSION")}
          withBackground={true}
        />
      );
    }

    const ratings = this.props.ratings.sessions
      .slice()
      .sort(compareRatingsByDate)
      .reverse();

    return (
      <div className={style.sessionList}>
        {ratings.map((s, idx) => (
          <SessionCardSmall
            key={s.uuid}
            rating={s}
            sessionNumber={ratings!.length - idx}
            language={this.props.language}
            onClick={() =>
              this.props.onViewSession(
                this.props.uuid,
                s.uuid || "",
                this.props.isManager,
              )
            }
          />
        ))}
      </div>
    );
  }
}
