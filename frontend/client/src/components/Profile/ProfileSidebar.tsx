import { observer, inject } from "mobx-react";
import { Component } from "react";
import { ViewStore } from "_common/stores/ViewStore";
import { Col, Card } from "react-bootstrap";
import { Link } from "react-router-dom";
import FontAwesomeIcon from "_common/components/FontAwesomeIcon";
import {
  UserProfile,
  IUserService,
  genderTranslated,
} from "_common/services/UserService";
import style from "./ProfileSidebar.module.scss";
import { Titles } from "./Titles";
import { makeObservable, observable, action, runInAction } from "mobx";
import { LoadingScreen } from "_common/components/LoadingScreen";
import { Photo } from "./Photo";

type ProfileSidebarProps = {
  profile: UserProfile | string;
  user?: IUserService;
  viewStore?: ViewStore;
};

@inject("user", "viewStore")
@observer
export class ProfileSidebar extends Component<ProfileSidebarProps, any> {
  // Needs an initializer: mobx only annotates fields that exist when
  // makeObservable runs, so without "= undefined" this was never observable.
  @observable profile: UserProfile | undefined = undefined;
  @observable isSelf = true;
  @observable isLoading = true;
  userService: IUserService;

  constructor(props: ProfileSidebarProps) {
    super(props);
    makeObservable(this);

    this.userService = this.props.user!;
  }

  componentDidMount() {
    void this.updateProfile();
  }

  componentDidUpdate(prevProps: ProfileSidebarProps) {
    if (prevProps.profile !== this.props.profile) {
      void this.updateProfile();
    }
  }

  @action
  updateProfile = async () => {
    this.isLoading = true;
    this.isSelf = typeof this.props.profile !== "string";
    const profile = this.isSelf
      ? (this.props.profile as UserProfile)
      : await this.userService.get(this.props.profile as string);
    runInAction(() => {
      this.profile = profile;
      this.isLoading = false;
    });
  };

  render() {
    if (this.profile === undefined || this.isLoading) {
      return <LoadingScreen />;
    }

    const profile = this.profile!;

    if (this.isSelf) {
      return (
        <div className={`${style.profileSidebar}`}>
          <Col className={`${style.photo} justify-content-center`}>
            <Photo profile={profile} />
          </Col>

          <Titles
            firstName={profile.first_name}
            lastName={profile.last_name}
            department={profile.department}
            jobTitle={profile.job_title}
          />

          {/* NOTE: Hide the sidebar onClick, since it was showing already. */}
          <Link
            className="btn btn-primary btn-block"
            to="/profile/edit"
            onClick={this.props.viewStore!.onToggleSidebar}
          >
            <FontAwesomeIcon icon={"fa-user"} />
            {window.gettext("Profile")}
          </Link>
        </div>
      );
    }

    const hiringDate = profile.hiring_date
      ? profile.hiring_date.toString().replace(/T.*/, "")
      : "";
    return (
      <div className={`${style.profileSidebar}`}>
        <Card>
          <Col className={`${style.photo} justify-content-center`}>
            <Photo profile={profile} />
          </Col>

          <Titles
            className={style.titles}
            firstName={profile.first_name}
            lastName={profile.last_name}
            department={profile.department}
            jobTitle={profile.job_title}
          />

          <aside>
            <h6>{window.gettext("Profile")}</h6>
            <div>
              <p>
                <span>{window.gettext("Employee number")}</span>
                <span title={profile.employee_id}>{profile.employee_id}</span>
              </p>
              <p>
                <span>{window.gettext("E-mail")}</span>
                <span title={profile.email}>
                  <a href={`mailto:${profile.email}`}>{profile.email}</a>
                </span>
              </p>
              <p>
                <span>{window.gettext("Gender")}</span>
                <span title={genderTranslated(profile.gender)}>
                  {genderTranslated(profile.gender)}
                </span>
              </p>
              <p>
                <span>{window.gettext("Join date")}</span>
                <span title={hiringDate}>{hiringDate}</span>
              </p>
            </div>
          </aside>
        </Card>
      </div>
    );
  }
}
