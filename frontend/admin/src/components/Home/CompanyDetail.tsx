import Services from "_common/services/Services";
import { Component } from "react";
import {
  Form,
  FormControl,
  InputGroup,
  Button,
  Alert,
  Table,
  Card,
  Row,
  Dropdown,
  Col,
  DropdownButton,
} from "react-bootstrap";
import SafeAnchor from "react-bootstrap/SafeAnchor";
import { Link } from "react-router-dom";
import FontAwesomeIcon from "_common/components/FontAwesomeIcon";
import {
  ICompanyService,
  Company,
  CompanyHistory,
} from "_common/services/CompanyService";
import {
  IUserService,
  UserProfile,
  genderTranslated,
} from "_common/services/UserService";
import { observer, inject } from "mobx-react";
import {
  makeObservable,
  observable,
  action,
  reaction,
  runInAction,
  IReactionDisposer,
} from "mobx";

import companyDetailStyle from "./CompanyDetail.module.scss";

import { ROUTES } from "_common/Routes";
import { ITokenService } from "_common/services/TokenService";
import { HttpFormDataService } from "_common/services/HttpService";
import { FormHeaders } from "_common/services/Headers";
import download from "downloadjs";

import moment from "moment-timezone";
import {
  ActivationDialog,
  Activation,
  ActivateData,
} from "./Dialogs/ActivationDialog";
import { ReactivationDialog } from "./Dialogs/ReactivationDialog";
import { DeleteDialog } from "./Dialogs/DeleteDialog";
import { DeactivateDialog } from "./Dialogs/DeactivateDialog";
import { PaginationView } from "./Pagination/PaginationView";
import { SelectAllCheckbox } from "./SelectAllCheckbox";
import { PageJumpDialog } from "./Dialogs/PageJumpDialog";
import { HistoryDialog } from "./Dialogs/HistoryDialog";

export interface ICompanyDetailProperties {
  user: IUserService;
  company: ICompanyService;
  service: Services;
  match: any;
  history: any;
}

interface IPaginatedUserProfileList {
  next: string | null;
  previous: string | null;
  results: UserProfile[];
  count: number;
  pageCount: number;
}

const INITIAL_PROFILE_LIST: IPaginatedUserProfileList = {
  count: 0,
  next: null,
  pageCount: 0,
  previous: null,
  results: [],
};

enum STATUSES {
  all = "",
  active = "active",
  deactivated = "deactivated",
  not_yet_active = "not_yet_active",
}

enum ACCOUNT_LOCK_STATUSES {
  locked = "LOCKED",
  unlocked = "UNLOCKED",
}

/* tslint:disable:jsx-no-lambda */
@inject("user", "company", "service")
@observer
export default class CompanyDetail extends Component<
  ICompanyDetailProperties,
  any
> {
  @observable showDeleteDialog = false;
  @observable showHistoryDialog = false;
  @observable showActivateDialog = false;
  @observable showDeactivateDialog = false;
  @observable showReactivationDialog = false;
  @observable showPageJumpDialog = false;
  @observable searchText = "";
  @observable filterStatus = "";
  @observable sortColumn = "";
  @observable sortColumnOrder = "";
  @observable users: IPaginatedUserProfileList = INITIAL_PROFILE_LIST;
  @observable companyHistory: CompanyHistory[] = [];

  @observable selectedUsers: UserProfile[] = [];
  @observable deletedUsers: UserProfile[] = [];
  @observable activatedUsers: UserProfile[] = [];
  @observable deactivatedUsers: UserProfile[] = [];
  @observable reactivatedUsers: UserProfile[] = [];

  @observable currentPage: number = 1;

  @observable isHRUser = true;

  @observable licenceClass = "";

  searchReaction?: IReactionDisposer;

  // Error string to display
  @observable error: string = "";

  // Form fields
  companyName = observable.box<string>("");
  userNumber = observable.box<string>("1");
  usedLicences = observable.box<string>("1");
  fromDate = observable.box<string>("");
  orderId = observable.box<string>("");
  toDate = observable.box<string>("");

  tokens: ITokenService;

  constructor(props: ICompanyDetailProperties) {
    super(props);
    makeObservable(this);
    this.tokens = props.service.tokens;
  }

  componentDidMount() {
    this.searchReaction = reaction(
      () => this.searchText,
      () => void this.search(),
      { delay: 500 },
    );
    void this.getCompany(this.props.match.params.uuid);
    void this.loadHistoryAndUsers();
  }

  componentWillUnmount() {
    this.searchReaction?.();
  }

  async loadHistoryAndUsers() {
    const companyHistory = await this.props.company.getCompanyHistory(
      this.props.match.params.uuid,
    );
    runInAction(() => {
      this.companyHistory = companyHistory;
    });

    const users = await this.props.company.getPaginatedUsersByCompany(
      this.props.match.params.uuid,
      this.currentPage,
      {
        is_activated: "",
        ordering: "email",
      },
    );
    runInAction(() => {
      this.users = users;
    });
    const isHRUser = await this.props.user.isHRUser();
    runInAction(() => {
      this.isHRUser = isHRUser;
    });
  }

  /**
   * Execute the search and update results
   */
  @action
  async search() {
    const users = await this.props.company.getPaginatedUsersByCompany(
      this.props.match.params.uuid,
      this.currentPage,
      {
        is_activated: this.filterStatus,
        ordering: this.getOrdering(),
        search: this.searchText,
      },
    );
    runInAction(() => {
      this.users = users;
    });
  }

  getOrdering = () => {
    if (this.sortColumn) {
      let sortColumn = this.sortColumn;
      if (this.sortColumnOrder === "desc") {
        sortColumn = "-" + sortColumn;
      }
      return sortColumn;
    } else {
      return "";
    }
  };

  getStatus = (status: string | undefined) => {
    switch (status) {
      case STATUSES.active:
        return window.gettext("STATUSES.ACTIVE");
      case STATUSES.deactivated:
        return window.gettext("STATUSES.DEACTIVATED");
      case STATUSES.not_yet_active:
        return window.gettext("STATUSES.NOT_YET_ACTIVE");
      default:
        return window.gettext("STATUSES.ALL");
    }
  };

  getAccountLockStatus = (lockStatus: string | undefined) => {
    switch (lockStatus) {
      case ACCOUNT_LOCK_STATUSES.locked:
        return window.gettext("LOCK_STATUS.LOCKED");
      case ACCOUNT_LOCK_STATUSES.unlocked:
        return window.gettext("LOCK_STATUS.UNLOCKED");
    }
  };

  @action
  onSelectUser = (
    event: React.ChangeEvent<HTMLInputElement>,
    selectedUser: UserProfile,
  ) => {
    if (event.target.checked) {
      this.selectedUsers.push(selectedUser);
    } else {
      this.selectedUsers = this.selectedUsers.filter(
        (user) => user.uuid !== selectedUser.uuid,
      );
    }
  };

  userIsSelected = (selectedUser: UserProfile) => {
    if (
      this.selectedUsers.filter((user) => user.uuid === selectedUser.uuid)
        .length > 0
    ) {
      return true;
    } else {
      return false;
    }
  };

  /**
   * Event handler to show confirmation dialog before deleting
   */
  @action
  onDeleteUser = () => {
    this.showDeleteDialog = true;
  };

  @action
  onActivateUser = () => {
    this.showActivateDialog = true;
  };

  @action
  onDeactivateUser = () => {
    this.showDeactivateDialog = true;
  };

  @action
  onResendEmail = () => {
    this.showReactivationDialog = true;
  };

  /**
   * Event handler to delete the selected user
   */
  @action
  handleDeleteClose = async () => {
    if (this.selectedUsers.length > 0) {
      try {
        this.error = "";
        const data = await this.props.company.bulkDelete(
          this.props.match.params.uuid,
          this.selectedUsers,
        );
        runInAction(() => {
          if (data) {
            this.selectedUsers = this.selectedUsers.filter(
              (v) => v.uuid !== data.uuid,
            );
            this.error = window.interpolate(
              window.gettext(
                "User %(first_name)s %(last_name)s could not be deleted",
              ),
              {
                first_name: data.first_name,
                last_name: data.last_name,
              },
              true,
            );
          }

          this.users.results = this.users.results.filter(
            (v) => !this.selectedUsers.includes(v),
          );
          this.deletedUsers = this.selectedUsers;
          this.selectedUsers = [];
          this.showDeleteDialog = false;
        });
        window.scrollTo(0, 0);
      } catch (e: any) {
        runInAction(() => {
          this.error = e.message;
          this.showDeleteDialog = false;
        });
      }
    }
  };

  handleActivateClose = async ({
    activationTime,
    activationDay,
    activationHour,
    activationMinute,
  }: ActivateData) => {
    if (this.selectedUsers.length > 0) {
      try {
        let resp;
        if (activationTime === Activation.IMMEDIATELY) {
          resp = await this.props.company.bulkActivate(
            this.props.match.params.uuid,
            this.selectedUsers,
          );
        } else {
          const tzOffset = moment.tz(moment.tz.guess()).format("Z");
          const activationDate = `${activationDay}T${activationHour}:${activationMinute}:00${tzOffset}`;

          resp = await this.props.company.bulkActivate(
            this.props.match.params.uuid,
            this.selectedUsers,
            activationDate,
          );
        }

        const json = await resp.json();

        if (resp.status === 400) {
          runInAction(() => {
            this.error = json.details;
          });
        } else {
          runInAction(() => {
            this.selectedUsers.forEach((user) => {
              user.is_activated = "active";
            });
            this.activatedUsers = this.selectedUsers;
            this.selectedUsers = [];
          });
          void this.getCompany(this.props.match.params.uuid);
        }

        window.scrollTo(0, 0);
        runInAction(() => {
          this.showActivateDialog = false;
        });
      } catch (e: any) {
        runInAction(() => {
          this.error = e.message;
        });
      }
    }
    return false;
  };

  @action
  handleReactivationClose = async () => {
    if (this.selectedUsers.length > 0) {
      try {
        await this.props.company.bulkReactivate(this.selectedUsers);
        runInAction(() => {
          this.showReactivationDialog = false;
          this.reactivatedUsers = this.selectedUsers;
          this.selectedUsers = [];
        });
        window.scrollTo(0, 0);
      } catch (e: any) {
        runInAction(() => {
          this.error = e.message;
        });
      }
    } else {
      this.showReactivationDialog = false;
    }
  };

  @action
  handleDeactivateClose = async () => {
    if (this.selectedUsers.length > 0) {
      try {
        this.error = "";
        const data = await this.props.company.bulkDeactivate(
          this.props.match.params.uuid,
          this.selectedUsers,
        );
        runInAction(() => {
          if (data) {
            this.selectedUsers = this.selectedUsers.filter(
              (v) => v.uuid !== data.uuid,
            );
            this.error = window.interpolate(
              window.gettext(
                "User %(first_name)s %(last_name)s could not be deactivated",
              ),
              {
                first_name: data.first_name,
                last_name: data.last_name,
              },
              true,
            );
          }
          this.selectedUsers.forEach((user) => {
            user.is_activated = "deactivated";
          });
          this.deactivatedUsers = this.selectedUsers;
          this.selectedUsers = [];
          this.showDeactivateDialog = false;
        });
        void this.getCompany(this.props.match.params.uuid);
        window.scrollTo(0, 0);
      } catch (e: any) {
        runInAction(() => {
          this.error = e.message;
          this.showDeactivateDialog = false;
        });
      }
    }
  };

  /**
   * Event handler to navigate to the user create page
   */
  onCreateUser = () => {
    this.props.history.push(
      `/home/company/${this.props.match.params.uuid}/user/create`,
    );
  };

  /**
   * Event handler to navigate to the company edit page
   */
  onEditCompany = () => {
    this.props.history.push(
      `/home/company/${this.props.match.params.uuid}/edit`,
    );
  };

  @action
  onLicenceHistory = () => {
    this.showHistoryDialog = true;
  };

  /**
   * Retrieve a company
   */
  @action
  async getCompany(uuid: string) {
    try {
      const company: Company = await this.props.company.get(uuid);

      runInAction(() => {
        this.companyName.set(company.name);
        this.userNumber.set(company.volume.toString());
        this.usedLicences.set(
          company.used_licenses ? company.used_licenses : "",
        );
        this.fromDate.set(company.from_date);
        this.toDate.set(company.to_date === null ? "" : company.to_date);
        this.orderId.set(company.order_id ? company.order_id : "");
      });

      runInAction(() => {
        this.licenceClass =
          this.usedLicences.get() > this.userNumber.get()
            ? companyDetailStyle.warning
            : "";
      });
    } catch (e: any) {
      runInAction(() => {
        this.error = e.message;
      });
    }
  }

  /**
   * Event handler for when text in the serach bar is updated
   */
  @action
  onChangeText = (e: React.ChangeEvent<HTMLInputElement>) => {
    this.searchText = e.target.value;
    this.currentPage = 1;
  };

  /**
   * Resets the search and search results
   */
  @action
  onClearSearch = () => {
    this.searchText = "";
    this.currentPage = 1;
  };

  showOrderIndicator = (column: string) => {
    return column === this.sortColumn ? (
      this.sortColumnOrder === "desc" ? (
        <FontAwesomeIcon icon="fa-angle-down" />
      ) : (
        <FontAwesomeIcon icon="fa-angle-up" />
      )
    ) : (
      ""
    );
  };

  @action
  onSelectStatusFilter = (filterStatus: string | null) => {
    this.filterStatus = filterStatus ?? "";
    void this.search();
  };

  @action
  onSortColumnClick = (e: unknown, column: string) => {
    if (column !== this.sortColumn) {
      this.sortColumn = column;
      this.sortColumnOrder = "asc";
    } else if (this.sortColumnOrder === "asc") {
      this.sortColumnOrder = "desc";
    } else {
      this.sortColumn = "";
      this.sortColumnOrder = "";
    }

    void this.search();
  };

  onCsvUploadClicked = (e: unknown) => {
    this.props.history.push(
      `/home/company/csvUpload/${this.props.match.params.uuid}`,
    );
  };

  @action
  onCsvDownloadClicked = async (e: unknown) => {
    await this.tokens.refreshToken();
    const http = new HttpFormDataService();
    const headers = new FormHeaders().createHeaders(true, this.tokens.token);

    const response = await http.get(
      `${ROUTES.DOWNLOAD_CSV(
        this.props.match.params.uuid,
      )}?search=${encodeURIComponent(
        this.searchText,
      )}&ordering=${this.getOrdering()}`,
      headers,
    );
    const text = await response.blob();

    if (text && response.status === 200) {
      download(text, "data.csv", "text/csv");
    } else {
      runInAction(() => {
        this.error = response.statusText;
      });
    }
  };

  @action
  changePage = (page: number): void => {
    this.currentPage = page;
    void this.search();
  };

  hasSelectedUsers(): boolean {
    return this.selectedUsers.length > 0;
  }

  canSendActivationMailToUsers(): boolean {
    return (
      this.selectedUsers.length > 0 &&
      this.selectedUsers.every((user) => user.is_activated === "active")
    );
  }

  selectedAllUsers(): boolean {
    if (this.users.results.length <= 0) {
      return false;
    }
    return this.selectedUsers.length === this.users.results.length;
  }

  @action
  selectAllUsers = (): void => {
    this.selectedUsers = [...this.users.results];
  };

  @action
  clearSelectedUsers = (): void => {
    this.selectedUsers = [];
  };

  @action
  onPageJump = (page: number) => {
    // Stay inside the pages that exist; anything that is not a number goes to page 1
    const lastPage = Math.max(this.users.pageCount, 1);
    if (Number.isNaN(page) || page < 1) {
      page = 1;
    } else if (page > lastPage) {
      page = lastPage;
    }
    this.showPageJumpDialog = false;
    this.changePage(page);
  };

  render() {
    const showClearTextButton = this.searchText !== "";

    return (
      <Card>
        <Card.Body>
          <Card.Title>
            {window.gettext("Company registration")}

            <div className={companyDetailStyle.buttonDiv}>
              {!this.isHRUser && (
                <Button onClick={this.onLicenceHistory} className="float-right">
                  {window.gettext("License history")}
                </Button>
              )}
              {!this.isHRUser && (
                <Button onClick={this.onEditCompany} className="float-right">
                  {window.gettext("Edit company")}
                </Button>
              )}
            </div>
          </Card.Title>

          {this.error && (
            <Alert show variant="danger" dismissible={true}>
              {this.error}
            </Alert>
          )}
          {this.deletedUsers.length > 0 &&
            this.deletedUsers.map((user, index) => (
              <Alert show key={user.uuid} variant="success" dismissible={true}>
                {window.interpolate(
                  window.gettext(
                    "User %(first_name)s %(last_name)s was deleted",
                  ),
                  {
                    first_name: user.first_name,
                    last_name: user.last_name,
                  },
                  true,
                )}
              </Alert>
            ))}

          {this.deactivatedUsers.length > 0 &&
            this.deactivatedUsers.map((user, index) => (
              <Alert show key={user.uuid} variant="success" dismissible={true}>
                {window.interpolate(
                  window.gettext(
                    "User %(first_name)s %(last_name)s was deactivated",
                  ),
                  {
                    first_name: user.first_name,
                    last_name: user.last_name,
                  },
                  true,
                )}
              </Alert>
            ))}

          {this.reactivatedUsers.length > 0 &&
            this.reactivatedUsers.map((user, index) => (
              <Alert show key={user.uuid} variant="success" dismissible={true}>
                {window.interpolate(
                  window.gettext(
                    "Mail was resent to %(first_name)s %(last_name)s",
                  ),
                  {
                    first_name: user.first_name,
                    last_name: user.last_name,
                  },
                  true,
                )}
              </Alert>
            ))}

          {this.activatedUsers.length > 0 &&
            this.activatedUsers.map((user, index) => (
              <Alert show key={user.uuid} variant="success" dismissible={true}>
                {window.interpolate(
                  window.gettext(
                    "User %(first_name)s %(last_name)s was activated",
                  ),
                  {
                    first_name: user.first_name,
                    last_name: user.last_name,
                  },
                  true,
                )}
              </Alert>
            ))}

          <Table className={companyDetailStyle.companyDetailsTable}>
            <tbody>
              <tr>
                <th>{window.gettext("Company name")}</th>
                <td>{this.companyName.get()}</td>
              </tr>
              <tr>
                <th className={this.licenceClass}>
                  {window.gettext("Activated Licenses")}
                </th>
                <td className={this.licenceClass}>
                  {this.usedLicences.get()} / {this.userNumber.get()}
                  {this.licenceClass !== "" && (
                    <div>
                      <span>{window.gettext("OVER_LICENSE_AMOUNT")}</span>
                    </div>
                  )}
                </td>
              </tr>
              <tr>
                <th>{window.gettext("Period start")}</th>
                <td>{this.fromDate.get()}</td>
              </tr>
              <tr>
                <th>{window.gettext("Period end")}</th>
                <td>{this.toDate.get()}</td>
              </tr>
              <tr>
                <th>{window.gettext("Order ID")}</th>
                <td>{this.orderId.get()}</td>
              </tr>
            </tbody>
          </Table>

          <Row className="py-1">
            <Col>
              <Button onClick={this.onCreateUser}>
                {window.gettext("Create user")}
              </Button>
              &nbsp;
              <Button
                disabled={!this.hasSelectedUsers()}
                title={
                  this.hasSelectedUsers()
                    ? undefined
                    : window.gettext("Please select at least one user")
                }
                onClick={this.onActivateUser}
              >
                {window.gettext("Activate Users")}
              </Button>
              &nbsp;
              <Button
                disabled={!this.hasSelectedUsers()}
                title={
                  this.hasSelectedUsers()
                    ? undefined
                    : window.gettext("Please select at least one user")
                }
                onClick={this.onDeactivateUser}
              >
                {window.gettext("Deactivate Users")}
              </Button>
              &nbsp;
              <Button
                disabled={!this.canSendActivationMailToUsers()}
                title={
                  this.hasSelectedUsers()
                    ? undefined
                    : window.gettext("Please select at least one user")
                }
                onClick={this.onResendEmail}
              >
                {window.gettext("Resend activation mail")}
              </Button>
              &nbsp;
              <Button onClick={this.onCsvUploadClicked}>
                {window.gettext("CSV Upload")}
              </Button>
              &nbsp;
              <Button onClick={(e) => void this.onCsvDownloadClicked(e)}>
                {window.gettext("CSV Download")}
              </Button>
              <Button
                disabled={!this.hasSelectedUsers()}
                title={
                  this.hasSelectedUsers()
                    ? undefined
                    : window.gettext("Please select at least one user")
                }
                onClick={this.onDeleteUser}
                className="float-right"
                variant="danger"
              >
                {window.gettext("Delete user")}
              </Button>
            </Col>
          </Row>

          <Row className="py-1">
            <Col>
              <InputGroup>
                <FormControl
                  placeholder={window.gettext(
                    "Type a name, email or department",
                  )}
                  aria-label="Search"
                  aria-describedby="basic-addon2"
                  onChange={this.onChangeText}
                  value={this.searchText}
                />
                <InputGroup.Append>
                  {/* Display X button only if there is some search text */}
                  {showClearTextButton && (
                    <Button
                      variant="outline-secondary"
                      onClick={this.onClearSearch}
                      disabled={!showClearTextButton}
                    >
                      <FontAwesomeIcon icon={"fa-times"} />
                    </Button>
                  )}
                </InputGroup.Append>
              </InputGroup>
            </Col>
            <Col>
              {window.gettext("Status:")}
              <Form.Group
                as={Col}
                sm={8}
                controlId="formGridStatusFilter"
                className={companyDetailStyle.formGridStatusFilter}
              >
                <DropdownButton
                  id="dropdown-basic"
                  variant="outline-primary"
                  title={this.getStatus(this.filterStatus)}
                >
                  <Dropdown.Item
                    as={SafeAnchor}
                    eventKey={STATUSES.all}
                    onSelect={this.onSelectStatusFilter}
                  >
                    {this.getStatus(STATUSES.all)}
                  </Dropdown.Item>
                  <Dropdown.Item
                    as={SafeAnchor}
                    eventKey={STATUSES.not_yet_active}
                    onSelect={this.onSelectStatusFilter}
                  >
                    {this.getStatus(STATUSES.not_yet_active)}
                  </Dropdown.Item>
                  <Dropdown.Item
                    as={SafeAnchor}
                    eventKey={STATUSES.active}
                    onSelect={this.onSelectStatusFilter}
                  >
                    {this.getStatus(STATUSES.active)}
                  </Dropdown.Item>
                  <Dropdown.Item
                    as={SafeAnchor}
                    eventKey={STATUSES.deactivated}
                    onSelect={this.onSelectStatusFilter}
                  >
                    {this.getStatus(STATUSES.deactivated)}
                  </Dropdown.Item>
                </DropdownButton>
              </Form.Group>
            </Col>
          </Row>

          <PaginationView
            count={this.users.pageCount}
            current={this.currentPage}
            onGotoPage={this.changePage}
            showGotoPage={() =>
              runInAction(() => (this.showPageJumpDialog = true))
            }
          />

          <Table className={companyDetailStyle.userEditTable}>
            <thead>
              <tr>
                <th>
                  <SelectAllCheckbox
                    full={this.selectedAllUsers()}
                    empty={!this.hasSelectedUsers()}
                    selectAll={this.selectAllUsers}
                    deselectAll={this.clearSelectedUsers}
                  />
                </th>
                <th onClick={(e) => this.onSortColumnClick(e, "employee_id")}>
                  {window.gettext("Employee ID")}{" "}
                  <span>{this.showOrderIndicator("employee_id")}</span>
                </th>
                <th onClick={(e) => this.onSortColumnClick(e, "last_name")}>
                  {window.gettext("Name")}{" "}
                  <span>{this.showOrderIndicator("last_name")}</span>
                </th>
                <th onClick={(e) => this.onSortColumnClick(e, "email")}>
                  {window.gettext("Email")}{" "}
                  <span>{this.showOrderIndicator("email")}</span>
                </th>
                <th onClick={(e) => this.onSortColumnClick(e, "gender")}>
                  {window.gettext("Gender")}{" "}
                  <span>{this.showOrderIndicator("gender")}</span>
                </th>
                <th onClick={(e) => this.onSortColumnClick(e, "birth_date")}>
                  {window.gettext("Birthday")}{" "}
                  <span>{this.showOrderIndicator("birth_date")}</span>
                </th>
                <th onClick={(e) => this.onSortColumnClick(e, "job_title")}>
                  {window.gettext("Position")}{" "}
                  <span>{this.showOrderIndicator("job_title")}</span>
                </th>
                <th onClick={(e) => this.onSortColumnClick(e, "department")}>
                  {window.gettext("Department")}{" "}
                  <span>{this.showOrderIndicator("department")}</span>
                </th>
                <th className={companyDetailStyle.noHover}>
                  {window.gettext("Hr User")}{" "}
                  <span>{this.showOrderIndicator("hr_user")}</span>
                </th>
                <th className={companyDetailStyle.noHover}>
                  {window.gettext("Dashboard User")}{" "}
                  <span>{this.showOrderIndicator("dashboard_user")}</span>
                </th>

                <th onClick={(e) => this.onSortColumnClick(e, "is_activated")}>
                  {window.gettext("Status")}{" "}
                  <span>{this.showOrderIndicator("is_activated")}</span>
                </th>
                <th onClick={(e) => this.onSortColumnClick(e, "is_activated")}>
                  {window.gettext("Account Lock Status")}{" "}
                  <span>{this.showOrderIndicator("lock_status")}</span>
                </th>
                <th className={companyDetailStyle.noHover}>
                  {window.gettext("Edit")}
                </th>
              </tr>
            </thead>
            <tbody>
              {this.users.results.map((user) => (
                <tr key={user.uuid}>
                  <td>
                    <Form.Check
                      type="checkbox"
                      onChange={(event) => this.onSelectUser(event, user)}
                      checked={this.userIsSelected(user)}
                    />
                  </td>
                  <td>{user.employee_id}</td>
                  <td>
                    {user.last_name} {user.first_name}
                  </td>
                  <td>{user.email}</td>
                  <td>{genderTranslated(user.gender)}</td>
                  <td>{user.birth_date}</td>
                  <td>{user.job_title}</td>
                  <td>{user.department}</td>
                  <td>
                    {user.hr_user ? (
                      <FontAwesomeIcon icon={"fal fa-check-square"} />
                    ) : (
                      <FontAwesomeIcon icon={"fal fa-square"} />
                    )}
                  </td>
                  <td>
                    {user.dashboard_user ? (
                      <FontAwesomeIcon icon={"fal fa-check-square"} />
                    ) : (
                      <FontAwesomeIcon icon={"fal fa-square"} />
                    )}
                  </td>

                  <td>{this.getStatus(user.is_activated)}</td>
                  <td>{this.getAccountLockStatus(user.lock_status)}</td>
                  <td>
                    <Link
                      to={`/home/company/${this.props.match.params.uuid}/user/${
                        user.uuid
                      }/edit`}
                    >
                      <FontAwesomeIcon icon={"fa-edit"} />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>

          <PaginationView
            count={this.users.pageCount}
            current={this.currentPage}
            onGotoPage={this.changePage}
            showGotoPage={() =>
              runInAction(() => (this.showPageJumpDialog = true))
            }
          />
          <HistoryDialog
            show={this.showHistoryDialog}
            companyHistory={this.companyHistory}
            onHide={() => runInAction(() => (this.showHistoryDialog = false))}
          />

          <DeleteDialog
            show={this.showDeleteDialog}
            selectedUsers={this.selectedUsers}
            onHide={() => runInAction(() => (this.showDeleteDialog = false))}
            onDelete={() => void this.handleDeleteClose()}
          />

          <ActivationDialog
            show={this.showActivateDialog}
            selectedUsers={this.selectedUsers}
            onHide={() => runInAction(() => (this.showActivateDialog = false))}
            onActivate={(data) => void this.handleActivateClose(data)}
          />

          <ReactivationDialog
            show={this.showReactivationDialog}
            selectedUsers={this.selectedUsers}
            onHide={() =>
              runInAction(() => (this.showReactivationDialog = false))
            }
            onReactivate={() => void this.handleReactivationClose()}
          />

          <DeactivateDialog
            show={this.showDeactivateDialog}
            selectedUsers={this.selectedUsers}
            onHide={() =>
              runInAction(() => (this.showDeactivateDialog = false))
            }
            onDeactivate={() => void this.handleDeactivateClose()}
          />

          <PageJumpDialog
            show={this.showPageJumpDialog}
            onHide={() => runInAction(() => (this.showPageJumpDialog = false))}
            onJump={this.onPageJump}
          />
        </Card.Body>
      </Card>
    );
  }
}
