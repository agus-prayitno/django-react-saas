import { Component } from "react";
import {
  Form,
  Row,
  Col,
  Card,
  Button,
  Alert,
  FormCheck,
} from "react-bootstrap";
import { observer, inject } from "mobx-react";
import {
  makeObservable,
  observable,
  action,
  runInAction,
  IObservableValue,
} from "mobx";
import { ICompanyService, Company } from "_common/services/CompanyService";
import { DateInputGroup } from "_common/components/Form/DateInputGroup";
import { IUserService } from "_common/services/UserService";
import moment from "moment";
import { InputGroupShell } from "_common/components/Form/InputGroupShell";

@inject("service")
@observer
export default class CompanyEdit extends Component<any, any> {
  // Error string to display
  @observable error: string = "";

  // Disable multiple clicks
  @observable isWaitingForResponse: boolean = false;

  // Disable submission if dates are wrong
  @observable isValidForm = false;

  // Logged in user language
  @observable activeLanguage?: string = undefined;

  // If in edit mode, update an existing entry
  editMode: boolean = false;

  // Form fields
  companyName = observable.box<string>("");
  users = observable.box<string>("1");
  fromDate = observable.box<string>("");
  toDate = observable.box<string>("");
  orderId = observable.box<string>("");
  skipUpdateMail = observable.box<boolean>(false);

  companyService: ICompanyService;
  userService: IUserService;

  constructor(props: any) {
    super(props);
    makeObservable(this);

    this.companyService = this.props.service.company;
    this.userService = this.props.service.user;

    if (props.match.params.uuid) {
      this.editMode = true;
    }
  }

  componentDidMount() {
    if (this.editMode) {
      void this.getCompany(this.props.match.params.uuid);
    }

    void this.getCurrentLanguage();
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
   * Retreive a company
   */
  @action
  async getCompany(uuid: string) {
    try {
      const company: Company = await this.companyService.get(uuid);

      runInAction(() => {
        this.companyName.set(company.name);
        this.users.set(company.volume.toString());
        this.fromDate.set(company.from_date);
        this.toDate.set(company.to_date === null ? "" : company.to_date);
        this.orderId.set(company.order_id ? company.order_id : "");
        this.skipUpdateMail.set(company.skip_update_mail);
      });
    } catch (e: any) {
      runInAction(() => {
        this.error = e.message;
      });
    }
  }

  @action
  onClear = async (e: unknown) => {
    if (this.editMode) {
      await this.getCompany(this.props.match.params.uuid);
    } else {
      this.companyName.set("");
      this.users.set("1");
      this.fromDate.set("");
      this.toDate.set("");
      this.orderId.set("");
      this.skipUpdateMail.set(false);
    }

    runInAction(() => {
      this.isValidForm = false;
    });
  };

  onClearToDate = async (e: unknown) => {
    this.onUpdateProperty(this.toDate, "");
  };

  /**
   * Event handler for creating a company
   */
  @action
  onCreateCompany = async (event: React.FormEvent) => {
    event.preventDefault();

    this.isWaitingForResponse = true;

    try {
      await this.companyService.create({
        from_date: this.fromDate.get(),
        name: this.companyName.get(),
        order_id: this.orderId.get(),
        skip_update_mail: this.skipUpdateMail.get(),
        to_date: this.toDate.get() === "" ? null : this.toDate.get(),
        volume: parseInt(this.users.get(), 10),
      });

      this.props.history.goBack();
    } catch (e: any) {
      runInAction(() => {
        this.isWaitingForResponse = false;
        this.error = e.message;
      });
    }
  };

  /**
   * Event handler for editing a company
   */
  @action
  onEditCompany = async (event: React.FormEvent) => {
    event.preventDefault();

    this.isWaitingForResponse = true;

    try {
      await this.companyService.edit(this.props.match.params.uuid, {
        from_date: this.fromDate.get(),
        name: this.companyName.get(),
        order_id: this.orderId.get(),
        skip_update_mail: this.skipUpdateMail.get(),
        to_date: this.toDate.get() === "" ? null : this.toDate.get(),
        volume: parseInt(this.users.get(), 10),
      });

      this.props.history.goBack();
    } catch (e: any) {
      runInAction(() => {
        this.isWaitingForResponse = false;
        this.error = e.message;
      });
    }
  };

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
    const target =
      typeof eventOrValue === "object" && "target" in eventOrValue
        ? eventOrValue.target
        : undefined;
    if (target !== undefined) {
      property.set(target.value);
    } else {
      property.set(eventOrValue as string);
    }

    this.isValidForm = true;

    // Check that end period is after start period
    if (
      this.fromDate.get() === "" ||
      (this.fromDate.get() !== "" &&
        this.toDate.get() !== "" &&
        moment(this.toDate.get()).diff(moment(this.fromDate.get()), "days") <=
          0)
    ) {
      this.isValidForm = false;
    }

    // Check that name is not empty
    if (this.companyName.get() === "") {
      this.isValidForm = false;
    }
  };

  @action
  toggleCheckbox = (event: unknown) => {
    const currentValue: boolean = this.skipUpdateMail.get();
    this.skipUpdateMail.set(!currentValue);
  };

  render() {
    return (
      <Row>
        <Col>
          <Card>
            <Card.Body>
              <Card.Title>{window.gettext("Company detail")}</Card.Title>

              {this.error && (
                <Alert show variant="danger">
                  {this.error}
                </Alert>
              )}
              <Form>
                <Form.Row>
                  <InputGroupShell
                    as={Col}
                    controlId="formGridCompanyName"
                    required={true}
                    labelText={window.gettext("Company name")}
                  >
                    <Form.Control
                      type="text"
                      placeholder={window.gettext("Enter full company name")}
                      required={true}
                      value={this.companyName.get()}
                      onChange={this.onUpdateProperty.bind(
                        this,
                        this.companyName,
                      )}
                    />
                  </InputGroupShell>
                </Form.Row>

                <Form.Row>
                  <InputGroupShell
                    as={Col}
                    controlId="formGridUsers"
                    labelText={window.gettext("Number of licenses")}
                    required={true}
                  >
                    <Form.Control
                      type="number"
                      min={1}
                      required={true}
                      value={this.users.get()}
                      onChange={this.onUpdateProperty.bind(this, this.users)}
                    />
                  </InputGroupShell>
                  <Form.Group as={Col} controlId="formSkipMailChecbox">
                    <Form.Check>
                      <FormCheck.Input
                        isValid={false}
                        isInvalid={false}
                        type="checkbox"
                        checked={this.skipUpdateMail.get()}
                        onChange={this.toggleCheckbox}
                      />
                      <FormCheck.Label>
                        {window.gettext("NOTIFICATION_MAIL_NOT_REQUIRED")}
                      </FormCheck.Label>
                    </Form.Check>
                  </Form.Group>
                </Form.Row>

                <Form.Row>
                  <DateInputGroup
                    as={Col}
                    controlId="formGridFromDate"
                    labelText={window.gettext("Period start")}
                    placeholder={window.gettext("Activation Period From")}
                    required={true}
                    value={this.fromDate.get()}
                    onChange={this.onUpdateProperty.bind(this, this.fromDate)}
                    language={this.activeLanguage}
                  />

                  <DateInputGroup
                    as={Col}
                    controlId="formGridToDate"
                    labelText={window.gettext("Period end")}
                    placeholder={window.gettext("Activation Period To")}
                    required={false}
                    value={this.toDate.get()}
                    canReset={true}
                    onReset={(e) => void this.onClearToDate(e)}
                    onChange={this.onUpdateProperty.bind(this, this.toDate)}
                    language={this.activeLanguage}
                  />

                  <Form.Group as={Col} controlId="formGridOrderId">
                    <Form.Label>{window.gettext("Order ID")}</Form.Label>
                    <Form.Control
                      placeholder={window.gettext("Order ID")}
                      type="text"
                      value={this.orderId.get()}
                      onChange={this.onUpdateProperty.bind(this, this.orderId)}
                    />
                  </Form.Group>
                </Form.Row>

                {this.editMode ? (
                  <Button
                    variant="primary"
                    type="submit"
                    onClick={(e) => void this.onEditCompany(e)}
                    disabled={this.isWaitingForResponse || !this.isValidForm}
                  >
                    {window.gettext("Save changes")}
                  </Button>
                ) : (
                  <Button
                    variant="primary"
                    type="submit"
                    onClick={(e) => void this.onCreateCompany(e)}
                    disabled={this.isWaitingForResponse || !this.isValidForm}
                  >
                    {window.gettext("Create company")}
                  </Button>
                )}
                <Button
                  className="ml-2"
                  variant="outline-danger"
                  onClick={(e) => void this.onClear(e)}
                >
                  {window.gettext("Reset")}
                </Button>
              </Form>
            </Card.Body>
          </Card>
        </Col>
      </Row>
    );
  }
}
