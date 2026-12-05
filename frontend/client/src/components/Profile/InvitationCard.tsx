import { observer } from "mobx-react";
import { Component } from "react";
import { Button, Card } from "react-bootstrap";
import { UserProfile } from "_common/services/UserService";
import style from "./ProfileCard.module.scss";
import { Titles } from "./Titles";
import { Photo } from "./Photo";

@observer
export class InvitationCard extends Component<
  {
    profile: UserProfile;
    onAccept: (id: number, event: any) => void;
    onReject: (id: number, event: any) => void;
    onResend: (id: number, event: any) => void;
    large?: boolean;
  },
  any
> {
  renderButtons(showYesNo: boolean) {
    const profile = this.props.profile;

    return showYesNo ? (
      /* Someone else sent the request */
      <div className={`${style.primaryActions} ${style.primaryActionsInvited}`}>
        <div>{window.gettext("INVITATION_EXPLANATION")}</div>
        <Button
          variant="primary"
          onClick={this.props.onReject.bind(this, profile.id)}
        >
          {window.gettext("No")}
        </Button>
        <Button
          variant="primary"
          onClick={this.props.onAccept.bind(this, profile.id)}
        >
          {window.gettext("Yes")}
        </Button>
      </div>
    ) : (
      /* This user sent the request */
      <div className={`${style.primaryActions} ${style.primaryActionsInvited}`}>
        <div>{window.gettext("INVITATION_NOT_YET_APPROVED")}</div>
        <Button
          variant="light"
          onClick={this.props.onReject.bind(this, profile.id)}
        >
          {window.gettext("INVITATION_CANCEL")}
        </Button>
        <Button
          variant="light"
          onClick={this.props.onResend.bind(this, profile.id)}
        >
          {window.gettext("INVITATION_RESEND")}
        </Button>
      </div>
    );
  }

  render() {
    const profile = this.props.profile;
    const showYesNo = profile.id === profile.requester_id;

    return (
      <Card
        className={`${style.profileCard} ${
          style.noBackground
        } no-gutters shadow-sm`}
      >
        <div className={style.primary}>
          <div className={`${style.photo} justify-content-center`}>
            <Photo profile={profile} />
          </div>
          <Titles
            className={style.titles}
            firstName={profile.first_name}
            lastName={profile.last_name}
            department={profile.department}
            jobTitle={profile.job_title}
          />
        </div>

        {!showYesNo &&
          (this.props.large === undefined || this.props.large === false) &&
          this.renderButtons(false)}

        {(showYesNo || this.props.large) && this.renderButtons(showYesNo)}
      </Card>
    );
  }
}
