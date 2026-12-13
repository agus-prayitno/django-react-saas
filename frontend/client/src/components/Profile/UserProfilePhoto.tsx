import React, { Component } from "react";
import {
  Alert,
  Button,
  Col,
  Container,
  Figure,
  Form,
  Row,
} from "react-bootstrap";
import {
  makeObservable,
  observable,
  IObservableValue,
  action,
  runInAction,
} from "mobx";
import { inject, observer } from "mobx-react";
import {
  IUserService,
  IUserFormService,
  IUserServiceFactory,
  UserProfile,
} from "_common/services/UserService";
import ImageUpload from "_common/components/ImageUpload/ImageUpload";
import placeholderPhoto from "./managercard-200_200.png";
import { HttpFormDataService } from "_common/services/HttpService";
import { FormHeaders } from "_common/services/Headers";

import style from "./UserProfilePhoto.module.scss";

const http = new HttpFormDataService();
const headers = new FormHeaders();

interface IUserProfilePhotoProperty {
  user?: IUserFormService;
  userServiceFactory?: IUserServiceFactory;
  onSubmitted: () => void;
}

interface IUserProfilePhotoState {
  id: IObservableValue<number>;
  uuid: IObservableValue<string>;
  firstName: IObservableValue<string>;
  lastName: IObservableValue<string>;
  photo_thumbnail: IObservableValue<string>;
}

const injector = (stores, props, context) => {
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
export default class UserProfilePhoto extends Component<
  IUserProfilePhotoProperty,
  IUserProfilePhotoState
> {
  // Error string to display
  @observable errorString: string = "";

  // Disable multiple clicks
  @observable isWaitingForResponse: boolean = false;

  // The service to send backend requests
  userService: IUserFormService;

  // Form fields
  id: IObservableValue<number | undefined> = observable.box<number>();
  uuid: IObservableValue<string | undefined> = observable.box<string>();
  firstName: IObservableValue<string> = observable.box<string>("");
  lastName: IObservableValue<string> = observable.box<string>("");
  photoThumbnail: IObservableValue<string | undefined> = observable.box<
    string | undefined
  >("");

  // Forward ref to handle validation
  form = React.createRef<any>();

  imageFormData = observable.box<FormData>(new FormData());

  constructor(props: IUserProfilePhotoProperty) {
    super(props);
    makeObservable(this);
    this.userService = props.user!;
  }

  /**
   * Initialize input form based on the existing data from backend API.
   */
  @action
  async initializeForm() {
    try {
      const response = await (this.userService as IUserService).getProfile();
      if (!response) return;
      const profile: UserProfile = response.profile;
      this.uuid.set(profile.uuid);
      runInAction(() => {
        this.lastName.set(profile.last_name !== null ? profile.last_name : "");
        this.firstName.set(
          profile.first_name !== null ? profile.first_name : "",
        );
      });

      // this is temporary measure until Profile API issue is solved
      const user: UserProfile = await (this.userService as IUserService).get(
        profile.uuid,
      );
      runInAction(() => {
        this.photoThumbnail.set(
          user.registration_photo_thumbnail2 !== null
            ? user.registration_photo_thumbnail2
            : "",
        );
      });
    } catch (error: any) {
      runInAction(() => {
        this.errorString = error.message;
      });
    }
  }

  componentDidMount() {
    this.initializeForm();
  }

  get waitingForResponse(): boolean {
    return this.isWaitingForResponse;
  }

  set waitingForResponse(isWaiting: boolean) {
    this.isWaitingForResponse = isWaiting;
  }

  get isPhotoDataUnset(): boolean {
    return !this.imageFormData.get().has("registration_photo");
  }

  /**
   * Event handler for handling submit events
   */
  @action
  onSubmit = async (event) => {
    event.preventDefault();
    this.waitingForResponse = true;

    try {
      const uuid = this.uuid.get();
      if (!uuid) return;
      await this.userService.updateWithForm(uuid, this.imageFormData.get());
    } catch (error: any) {
      runInAction(() => {
        this.errorString = error.message;
      });
      return;
    } finally {
      runInAction(() => {
        this.waitingForResponse = false;
      });
    }

    this.props.onSubmitted();
  };

  /**
   * Event handler to listen to changes on image data
   */
  onImageSelected = (formData: FormData) => {
    runInAction(() => {
      this.errorString = "";
      this.imageFormData.set(formData);
    });
  };

  /**
   * Event handler to listen to error on image data form
   */
  @action
  onImageDataError = (error) => {
    this.errorString = error.message;
  };

  /**
   * Event handler to react on image deletion event
   */
  onImageRemoved = () => {
    const updatedFormData = new FormData();
    for (const [key, value] of this.imageFormData.get().entries()) {
      if (key !== "registration_photo") {
        updatedFormData.append(key, value);
      }
    }
    runInAction(() => {
      this.imageFormData.set(updatedFormData);
      this.errorString = "";
    });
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
          className={`needs-validation ${style["profile-card"]}`}
          noValidate={true}
          ref={this.form as any}
          onSubmit={this.onSubmit}
        >
          <div className={`${style.banner}`} />
          <div className={`${style.form}`}>
            <Form.Group>
              <div className="d-flex justify-content-center">
                <div className={`${style["profile-image-container"]}`}>
                  <Figure className={`${style["profile-image-wrapper"]}`}>
                    {this.renderPhoto()}
                  </Figure>
                </div>
              </div>

              <Row className="justify-content-md-center">
                <Col md="auto">
                  <span>
                    {this.lastName.get()} {this.firstName.get()}
                  </span>
                </Col>
              </Row>
            </Form.Group>

            <Form.Group
              as={Row}
              controlId="formGridProfilePhotoNote"
              className="justify-content-md-center"
            >
              <Col md="auto">
                <span>
                  {window.gettext(
                    "Please upload your profile photo which has size less than 5MB.",
                  )}
                </span>
              </Col>
            </Form.Group>

            {this.errorString && (
              <Alert show variant="danger">
                {this.errorString}
              </Alert>
            )}

            <Form.Group
              as={Row}
              controlId="formGridProfilePhotoFile"
              className="justify-content-md-center"
            >
              <Col md="auto">
                <ImageUpload
                  onError={this.onImageDataError}
                  onImageSelected={this.onImageSelected}
                  onImageRemoved={this.onImageRemoved}
                />
              </Col>
            </Form.Group>

            <div>
              <Button
                block={true}
                id="submitButton"
                variant="primary"
                type="submit"
                disabled={
                  this.waitingForResponse ||
                  this.isPhotoDataUnset ||
                  this.errorString !== ""
                }
              >
                {window.gettext("Upload Photo")}
              </Button>
            </div>
          </div>
        </Form>
      </Container>
    );
  }
}
