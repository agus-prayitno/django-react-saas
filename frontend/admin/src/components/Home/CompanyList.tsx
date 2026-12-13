import { Component } from "react";
import { Button, Col, Row, Card } from "react-bootstrap";
import FontAwesomeIcon from "_common/components/FontAwesomeIcon";
import { ICompanyService, Company } from "_common/services/CompanyService";
import { inject, observer } from "mobx-react";
import { makeObservable, observable, action, runInAction } from "mobx";
import { Link } from "react-router-dom";
/* tslint:disable:jsx-no-lambda */
@inject("service")
@observer
export default class CompanyList extends Component<any, any> {
  companyService: ICompanyService;
  @observable companies: Company[] = [];
  @observable selectedCompanies: Company[] = [];
  @observable deletedCompanies: Company[] = [];
  @observable showDeleteDialog = false;
  @observable error: string = "";

  constructor(props) {
    super(props);
    makeObservable(this);
    this.companyService = props.service.company;
  }

  onCreateCompany = () => {
    this.props.history.push("/home/company/create");
  };

  @action
  async componentDidMount() {
    const companies = await this.companyService.getCompanies();
    runInAction(() => {
      this.companies = companies;
    });
  }

  render() {
    return (
      <Row>
        <Col>
          <Card>
            <Card.Body>
              <Card.Title>{window.gettext("Companies")}</Card.Title>
              <div className="table-responsive">
                <Button onClick={this.onCreateCompany}>
                  {window.gettext("Create company")}
                </Button>

                <br />
                <br />
                <table className="table table-striped table-sm">
                  <thead>
                    <tr>
                      <th>{window.gettext("Company name")}</th>
                      <th>{window.gettext("Number of licenses")}</th>
                      <th>{window.gettext("Period of use")}</th>
                      <th>{window.gettext("Actions")}</th>
                    </tr>
                  </thead>

                  <tbody>
                    {(this.companies as Company[]).map((company, index) => (
                      <tr key={index}>
                        <td>{company.name}</td>
                        <td>{company.volume}</td>
                        <td>
                          {company.from_date} - {company.to_date}
                        </td>
                        <td>
                          <Link to={`/home/company/show/${company.uuid}`}>
                            <FontAwesomeIcon icon={"fa-edit"} />
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card.Body>
          </Card>
        </Col>
      </Row>
    );
  }
}
