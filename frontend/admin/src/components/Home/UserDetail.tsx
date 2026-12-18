import React, { Component } from "react";
import { Row, Form, Col, Button, Alert, Dropdown, Card } from "react-bootstrap";
import SafeAnchor from "react-bootstrap/SafeAnchor";
import { observer, inject } from "mobx-react";
import {
  makeObservable,
  observable,
  action,
  IObservableValue,
  runInAction,
} from "mobx";
import { UserProfile, createUserFormData } from "_common/services/UserService";
import ImageUpload from "./image-upload/ImageUpload";
import { HttpFormDataService } from "_common/services/HttpService";
import { FormHeaders } from "_common/services/Headers";
import {
  IUserFormService,
  IUserServiceFactory,
} from "../../services/UserService";
import { DateInputGroup } from "_common/components/Form/DateInputGroup";

const http = new HttpFormDataService();
const headers = new FormHeaders();

interface IUserDetailProperty {
  user: IUserFormService;
  userServiceFactory: IUserServiceFactory;
  match: any;
  history: any;
}

interface IUserDetailState {
  employeeNumber: IObservableValue<string>;
  firstName: IObservableValue<string>;
  lastName: IObservableValue<string>;
  hiraganaFirst: IObservableValue<string>;
  hiraganaLast: IObservableValue<string>;
  email: IObservableValue<string>;
  birthday: IObservableValue<string>;
  position: IObservableValue<string>;
  department: IObservableValue<string>;
  hireDate: IObservableValue<string>;
  memo: IObservableValue<string>;
}

export class Gender {
  private static readonly F = "F";
  private static readonly M = "M";
  // tslint:disable-next-line:member-ordering
  static readonly Female = new Gender(Gender.F, "Female");
  // tslint:disable-next-line:member-ordering
  static readonly Male = new Gender(Gender.M, "Male");

  // private to disallow creating other instances of this type
  private constructor(
    private keyString: string,
    public readonly valueString: any,
  ) {}

  get key(): string {
    return this.keyString;
  }

  get value(): string {
    return window.gettext(this.valueString);
  }

  // tslint:disable-next-line:member-ordering
  static find(key: string): Gender {
    switch (key) {
      case Gender.M:
        return Gender.Male;
      case Gender.F:
        return Gender.Female;
      default:
        return Gender.Male;
    }
  }
}

export class Language {
  private static readonly ja = "ja";
  private static readonly en = "en";
  private static readonly zh = "zh";
  // Deliberately left out of gettrans, they should always be these.
  // tslint:disable-next-line:member-ordering
  static readonly JAPANESE = new Language(Language.ja, "日本語");
  // tslint:disable-next-line:member-ordering
  static readonly ENGLISH = new Language(Language.en, "English");
  // tslint:disable-next-line:member-ordering
  static readonly CHINESE = new Language(Language.zh, "中文");

  // private to disallow creating other instances of this type
  private constructor(
    private keyString: string,
    public readonly value: any,
  ) {}

  get key(): string {
    return this.keyString;
  }

  // tslint:disable-next-line:member-ordering
  static find(key: string): Language {
    switch (key) {
      case Language.ja:
        return Language.JAPANESE;
      case Language.en:
        return Language.ENGLISH;
      case Language.zh:
        return Language.CHINESE;
      default:
        return Language.JAPANESE;
    }
  }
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
export default class UserDetail extends Component<
  IUserDetailProperty,
  IUserDetailState
> {
  // Error string to display
  @observable errorString: string = "";

  // Current logged in user language
  @observable activeLanguage?: string = undefined;

  // Forward ref to handle validation
  form = React.createRef<any>();

  // Disable multiple clicks
  @observable isWaitingForResponse: boolean = false;

  // Form fields
  hrUser = observable.box<boolean>(false);
  dashboardUser = observable.box<boolean>(false);
  employeeNumber = observable.box<string>("");
  firstName = observable.box<string>("");
  lastName = observable.box<string>("");
  hiraganaFirst = observable.box<string>("");
  hiraganaLast = observable.box<string>("");
  email = observable.box<string>("");
  gender = observable.box<string>("");
  birthday = observable.box("");
  position = observable.box<string>("");
  department = observable.box<string>("");
  hireDate = observable.box<string>("");
  memo = observable.box<string>("");
  companyId = observable.box<number>();
  language = observable.box<string>("");
  uuid: string = "";

  // The service to send backend requests
  userService: IUserFormService;

  imageFormData = observable.box<FormData>(new FormData());

  constructor(props: IUserDetailProperty) {
    super(props);
    makeObservable(this);
    this.userService = this.props.user;
  }

  get error(): string {
    return this.errorString;
  }

  set error(errorString: string) {
    this.errorString = errorString;
  }

  get waitingForResponse(): boolean {
    return this.isWaitingForResponse;
  }

  set waitingForResponse(waiting: boolean) {
    this.isWaitingForResponse = waiting;
  }

  componentDidMount() {
    void this.loadUser();
  }

  async loadUser() {
    if (this.props.match.params.uuid) {
      const user = (await this.props.user.get(
        this.props.match.params.uuid,
      )) as UserProfile;

      runInAction(() => {
        this.employeeNumber.set(user.employee_id ? user.employee_id : "");
        this.firstName.set(user.first_name ? user.first_name : "");
        this.lastName.set(user.last_name ? user.last_name : "");
        this.hiraganaFirst.set(
          user.first_name_kana ? user.first_name_kana : "",
        );
        this.hiraganaLast.set(user.last_name_kana ? user.last_name_kana : "");
        this.gender.set(user.gender ? user.gender : "");
        this.email.set(user.email ? user.email : "");
        this.birthday.set(user.birth_date ? user.birth_date : "");
        this.position.set(user.job_title ? user.job_title : "");
        this.department.set(user.department ? user.department : "");
        this.hireDate.set(user.hiring_date ? user.hiring_date : "");
        this.memo.set(user.memo ? user.memo : "");
        this.language.set(user.language ? user.language : "");
        this.hrUser.set(user.hr_user ? user.hr_user : false);
        this.dashboardUser.set(
          user.dashboard_user ? user.dashboard_user : false,
        );
      });
      this.uuid = user.uuid;
    }
    if (this.props.match.params.companyId) {
      this.companyId.set(
        this.props.match.params.companyId
          ? this.props.match.params.companyId
          : "",
      );
    }

    await this.getCurrentLanguage();
  }

  @action
  async getCurrentLanguage() {
    const profile = await this.userService.getProfile();
    if (!profile) return;
    runInAction(() => {
      this.activeLanguage = profile.profile.active_language;
    });
  }

  /**
   * Event handler to set the language property
   * @param eventKey The eventKey of the <DropDown> react-bootstrap component
   * @param event The onSelect event object
   */
  @action
  onSelectLanguage = async (
    eventKey: string | null,
    event: { preventDefault(): void },
  ) => {
    event.preventDefault();
    this.language.set(eventKey ?? "");
  };

  /**
   * Event handler to set the gender property
   * @param eventKey The eventKey of the <DropDown> react-bootstrap component
   * @param event The onSelect event object
   */
  @action
  onSelectGender = async (
    eventKey: string | null,
    event: { preventDefault(): void },
  ) => {
    event.preventDefault();
    this.gender.set(eventKey ?? "");
  };

  /**
   * Helper function to update an observable from an Event
   * @param property Observable property
   * @param event Event
   */
  @action
  onUpdateProperty = (
    property: IObservableValue<string>,
    eventOrValue: string | Date | { target?: { value: string } },
  ) => {
    const target =
      typeof eventOrValue === "object" && "target" in eventOrValue
        ? eventOrValue.target
        : undefined;
    if (target !== undefined) {
      property.set(target.value);
    } else {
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
  formValidationPasses(event: React.SyntheticEvent) {
    event.preventDefault();
    const form = this.form.current as any;
    if (!form.checkValidity()) {
      event.stopPropagation();
      form.classList.add("was-validated");
      return false;
    }
    form.classList.add("was-validated");
    return true;
  }

  mergeForms(form1: FormData, form2: FormData): FormData {
    const merged = new FormData();
    for (const entry of form1.entries()) {
      merged.append(entry[0], entry[1]);
    }
    for (const entry of form2.entries()) {
      merged.append(entry[0], entry[1]);
    }
    return merged;
  }

  getBackUrl = () => {
    return `/home/company/show/${this.companyId}`;
  };

  goBackToCompanyList = () => {
    this.props.history.push(this.getBackUrl());
  };

  onReturnClicked = async (event: unknown) => {
    this.goBackToCompanyList();
  };

  /**
   * Event handler for handling submit events
   */
  @action
  onSubmit = async (event: React.SyntheticEvent) => {
    if (!this.formValidationPasses(event)) {
      return;
    }

    this.waitingForResponse = true;

    const userFormData = createUserFormData({
      birth_date: this.birthday.get(),
      company: this.companyId.get(),
      dashboard_user: this.dashboardUser.get(),
      department: this.department.get(),
      email: this.email.get(),
      employee_id: this.employeeNumber.get(),
      first_name: this.firstName.get(),
      first_name_kana: this.hiraganaFirst.get(),
      gender: this.gender.get(),
      hiring_date: this.hireDate.get(),
      hr_user: this.hrUser.get(),
      job_title: this.position.get(),
      language: this.language.get(),
      last_name: this.lastName.get(),
      last_name_kana: this.hiraganaLast.get(),
      memo: this.memo.get(),
      uuid: this.uuid,
    });

    const userAndImageDataForm = this.mergeForms(
      userFormData,
      this.imageFormData.get(),
    );

    try {
      if (this.props.match.params.uuid) {
        await this.userService.updateWithForm(
          this.props.match.params.uuid,
          userAndImageDataForm,
        );
      } else {
        await this.userService.createWithForm(userAndImageDataForm);
      }
      await this.props.history.goBack();
    } catch (e: any) {
      runInAction(() => {
        this.error = e.message;
      });
    }

    runInAction(() => {
      this.waitingForResponse = false;
    });
  };

  /**
   * Event handler to set if user is HR user
   */

  @action
  onHRUserSelected = async (event: React.ChangeEvent<HTMLInputElement>) => {
    this.hrUser.set(event.target.checked);
  };

  /**
   * Event handler to set if user has access to dashboard
   */

  @action
  onDashboardUserSelected = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    this.dashboardUser.set(event.target.checked);
  };

  /**
   * Event handler to listen to image data changes
   */
  onImageSelected = () => {
    return (formData: FormData) => this.imageFormData.set(formData);
  };

  onError = (e: Error) => {
    this.error = e.message;
  };

  toggleHiragana = () => {
    if (this.language.get() === "en" || this.language.get() === "zh") {
      return "none";
    } else {
      return "flex";
    }
  };

  render() {
    return (
      <Row>
        <Col>
          <Card>
            <Card.Body>
              <Card.Title>{window.gettext("User registration")}</Card.Title>
              {this.errorString && (
                <Alert show variant="danger">
                  {this.error}
                </Alert>
              )}
              <Form
                id="userForm"
                className="needs-validation"
                noValidate={true}
                ref={this.form as any}
              >
                <Row className="mb-2">
                  <Col sm={2}>
                    {window.gettext("Employee Photo")} <br />
                    <Form.Group as={Col} controlId="formGridEmployeePhoto">
                      <ImageUpload
                        onError={this.onError}
                        onImageSelected={this.onImageSelected()}
                      />
                    </Form.Group>
                  </Col>
                  <Col sm={10}>
                    <Row>
                      <Col sm={4} className="text-right">
                        {window.gettext("HR User")}
                      </Col>
                      <Form.Group as={Col} controlId="formGridHRUser">
                        <Form.Check
                          type="checkbox"
                          checked={this.hrUser.get()}
                          onChange={(e) => void this.onHRUserSelected(e)}
                        />
                      </Form.Group>
                    </Row>

                    <Row>
                      <Col sm={4} className="text-right">
                        {window.gettext("User can access dashboard")}
                      </Col>
                      <Form.Group as={Col} controlId="formGridDashboardUser">
                        <Form.Check
                          type="checkbox"
                          checked={this.dashboardUser.get()}
                          onChange={(e) => void this.onDashboardUserSelected(e)}
                        />
                      </Form.Group>
                    </Row>
                    <Row>
                      <Col sm={4} className="text-right">
                        {window.gettext("Employee Number")}
                      </Col>
                      <Form.Group
                        sm={8}
                        as={Col}
                        controlId="formGridEmployeeNumber"
                      >
                        <Form.Control
                          type="text"
                          placeholder={window.gettext("Employee Number")}
                          value={this.employeeNumber.get()}
                          onChange={this.onUpdateProperty.bind(
                            this,
                            this.employeeNumber,
                          )}
                        />
                      </Form.Group>
                    </Row>
                    <Row>
                      <Col sm={4} className="text-right">
                        {window.gettext("Name")}
                      </Col>
                      <Col sm={8}>
                        <Row>
                          <Form.Group
                            as={Col}
                            sm={6}
                            controlId="formGridLastName"
                          >
                            <Form.Control
                              type="text"
                              placeholder={window.gettext("Last Name")}
                              required={true}
                              value={this.lastName.get()}
                              onChange={this.onUpdateProperty.bind(
                                this,
                                this.lastName,
                              )}
                            />
                          </Form.Group>
                          <Form.Group
                            as={Col}
                            sm={6}
                            controlId="formGridFirstName"
                          >
                            <Form.Control
                              type="text"
                              placeholder={window.gettext("First Name")}
                              required={true}
                              value={this.firstName.get()}
                              onChange={this.onUpdateProperty.bind(
                                this,
                                this.firstName,
                              )}
                            />
                          </Form.Group>
                        </Row>
                      </Col>
                    </Row>

                    <Row style={{ display: this.toggleHiragana() }}>
                      <Col sm={4} className="text-right">
                        {window.gettext("Hiragana")}
                      </Col>
                      <Col sm={8}>
                        <Row>
                          <Form.Group
                            as={Col}
                            sm={6}
                            controlId="formGridHiraganaLastName"
                          >
                            <Form.Control
                              type="text"
                              placeholder={window.gettext("Hiragana Last Name")}
                              value={this.hiraganaLast.get()}
                              onChange={this.onUpdateProperty.bind(
                                this,
                                this.hiraganaLast,
                              )}
                            />
                          </Form.Group>
                          <Form.Group
                            as={Col}
                            sm={6}
                            controlId="formGridHiraganaFirstName"
                          >
                            <Form.Control
                              type="text"
                              placeholder={window.gettext(
                                "Hiragana First Name",
                              )}
                              value={this.hiraganaFirst.get()}
                              onChange={this.onUpdateProperty.bind(
                                this,
                                this.hiraganaFirst,
                              )}
                            />
                          </Form.Group>
                        </Row>
                      </Col>
                    </Row>

                    <Row>
                      <Col sm={4} className="text-right">
                        {window.gettext("Mail")}
                      </Col>
                      <Form.Group as={Col} sm={8} controlId="formGridEmail">
                        <Form.Control
                          type="email"
                          required={true}
                          placeholder={window.gettext(
                            "Enter user e-mail address",
                          )}
                          value={this.email.get()}
                          onChange={this.onUpdateProperty.bind(
                            this,
                            this.email,
                          )}
                        />
                      </Form.Group>
                    </Row>

                    <Row>
                      <Col sm={4} className="text-right">
                        {window.gettext("Language")}
                      </Col>
                      <Form.Group as={Col} sm={8} controlId="formGridLanguage">
                        <Dropdown>
                          <Dropdown.Toggle
                            id="dropdown-basic"
                            variant="outline-primary"
                          >
                            {this.language.get()
                              ? Language.find(this.language.get()).value
                              : window.gettext("Not selected")}
                          </Dropdown.Toggle>

                          <Dropdown.Menu>
                            <Dropdown.Item
                              as={SafeAnchor}
                              eventKey={Language.JAPANESE.key}
                              onSelect={(k, e) =>
                                void this.onSelectLanguage(k, e)
                              }
                            >
                              {Language.JAPANESE.value}
                            </Dropdown.Item>
                            <Dropdown.Item
                              as={SafeAnchor}
                              eventKey={Language.ENGLISH.key}
                              onSelect={(k, e) =>
                                void this.onSelectLanguage(k, e)
                              }
                            >
                              {Language.ENGLISH.value}
                            </Dropdown.Item>
                            <Dropdown.Item
                              as={SafeAnchor}
                              eventKey={Language.CHINESE.key}
                              onSelect={(k, e) =>
                                void this.onSelectLanguage(k, e)
                              }
                            >
                              {Language.CHINESE.value}
                            </Dropdown.Item>
                          </Dropdown.Menu>
                        </Dropdown>
                      </Form.Group>
                    </Row>

                    <Row className="mb-2">
                      <Col sm={4} className="text-right">
                        {window.gettext("Gender")}
                      </Col>
                      <Col sm={8}>
                        <Dropdown>
                          <Dropdown.Toggle
                            id="dropdown-basic"
                            variant="outline-primary"
                          >
                            {this.gender.get()
                              ? Gender.find(this.gender.get()).value
                              : window.gettext("Not selected")}
                          </Dropdown.Toggle>

                          <Dropdown.Menu>
                            <Dropdown.Item
                              as={SafeAnchor}
                              eventKey={Gender.Female.key}
                              onSelect={(k, e) =>
                                void this.onSelectGender(k, e)
                              }
                            >
                              {Gender.Female.value}
                            </Dropdown.Item>
                            <Dropdown.Item
                              as={SafeAnchor}
                              eventKey={Gender.Male.key}
                              onSelect={(k, e) =>
                                void this.onSelectGender(k, e)
                              }
                            >
                              {Gender.Male.value}
                            </Dropdown.Item>
                          </Dropdown.Menu>
                        </Dropdown>
                      </Col>
                    </Row>

                    <Row className="mb-2">
                      <Col sm={4} className="text-right">
                        {window.gettext("Birthday")}
                      </Col>
                      <DateInputGroup
                        as={Col}
                        controlId="formGridBirthday"
                        placeholder={window.gettext("Birthday")}
                        required={true}
                        value={this.birthday.get()}
                        onChange={this.onUpdateProperty.bind(
                          this,
                          this.birthday,
                        )}
                        language={this.activeLanguage}
                      />
                    </Row>

                    <Row className="mb-2">
                      <Col sm={4} className="text-right">
                        {window.gettext("Position")}
                      </Col>
                      <Form.Group as={Col} sm={8} controlId="formGridPosition">
                        <Form.Control
                          type="text"
                          placeholder={window.gettext("Position")}
                          value={this.position.get()}
                          onChange={this.onUpdateProperty.bind(
                            this,
                            this.position,
                          )}
                        />
                      </Form.Group>
                    </Row>

                    <Row className="mb-2">
                      <Col sm={4} className="text-right">
                        {window.gettext("Department")}
                      </Col>
                      <Form.Group
                        as={Col}
                        sm={8}
                        controlId="formGridDepartment"
                      >
                        <Form.Control
                          type="text"
                          placeholder={window.gettext("Enter department")}
                          value={this.department.get()}
                          onChange={this.onUpdateProperty.bind(
                            this,
                            this.department,
                          )}
                        />
                      </Form.Group>
                    </Row>

                    <Row className="mb-2">
                      <Col sm={4} className="text-right">
                        {window.gettext("Hire Date")}
                      </Col>
                      <DateInputGroup
                        as={Col}
                        controlId="formGridHireDate"
                        placeholder={window.gettext("Hire Date")}
                        required={true}
                        value={this.hireDate.get()}
                        onChange={this.onUpdateProperty.bind(
                          this,
                          this.hireDate,
                        )}
                        language={this.activeLanguage}
                      />
                    </Row>

                    <Row className="mb-2">
                      <Col sm={4} className="text-right">
                        {window.gettext("Memo")}
                      </Col>
                      <Form.Group sm={8} as={Col} controlId="formGridMemo">
                        <Form.Control
                          placeholder={window.gettext("Memo")}
                          as="textarea"
                          rows={3}
                          value={this.memo.get()}
                          onChange={this.onUpdateProperty.bind(this, this.memo)}
                        />
                      </Form.Group>
                    </Row>
                  </Col>
                </Row>

                <Button
                  id="submitButton"
                  variant="primary"
                  type="submit"
                  disabled={this.waitingForResponse}
                  onClick={(e) => void this.onSubmit(e)}
                >
                  {window.gettext("Save")}
                </Button>

                <Button
                  id="backButton"
                  variant="primary"
                  className={"float-right"}
                  onClick={(e) => void this.onReturnClicked(e)}
                >
                  {window.gettext("Go back")}
                </Button>
              </Form>
            </Card.Body>
          </Card>
        </Col>
      </Row>
    );
  }
}
