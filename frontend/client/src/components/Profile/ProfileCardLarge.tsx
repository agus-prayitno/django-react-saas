import { observer } from "mobx-react";
import { Component } from "react";
import { Button, Card, Col } from "react-bootstrap";
import FontAwesomeIcon from "_common/components/FontAwesomeIcon";
import { UserProfile } from "_common/services/UserService";
import { UserStore } from "_common/stores/UserStore";
import style from "./ProfileCardLarge.module.scss";

import { Titles } from "./Titles";
import { Link } from "react-router-dom";
import { Photo } from "./Photo";

@observer
export class ProfileCardLarge extends Component<
  {
    profile: UserProfile;
    userStore: UserStore;
    onRemove: () => void;
  },
  any
> {
  render() {
    const profile = this.props.profile;

    return (
      <Card className={`${style.manager} shadow-sm`}>
        <Col className={`${style.photo} justify-content-center`}>
          <Photo profile={profile} />
        </Col>
        <Titles
          firstName={profile.first_name}
          lastName={profile.last_name}
          department={profile.department}
          jobTitle={profile.job_title}
        />

        <Button
          className={`${style.trash} btn-circle`}
          variant="secondary"
          onClick={this.props.onRemove}
        >
          <FontAwesomeIcon icon="fa-minus" />
        </Button>

        <div className={`${style.primaryActions}`}>
          <Link
            to={{
              pathname: `/session/${profile.uuid}`,
            }}
            className="btn btn-secondary"
          >
            <FontAwesomeIcon icon="fa-clipboard-list" />{" "}
            {window.gettext("Session")}
          </Link>
          <div>
            <Link
              to={`/profile/view/${profile.uuid}`}
              className="btn btn-secondary"
            >
              <FontAwesomeIcon icon="fa-user" /> {window.gettext("Profile")}
            </Link>
            <Link
              to={`/session/${profile.uuid}/list`}
              className="btn btn-secondary"
            >
              <FontAwesomeIcon icon="fa-list-ul" />{" "}
              {window.gettext("SESSION_LIST_BUTTON")}
            </Link>
          </div>
        </div>
      </Card>
    );
  }
}
