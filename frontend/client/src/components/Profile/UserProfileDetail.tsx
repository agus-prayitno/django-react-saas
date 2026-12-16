import { makeObservable, observable, runInAction } from "mobx";
import { inject, observer } from "mobx-react";
import { Component } from "react";
import { Col, Container, Figure, Row } from "react-bootstrap";
import {
  IUserService,
  UserProfile,
  genderTranslated,
} from "_common/services/UserService";
import placeholderPhoto from "./managercard-200_200.png";
import style from "./UserProfileEdit.module.scss";
import { LoadingScreen } from "_common/components/LoadingScreen";

@inject("user")
@observer
export class UserProfileDetail extends Component<
  {
    uuid: string;
    user?: IUserService;
    className?: string;
  },
  {}
> {
  @observable user: UserProfile | null = null;

  componentDidMount() {
    void this.loadUser();
  }

  async loadUser() {
    const user = await this.props.user!.get(this.props.uuid);
    // Code after the await runs outside any action, so wrap the change.
    runInAction(() => {
      this.user = user;
    });
  }

  renderPhoto(): JSX.Element {
    const photo = this.user!.registration_photo_thumbnail2;
    if (!photo) {
      return (
        <img
          className={`${style["profile-image"]} placeholder`}
          src={placeholderPhoto}
        />
      );
    }
    return (
      <Figure.Image
        className={`${style["profile-image"]}`}
        src={photo}
        roundedCircle={true}
        thumbnail={true}
      />
    );
  }

  render() {
    if (!this.user) {
      return <LoadingScreen />;
    }

    return (
      <Container
        className={`d-flex ${style["profile-box"]} ${
          this.props.className || ""
        }`}
      >
        <div
          id="userProfileForm"
          className={`needs-validation form-horizontal ${
            style["profile-card"]
          }`}
        >
          <div className={`${style.banner}`} />
          <div className={`${style.form}`}>
            <div className="d-flex justify-content-center">
              <div className={`${style["profile-image-container"]}`}>
                <Figure className={`${style["profile-image-wrapper"]}`}>
                  {this.renderPhoto()}
                </Figure>
              </div>
            </div>

            <TextRow
              title={window.gettext("Employee ID")}
              text={this.user.employee_id}
            />
            <TextRow
              title={window.gettext("Last Name")}
              text={this.user.last_name}
            />
            <TextRow
              title={window.gettext("First Name")}
              text={this.user.first_name}
            />
            <TextRow
              title={window.gettext("Last Name (Kana)")}
              text={this.user.last_name_kana}
            />
            <TextRow
              title={window.gettext("First Name (Kana)")}
              text={this.user.first_name_kana}
            />
            <TextRow title={window.gettext("Email")} text={this.user.email} />
            <TextRow
              title={window.gettext("Gender")}
              text={genderTranslated(this.user.gender)}
            />
            <TextRow
              title={window.gettext("Department")}
              text={this.user.department}
            />
            <TextRow
              title={window.gettext("Job title")}
              text={this.user.job_title}
            />
            <TextRow
              title={window.gettext("Date joined")}
              text={this.user.hiring_date}
            />
            <TextRow
              title={window.gettext("Date of birth")}
              text={this.user.birth_date}
            />
            <TextRow title={window.gettext("Memo")} text={this.user.memo} />
          </div>
        </div>
      </Container>
    );
  }
  constructor(...args: any[]) {
    super(args[0]);
    makeObservable(this);
  }
}

const TextRow = (props: { title: string; text: string }) => {
  return (
    <Row className={style.textRow}>
      <Col xs={4} className="text-right">
        {props.title}
      </Col>
      <Col>{props.text}</Col>
    </Row>
  );
};
