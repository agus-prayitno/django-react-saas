import { ROUTES } from "../Routes";
import { ISessionService } from "./SessionService";
import { UserProfile } from "./UserService";

export interface ICompanyService {
  /**
   * Create a new company
   * @param company The JSON structure for creating company that will be sent.
   */
  create(company: Company): Promise<any>;

  /**
   * Edit an existing company
   * @param uuid of the company
   * @param company JSON structure for the company's updated data
   */
  edit(uuid: number, company: Company): Promise<any>;

  /**
   * Get an existing company
   * @param uuid of the company
   */
  get(uuid: number | string): Promise<any>;

  /**
   * Get all companies. Updates internal list of of companies. Sets companies to `null`
   * if error response.
   */
  getCompanies(): Promise<any>;

  /**
   * Get all users by a specific company. Updates internal list of of users.
   * Sets users to `null` if error response.
   */
  getUsersByCompany(companyId: number, params?: object): Promise<any>;

  getPaginatedUsersByCompany(
    uuid: number,
    page: number,
    params?: object,
  ): Promise<any>;

  /**
   * Delete a list of existing users of the specified company
   * @param uuid of the company
   * @param userIDs of the users
   */
  bulkDelete(uuid: number, userIDs?: UserProfile[]): Promise<any>;

  /**
   * Activate a list of existing users of the specified company
   * @param uuid of the company
   * @param users of the users
   * @param activationDate of the users
   */
  bulkActivate(
    uuid: number,
    users?: UserProfile[],
    activationDate?: string,
  ): Promise<any>;

  /**
   * Deactivate a list of existing users of the specified company
   * @param uuid of the company
   * @param userIDs of the users
   */
  bulkDeactivate(uuid: number, userIDs?: UserProfile[]): Promise<any>;

  /**
   * Deactivate a list of existing users of the specified company
   * @param userIDs of the users
   */

  bulkReactivate(userIDs?: UserProfile[]): Promise<any>;

  /**
   * Delete companies by user ids
   * @param companyIDs of the users
   */
  bulkDeleteCompany(companyIDs?: Company[]): Promise<any>;

  /**
   * Get the volume records for a specific company
   * @param companyId of the users
   */

  getCompanyHistory(companyId: number): Promise<any>;
}

export default class CompanyService implements ICompanyService {
  constructor(private session: ISessionService) {}

  async create(company: Company) {
    const response = await this.session.post(ROUTES.COMPANY(), company);

    if (response.status !== 200 && response.status !== 201) {
      throw Error(window.gettext("Could not create company"));
    }

    return response.json();
  }

  async edit(uuid: number, company: Company) {
    const response = await this.session.patch(
      `${ROUTES.COMPANY(uuid)}`,
      company,
    );

    if (response.status !== 200 && response.status !== 201) {
      throw Error(window.gettext("Could not edit company"));
    }

    return response.json();
  }

  async get(uuid: number | string) {
    const response = await this.session.get(`${ROUTES.COMPANY(uuid)}`);

    if (response.status !== 200) {
      throw Error(window.gettext("Could not retrieve company"));
    }

    return response.json();
  }

  async getCompanies() {
    const response = await this.session.get(ROUTES.COMPANY());

    if (response.status !== 200) {
      throw Error(window.gettext("Could not get companies"));
    }

    return response.json();
  }

  async getCompanyHistory(uuid: number) {
    const response = await this.session.get(ROUTES.COMPANY_HISTORY(uuid));

    if (response.status !== 200) {
      throw Error(window.gettext("Could not get company history"));
    }

    return response.json();
  }

  async bulkReactivate(users?: UserProfile[]) {
    let userIDs = "";
    let separator = "";
    const activatedUsers: any[] = [];

    if (users) {
      userIDs = "?uuid=";
      users.forEach((usersparam) => {
        userIDs += separator + usersparam.uuid;
        separator = ",";
        activatedUsers.push({ uuid: usersparam.uuid, is_activated: "active" });
      });
    }
    const response = await this.session.get(ROUTES.REACTIVATE_USERS + userIDs);

    if (response.status !== 200 && response.status !== 204) {
      throw Error(window.gettext("Could not retrieve user"));
    }
  }

  async getUsersByCompany(uuid: number, params?: object) {
    const response = await this.session.get(
      ROUTES.COMPANY_USERS(uuid),
      true,
      params,
    );

    if (response.status !== 200) {
      throw Error(window.gettext("Could not get users"));
    }
    const json = await response.json();

    return response.status !== 200 ? null : json;
  }

  async getPaginatedUsersByCompany(
    uuid: number,
    page: number,
    params?: object,
  ) {
    const pageSize = 100;
    const response = await this.session.get(ROUTES.COMPANY_USERS(uuid), true, {
      ...params,
      page_number: page,
      results_per_page: pageSize,
    });

    if (response.status !== 200) {
      throw Error(window.gettext("Could not get users"));
    }
    const json = await response.json();
    json.pageCount = Math.ceil(json.count / pageSize);

    return json;
  }

  async bulkDeleteCompany(companies?: Company[]) {
    let companiesIDs = "";
    let separator = "";
    if (companies) {
      companiesIDs = "?uuid=";
      companies.forEach((companiesparam) => {
        companiesIDs += separator + companiesparam.uuid;
        separator = ",";
      });
    }
    const response = await this.session.delete(
      ROUTES.COMPANY_DELETE + companiesIDs,
    );

    if (response.status !== 200 && response.status !== 204) {
      throw Error(window.gettext("Could not retrieve user"));
    }
  }

  async bulkDelete(uuid: number, users?: UserProfile[]) {
    let userIDs = "";
    let separator = "";
    if (users) {
      userIDs = "?uuid=";
      users.forEach((user) => {
        userIDs += separator + user.uuid;
        separator = ",";
      });
    }
    const response = await this.session.delete(
      ROUTES.COMPANY_USERS(uuid) + userIDs,
    );

    if (response.status !== 200 && response.status !== 204) {
      const messageFromServer = await response.json();
      return messageFromServer;
    }
  }

  async bulkActivate(
    uuid: number,
    users?: UserProfile[],
    activationDate?: string,
  ) {
    const activatedUsers: any[] = [];
    if (users) {
      users.forEach((user) => {
        activatedUsers.push({ uuid: user.uuid, is_activated: "active" });
      });
    }

    const data: any = {
      users: activatedUsers,
    };

    if (activationDate) {
      data.activation_date = activationDate;
    }

    const response = await this.session.patch(ROUTES.ACTIVATE_USERS, data);

    if (
      response.status !== 200 &&
      response.status !== 204 &&
      response.status !== 400
    ) {
      throw Error(window.gettext("Could not retrieve user"));
    }

    return response;
  }

  async bulkDeactivate(uuid: number, users?: UserProfile[]) {
    const deactivatedUsers: any[] = [];
    if (users) {
      users.forEach((user) => {
        deactivatedUsers.push({ uuid: user.uuid, is_activated: "deactivated" });
      });
    }

    const response = await this.session.patch(ROUTES.ACTIVATE_USERS, {
      users: deactivatedUsers,
    });

    if (response.status !== 200 && response.status !== 204) {
      const messageFromServer = await response.json();
      return messageFromServer;
    }
  }
}

export type Company = {
  uuid?: number;
  from_date: string;
  name: string;
  volume: number;
  to_date: string | null;
  order_id?: string;
  used_licenses?: string;
  skip_update_mail: boolean;
};

export type CompanyHistory = {
  history_id: number;
  order_id: number;
  from_date: string;
  to_date: string;
  volume: number;
  history_date: string;
  name: string;
  updated_by: string;
};
