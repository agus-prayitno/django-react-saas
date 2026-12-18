import { Component } from "react";
import { Row, Col, Card, Button, Alert } from "react-bootstrap";
import { observer, inject } from "mobx-react";
import { makeObservable, observable, action, runInAction } from "mobx";
import { ICompanyService } from "_common/services/CompanyService";
import { ROUTES } from "_common/Routes";
import { HttpFormDataService } from "_common/services/HttpService";
import { FormHeaders } from "_common/services/Headers";
import { ITokenService } from "_common/services/TokenService";

import { DatePicker } from "_common/components/DatePicker";

import moment from "moment-timezone";

import download from "downloadjs";

const ACTIVATION_TIME_IMMEDIATELY = "immediately";
const ACTIVATION_TIME_LATER = "later";

/* tslint:disable:jsx-no-lambda */
@inject("service")
@observer
export default class CSVUpload extends Component<any, any> {
  // Error string to display
  @observable error: string = "";

  // Disable multiple clicks
  @observable isWaitingForResponse: boolean = false;

  @observable uploadInput: any;

  @observable userIds: any = [];

  @observable activationTime = ACTIVATION_TIME_IMMEDIATELY;
  @observable activationDay = "";
  @observable activationHour = "";
  @observable activationMinute = "";

  @observable activationDone: boolean = false;

  tokens: ITokenService;

  // Form fields
  companyService: ICompanyService;

  constructor(props: any) {
    super(props);
    makeObservable(this);
    this.companyService = props.service.company;
    this.tokens = props.service.tokens;
  }

  componentDidMount() {
    this.activationDay = moment().format("Y-MM-DD");
    this.activationHour = moment().format("HH");
    this.activationMinute = moment().format("mm");
  }

  getBackUrl = () => {
    return `/home/company/show/${this.props.match.params.uuid}`;
  };

  goBackToCompanyList = () => {
    this.props.history.push(this.getBackUrl());
  };

  onReturnClicked = async (event: unknown) => {
    this.goBackToCompanyList();
  };

  get waitingForResponse(): boolean {
    return this.isWaitingForResponse;
  }

  set waitingForResponse(waiting: boolean) {
    this.isWaitingForResponse = waiting;
  }

  handleUploadImage(ev: React.SyntheticEvent) {
    ev.preventDefault();
  }

  @action
  onSubmit = async (event: React.SyntheticEvent) => {
    await this.tokens.refreshToken();

    runInAction(() => {
      this.error = "";
    });

    const url = ROUTES.CSV_UPLOAD + this.props.match.params.uuid + "/";
    const file = this.uploadInput.files[0];
    const data = new FormData();
    data.append("file", file);

    runInAction(() => {
      this.waitingForResponse = true;
    });

    const http = new HttpFormDataService();
    const headers = new FormHeaders().createHeaders(true, this.tokens.token);

    const response = await http.post(url, data, headers);
    const json = await response.json();

    runInAction(() => {
      this.userIds.replace([]);

      if (json.detail) {
        this.error = json.detail;
      } else if (json.file) {
        this.error = json.file;
      } else {
        this.userIds.replace(json.user_ids);
      }

      this.waitingForResponse = false;
    });
  };

  updateActivationDay = (date: string) => {
    this.activationDay = date;
  };

  updateActivationHour = (hour: string) => {
    this.activationHour = hour;
  };

  updateActivationMinute = (minute: string) => {
    this.activationMinute = minute;
  };

  checkActivationTime = (activationTime: string) => {
    return activationTime === this.activationTime;
  };

  handleActivationTimeClicked = (e: unknown, activationTime: string) => {
    this.activationTime = activationTime;
  };

  @action
  async handleActivation(e: unknown) {
    if (this.userIds.length > 0) {
      const users: any[] = [];
      this.userIds.forEach((uuid: string) => {
        users.push({ uuid });
      });

      try {
        let resp;
        if (this.activationTime === ACTIVATION_TIME_IMMEDIATELY) {
          resp = await this.companyService.bulkActivate(
            this.props.match.params.uuid,
            users,
          );
        } else {
          const tzOffset = moment.tz(moment.tz.guess()).format("Z");
          const activationDate = `${this.activationDay}T${
            this.activationHour
          }:${this.activationMinute}:00${tzOffset}`;

          resp = await this.companyService.bulkActivate(
            this.props.match.params.uuid,
            users,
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
            this.activationDone = true;
            this.userIds.replace([]);
          });
        }
      } catch (e: any) {
        runInAction(() => {
          this.error = window.gettext("Error: you don't have enough licenses.");
        });
      }
    }
    return false;
  }

  getCsvInstructions = () => {
    return {
      __html: window.gettext("CSV_LONG_INSTRUCTIONS"),
    };
  };

  async downloadSampleCsv(e: unknown) {
    await this.tokens.refreshToken();
    const http = new HttpFormDataService();
    const headers = new FormHeaders().createHeaders(true, this.tokens.token);

    const response = await http.get(ROUTES.SAMPLE_CSV, headers);
    const text = await response.blob();
    if (text) {
      download(text, "sample.csv", "text/csv");
    }
  }

  render() {
    const csvLink = (
      <a href="#" onClick={(e) => void this.downloadSampleCsv(e)}>
        {window.gettext("Sample CSV")}
      </a>
    );

    let activationDoneMessage = <span />;
    if (this.activationDone) {
      activationDoneMessage = (
        <div>
          <br />
          {window.gettext("Your users have been uploaded and activated.")}
          <br />
        </div>
      );
    }

    let activationWidget = <span />;
    if (this.userIds.length > 0) {
      activationWidget = (
        <div>
          <br />
          {window.interpolate(
            window.gettext(
              "You have successfully imported the data for %(user_count)s users.",
            ),
            {
              user_count: this.userIds.length,
            },
            true,
          )}
          <br />
          <br />
          {window.gettext(
            "Please select when you would like to send the welcome mail:",
          )}
          <br />
          <input
            type="radio"
            name="activationTime[]"
            value={ACTIVATION_TIME_IMMEDIATELY}
            onChange={(event) =>
              this.handleActivationTimeClicked(event, "immediately")
            }
            checked={this.checkActivationTime("immediately")}
          />{" "}
          {window.gettext("Immediately")}
          <br />
          <br />
          <br />
          <input
            type="radio"
            name="activationTime[]"
            value={ACTIVATION_TIME_LATER}
            onChange={(event) =>
              this.handleActivationTimeClicked(event, "later")
            }
            checked={this.checkActivationTime("later")}
          />{" "}
          {window.gettext("Later (please select a time)")}
          <br />
          {this.checkActivationTime("later") && (
            <DatePicker
              selectedDay={this.activationDay}
              selectedHour={this.activationHour}
              selectedMinute={this.activationMinute}
              updateDay={this.updateActivationDay}
              updateHour={this.updateActivationHour}
              updateMinute={this.updateActivationMinute}
            />
          )}
          <br />
          <Button
            id="submitButton"
            variant="primary"
            disabled={this.waitingForResponse}
            onClick={(e) => void this.handleActivation(e)}
          >
            {window.gettext("Activate")}
          </Button>
        </div>
      );
    }

    return (
      <Row>
        <Col>
          <Card>
            <Card.Body>
              <Card.Title>{window.gettext("CSV Upload")}</Card.Title>
              <p>
                {window.gettext(
                  "From this screen, you can mass upload and mass activate users for your company.  To start with, click the download link below to download a sample CSV file.",
                )}
              </p>

              {csvLink}

              <br />
              <br />

              {/* The markup comes from our own translated strings, not user input. */}
              {/* eslint-disable-next-line @eslint-react/dom-no-dangerously-set-innerhtml */}
              <div dangerouslySetInnerHTML={this.getCsvInstructions()} />

              {this.error && (
                <Alert show variant="danger">
                  {this.error}
                </Alert>
              )}

              <form method="put" encType="multipart/form-data">
                <input
                  name="csv"
                  type="file"
                  ref={(ref) => {
                    this.uploadInput = ref;
                  }}
                />
                <Button
                  id="submitButton"
                  variant="primary"
                  disabled={this.waitingForResponse}
                  onClick={(e) => void this.onSubmit(e)}
                >
                  {window.gettext("Upload")}
                </Button>
              </form>

              {activationWidget}

              {activationDoneMessage}

              <Button
                id="backButton"
                variant="primary"
                className={"float-right"}
                onClick={(e) => void this.onReturnClicked(e)}
              >
                {window.gettext("Go back")}
              </Button>
            </Card.Body>
          </Card>
        </Col>
      </Row>
    );
  }
}
