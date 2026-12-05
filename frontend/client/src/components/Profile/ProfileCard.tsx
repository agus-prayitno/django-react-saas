import { observer } from "mobx-react";
import { Component } from "react";
import { Button, Card, Row } from "react-bootstrap";
import FontAwesomeIcon from "_common/components/FontAwesomeIcon";
import { UserProfile } from "_common/services/UserService";
import { UserStore } from "_common/stores/UserStore";
import style from "./ProfileCard.module.scss";
import { Titles } from "./Titles";
import { Link } from "react-router-dom";
import _ from "lodash";
import { Photo } from "./Photo";
import { Tooltip } from "_common/components/Tooltip";

@observer
export class ProfileCard extends Component<
  {
    profile: UserProfile;
    onRemove: (uuid: string) => void;
    onViewDashboard: (uuid: string) => void;
    large?: boolean;
    isManager: boolean;
    userStore: UserStore;
  },
  any
> {
  renderPrimaryActions() {
    return (
      <div className={style.primaryActions}>
        <Link
          className="btn btn-secondary"
          to={{
            pathname: `/session/${this.props.profile.uuid}`,
          }}
        >
          <FontAwesomeIcon icon={"fa-clock"} /> {window.gettext("Session")}
        </Link>
      </div>
    );
  }

  onRemove = () => {
    this.props.onRemove(this.props.profile.uuid);
  };

  onViewDashboard = () => {
    this.props.onViewDashboard(this.props.profile.uuid);
  };

  render() {
    const profile = this.props.profile;

    return (
      <Card
        className={`${style.profileCard} ${
          this.props.isManager ? "" : style.altBackground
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
          {(this.props.large === undefined || this.props.large === false) &&
            this.renderPrimaryActions()}

          {
            /* XXX: Delete-button needs to be here because it occupies space in IE11 flex box */
            this.props.large && (
              <Tooltip
                id="profile-remove"
                placement="bottom"
                text={window.gettext("TOOLTIP.REMOVE_PROFILE")}
              >
                <Button
                  className={` ${style.trash} btn-circle`}
                  variant="secondary"
                  onClick={this.onRemove}
                >
                  <FontAwesomeIcon icon="fa-minus" />
                </Button>
              </Tooltip>
            )
          }
        </div>

        {this.props.large && this.renderPrimaryActions()}

        {(this.props.large === undefined || this.props.large === false) && (
          <Row
            className={`${style.secondaryActions} mx-0 justify-content-center`}
          >
            <Button
              className="btn-circle"
              variant="secondary"
              onClick={this.onRemove}
            >
              <FontAwesomeIcon icon="fa-minus" />
            </Button>
            <Link
              className="btn btn-secondary btn-circle"
              to={`/profile/view/${profile.uuid}`}
            >
              <FontAwesomeIcon icon="fa-user" />
            </Link>
            <Link
              to={{
                pathname: `/session/${profile.uuid}/list`,
              }}
              className="btn btn-secondary btn-circle"
            >
              <FontAwesomeIcon icon="fa-list-ul" />
            </Link>
            <Button
              className="btn-circle"
              variant="secondary"
              onClick={this.onViewDashboard}
            >
              <FontAwesomeIcon icon="fa-chart-bar" />
            </Button>
          </Row>
        )}
      </Card>
    );
  }
}
