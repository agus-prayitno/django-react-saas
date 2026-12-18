import React, { Component } from "react";
import { Alert, Button, Container, Figure, Form, Col } from "react-bootstrap";
import { Link } from "react-router-dom";
import {
  makeObservable,
  observable,
  IObservableValue,
  action,
  runInAction,
} from "mobx";
import { inject, observer } from "mobx-react";
import {
  IUserFormService,
  IUserServiceFactory,
  UserProfile,
  User,
  Gender,
  createUserFormDataWithoutGroup,
} from "_common/services/UserService";
import placeholderPhoto from "./managercard-200_200.png";
import { HttpFormDataService } from "_common/services/HttpService";
import { FormHeaders } from "_common/services/Headers";
import FontAwesomeIcon from "_common/components/FontAwesomeIcon";

import style from "./UserProfileEdit.module.scss";
import { DropdownInputGroup } from "_common/components/Form/DropdownInputGroup";
import { TextAreaInputGroup } from "_common/components/Form/TextAreaInputGroup";
import { EmailInputGroup } from "_common/components/Form/EmailInputGroup";
import { TextInputGroup } from "_common/components/Form/TextInputGroup";
import { DateInputGroup } from "_common/components/Form/DateInputGroup";

interface IUserProfileProperty {
  profile: UserProfile;
  user?: IUserFormService;
  userServiceFactory?: IUserServiceFactory;
  onSubmitted: () => void;
}

enum Language {
  Chinese = "zh",
  English = "en",
  Japanese = "ja",
}

const http = new HttpFormDataService();
const headers = new FormHeaders();

interface IUserProfileState {
  id: IObservableValue<number>;
  uuid: IObservableValue<string>;
  employeeId: IObservableValue<string>;
  firstName: IObservableValue<string>;
  lastName: IObservableValue<string>;
  hiraganaFirst: IObservableValue<string>;
  hiraganaLast: IObservableValue<string>;
  email: IObservableValue<string>;
  gender: IObservableValue<Gender>;
  department: IObservableValue<string>;
  jobTitle: IObservableValue<string>;
  hireDate: IObservableValue<string>;
  birthday: IObservableValue<string>;
  memo: IObservableValue<string>;
  companyId: IObservableValue<number>;
  photo_thumbnail: IObservableValue<string>;
}

const injector = (stores: unknown, props: unknown, context: unknown) => {
  const tokens = (stores as any).tokens;
  const factory =
    (stores as any).userServiceFactory ||
    ((props as any).userServiceFactory as IUserServiceFactory);
  return {
    user: factory.build(http, headers, tokens),
  };
};

@inject(injector)
@observer
export default class UserProfileEdit extends Component<
  IUserProfileProperty,
  IUserProfileState
> {
  // Error string to display
  @observable errorString: string = "";

  // Disable multiple clicks
  @observable isWaitingForResponse: boolean = false;

  // Currently active language
  @observable activeLanguage?: string = undefined;

  // The service to send backend requests
  userService: IUserFormService;

  // Form fields
  id: IObservableValue<number | undefined> = observable.box<number>();
  uuid: IObservableValue<string | undefined> = observable.box<string>();
  employeeId: IObservableValue<string> = observable.box<string>("");
  firstName: IObservableValue<string> = observable.box<string>("");
  lastName: IObservableValue<string> = observable.box<string>("");
  hiraganaFirst: IObservableValue<string> = observable.box<string>("");
  hiraganaLast: IObservableValue<string> = observable.box<string>("");
  email: IObservableValue<string> = observable.box<string>("");
  gender: IObservableValue<string> = observable.box<string>("");
  department: IObservableValue<string> = observable.box<string>("");
  jobTitle: IObservableValue<string> = observable.box<string>("");
  hireDate = observable.box<string>("");
  birthday = observable.box<string>("");
  memo: IObservableValue<string> = observable.box<string>("");
  companyId: IObservableValue<number | undefined> = observable.box<number>();
  photoThumbnail: IObservableValue<string | undefined> = observable.box<
    string | undefined
  >("");
  language: IObservableValue<string> = observable.box<string>("");

  // Forward ref to handle validation
  form = React.createRef<any>();
  constructor(props: IUserProfileProperty) {
    super(props);
    makeObservable(this);
    this.userService = props.user!;
  }

  componentDidMount() {
    this.initializeForm();
  }

  componentDidUpdate(prevProps: IUserProfileProperty) {
    if (prevProps.profile !== this.props.profile) {
      this.initializeForm();
    }
  }

  /**
   * Initialize input form based on the existing data from backend API.
   */
  @action
  initializeForm() {
    try {
      const profile: UserProfile = this.props.profile;
      this.id.set(profile.id);
      this.uuid.set(profile.uuid);
      this.email.set(profile.email);
      this.employeeId.set(
        profile.employee_id !== null ? profile.employee_id : "",
      );
      this.lastName.set(profile.last_name !== null ? profile.last_name : "");
      this.firstName.set(profile.first_name !== null ? profile.first_name : "");
      this.hiraganaLast.set(
        profile.last_name_kana !== null ? profile.last_name_kana : "",
      );
      this.hiraganaFirst.set(
        profile.first_name_kana !== null ? profile.first_name_kana : "",
      );
      this.gender.set(profile.gender !== null ? profile.gender : "");
      this.department.set(
        profile.department !== null ? profile.department : "",
      );
      this.jobTitle.set(profile.job_title !== null ? profile.job_title : "");
      this.hireDate.set(
        profile.hiring_date !== null ? profile.hiring_date : "",
      );
      this.birthday.set(profile.birth_date !== null ? profile.birth_date : "");
      this.memo.set(profile.memo !== null ? profile.memo : "");
      this.companyId.set(profile.company !== null ? profile.company : "");
      this.language.set(profile.language ? profile.language : "");

      // this is temporary measure until Profile API issue is solved
      this.photoThumbnail.set(
        profile.registration_photo_thumbnail2 !== null
          ? profile.registration_photo_thumbnail2
          : "",
      );

      this.activeLanguage = profile.active_language;
    } catch (error: any) {
      this.errorString = error.message;
    }
  }

  get waitingForResponse(): boolean {
    return this.isWaitingForResponse;
  }

  set waitingForResponse(isWaiting: boolean) {
    this.isWaitingForResponse = isWaiting;
  }

  /**
   * Helper function to update an observable from an Event
   * @param property Observable property
   * @param eventOrValue Event
   */
  @action
  onUpdateProperty = (
    property: IObservableValue<string>,
    eventOrValue: string | Date | { target?: { value: string } },
  ) => {
    const form = this.form.current as any;
    form.classList.remove("was-validated");
    this.errorString = "";

    const target =
      typeof eventOrValue === "object" && "target" in eventOrValue
        ? eventOrValue.target
        : undefined;
    if (target !== undefined) {
      property.set(target.value);
    } else {
      // A date picker passes the value itself, not an event.
      property.set(eventOrValue as string);
    }
  };

  /**
   * Form validator which checks if all fields pass validation and
   * adds proper styling in case validation fails plus it also
   * stops event propagation.
   *
   * @param event The submit DOM event
   */
  isFormValid(event: React.SyntheticEvent): boolean {
    const form = this.form.current as any;
    if (!form.checkValidity()) {
      event.stopPropagation();
      form.classList.add("was-validated");
      return false;
    } else {
      form.classList.add("was-validated");
      return true;
    }
  }

  /**
   * Set user property from React component state when the state is not empty string.
   * Otherwise set the property value to null.
   * @param user User instance/object
   * @param propName Property name
   * @param stateName React component state name
   */
  setUserPropertyOrNull(
    user: User,
    propName: string,
    stateName: "companyId" | "gender" | "language" | "hireDate" | "birthday",
  ) {
    (user as Record<string, unknown>)[propName] = this[stateName].get()
      ? this[stateName].get()
      : null;
  }

  /**
   * Create User instance/object from React component state.
   */
  createUserData(): User {
    const user: User = new Object() as User;
    user.email = this.email.get();
    user.employee_id = this.employeeId.get();
    user.last_name = this.lastName.get();
    user.first_name = this.firstName.get();
    user.last_name_kana = this.hiraganaLast.get();
    user.first_name_kana = this.hiraganaFirst.get();
    user.department = this.department.get();
    user.job_title = this.jobTitle.get();
    user.memo = this.memo.get();
    this.setUserPropertyOrNull(user, "company_id", "companyId");
    this.setUserPropertyOrNull(user, "gender", "gender");
    this.setUserPropertyOrNull(user, "language", "language");
    this.setUserPropertyOrNull(user, "hiring_date", "hireDate");
    this.setUserPropertyOrNull(user, "birth_date", "birthday");
    return user;
  }

  /**
   * Event handler for handling submit events
   */
  @action
  onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();

    if (!this.isFormValid(event)) {
      return;
    }

    this.waitingForResponse = true;

    try {
      const userFormData = createUserFormDataWithoutGroup(
        this.createUserData(),
      );
      const uuid = this.uuid.get();
      if (!uuid) return;
      await this.userService.updateWithForm(uuid, userFormData);
    } catch (error: any) {
      runInAction(() => {
        this.errorString = error.message;
        this.waitingForResponse = false;
      });
      return;
    }

    runInAction(() => {
      this.waitingForResponse = false;
    });

    this.props.onSubmitted();
  };

  toggleHiragana = () => {
    if (this.language.get() === "en" || this.language.get() === "zh") {
      return "none";
    } else {
      return "flex";
    }
  };

  renderPhoto(): JSX.Element {
    const photo = this.photoThumbnail.get();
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
    return (
      <Container className={`d-flex ${style["profile-box"]}`}>
        <Form
          id="userProfileForm"
          className={`needs-validation form-horizontal ${
            style["profile-card"]
          }`}
          noValidate={true}
          ref={this.form as any}
          onSubmit={(e) => void this.onSubmit(e)}
        >
          <div className={`${style.banner}`} />
          <div className={`${style.form} ${style["full-page"]}`}>
            <div className="d-flex justify-content-center">
              <div className={`${style["profile-image-container"]}`}>
                <Figure className={`${style["profile-image-wrapper"]}`}>
                  {this.renderPhoto()}
                </Figure>
                <Link
                  className={`${style["profile-upload"]}`}
                  to="/profile/photo"
                >
                  <FontAwesomeIcon icon="fa-camera" />
                </Link>
              </div>
            </div>

            <p className="text-right">
              <span className={style.emphasis}>*</span>{" "}
              {window.gettext("REQUIRED_FIELD")}
            </p>

            <div>
              {this.errorString && (
                <Alert show variant="danger">
                  {this.errorString}
                </Alert>
              )}
            </div>

            <Col>
              <TextInputGroup
                controlId="formGridProfileEmployeeId"
                labelText={window.gettext("Employee ID")}
                required={false}
                value={this.employeeId.get()}
                onChange={this.onUpdateProperty.bind(this, this.employeeId)}
                maxLength={25}
              />

              <TextInputGroup
                controlId="formGridProfileLastName"
                labelText={window.gettext("Last Name")}
                required={true}
                value={this.lastName.get()}
                onChange={this.onUpdateProperty.bind(this, this.lastName)}
              />

              <TextInputGroup
                controlId="formGridProfileFirstName"
                labelText={window.gettext("First Name")}
                required={true}
                value={this.firstName.get()}
                onChange={this.onUpdateProperty.bind(this, this.firstName)}
              />

              <TextInputGroup
                style={{ display: this.toggleHiragana() }}
                controlId="formGridProfileLastNameKana"
                labelText={window.gettext("Hiragana Last Name")}
                required={false}
                value={this.hiraganaLast.get()}
                onChange={this.onUpdateProperty.bind(this, this.hiraganaLast)}
              />

              <TextInputGroup
                style={{ display: this.toggleHiragana() }}
                controlId="formGridProfileLastNameKana"
                labelText={window.gettext("Hiragana First Name")}
                required={false}
                value={this.hiraganaFirst.get()}
                onChange={this.onUpdateProperty.bind(this, this.hiraganaFirst)}
              />

              <EmailInputGroup
                controlId="formGridProfileEmail"
                labelText={window.gettext("Email")}
                required={true}
                value={this.email.get()}
                onChange={this.onUpdateProperty.bind(this, this.email)}
              />

              <DropdownInputGroup
                controlId="formGridProfileLanguage"
                labelText={window.gettext("Language")}
                required={false}
                value={this.language.get() || ""}
                options={[
                  {
                    text: window.gettext("Not selected"),
                    value: "",
                  },
                  {
                    text: "日本語",
                    value: Language.Japanese,
                  },
                  {
                    text: "English",
                    value: Language.English,
                  },
                  {
                    text: "中文",
                    value: Language.Chinese,
                  },
                ]}
                onChange={this.onUpdateProperty.bind(this, this.language)}
              />

              <DropdownInputGroup
                controlId="formGridProfileGender"
                labelText={window.gettext("Gender")}
                required={false}
                value={this.gender.get()}
                options={[
                  {
                    text: window.gettext("Not selected"),
                    value: "",
                  },
                  {
                    text: window.gettext("Female"),
                    value: Gender.Female,
                  },
                  {
                    text: window.gettext("Male"),
                    value: Gender.Male,
                  },
                ]}
                onChange={this.onUpdateProperty.bind(this, this.gender)}
              />

              <TextInputGroup
                controlId="formGridProfileDepartment"
                labelText={window.gettext("Department")}
                required={false}
                value={this.department.get()}
                onChange={this.onUpdateProperty.bind(this, this.department)}
              />

              <TextInputGroup
                controlId="formGridProfilePosition"
                labelText={window.gettext("Position")}
                required={false}
                value={this.jobTitle.get()}
                onChange={this.onUpdateProperty.bind(this, this.jobTitle)}
              />

              <DateInputGroup
                controlId="formGridProfileHireDate"
                labelText={window.gettext("Hire Date")}
                required={false}
                value={this.hireDate.get()}
                onChange={this.onUpdateProperty.bind(this, this.hireDate)}
                language={this.activeLanguage}
              />

              <DateInputGroup
                controlId="formGridProfileBirthday"
                labelText={window.gettext("Birthday")}
                required={false}
                value={this.birthday.get()}
                onChange={this.onUpdateProperty.bind(this, this.birthday)}
                language={this.activeLanguage}
              />

              <TextAreaInputGroup
                controlId="formGridProfileMemo"
                labelText={window.gettext("Memo")}
                required={false}
                value={this.memo.get()}
                onChange={this.onUpdateProperty.bind(this, this.memo)}
              />
            </Col>

            <div>
              <Button
                block={true}
                id="submitButton"
                variant="primary"
                type="submit"
                disabled={this.waitingForResponse}
              >
                {window.gettext("Save Profile")}
              </Button>
            </div>
          </div>
        </Form>
      </Container>
    );
  }
}
