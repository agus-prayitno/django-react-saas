import { makeObservable, observable, computed } from "mobx";
import { defaultExtraHeaders, IHeaders } from "./Headers";
import { IHttpService } from "./HttpService";
import { ROUTES } from "../Routes";
import {
  autoStore,
  loadLocalStorage as load,
  saveLocalStorage as save,
} from "_common/stores/autoStore";

export type JWTToken = { access: string; refresh: string } | null;

export interface ITokenService {
  isLoggedIn: boolean;

  /**
   * Get the token
   */
  token: JWTToken;

  /**
   * Logs the user in and stores token
   * @param email User email address
   * @param password User password
   */
  login(email: string, password: string, isAdmin: boolean): Promise<JWTToken>;

  /**
   * Logs the user in and stores token
   * @param companyId User company id
   * @param employeeId User employee id
   * @param password User password
   */
  loginWithCompanyId(
    companyId: string,
    employeeId: string,
    password: string,
    isAdmin: boolean,
  ): Promise<JWTToken>;

  /**
   * Reset the token
   */
  logout(): void;

  /**
   * Tries to refresh the token if there is any in the storage, otherwise
   * logs the user out.
   */
  refreshToken(): Promise<boolean>;

  /**
   * Retries the request again if JWT token is expired after refreshing the token.
   * @param requestCallback Request to be made. Should return a Response
   */
  requestWithRetry(requestCallback: () => Promise<Response>): Promise<Response>;
}

export default class TokenService implements ITokenService {
  @observable protected tokenStore: { token: JWTToken } = { token: null };

  constructor(
    private http: IHttpService<any>,
    private headers: IHeaders,
  ) {
    makeObservable(this);
    autoStore(this.tokenStore, "session", load, save);
  }

  async login(
    email: string,
    password: string,
    isAdmin: boolean,
  ): Promise<JWTToken> {
    const response = await this.post(
      ROUTES.LOGIN,
      { email, password, isAdmin },
      false,
      defaultExtraHeaders,
    );

    if (response.status === 401) {
      throw Error(window.gettext("Wrong e-mail or password"));
    } else if (response.status === 403) {
      throw Error(
        window.gettext(
          "Access from your current environment is being restricted by system administrator",
        ),
      );
    }

    this.token = await response.json();

    return this.token;
  }

  async loginWithCompanyId(
    companyId: string,
    employeeId: string,
    password: string,
    isAdmin: boolean,
  ): Promise<JWTToken> {
    const response = await this.post(
      ROUTES.LOGIN_COMPANY(companyId),
      { employee_id: employeeId, password, isAdmin },
      false,
      defaultExtraHeaders,
    );

    if (response.status === 401) {
      throw Error(window.gettext("Wrong employee id or password"));
    }

    this.token = await response.json();

    return this.token;
  }

  logout(): void {
    this.token = null;
  }

  @computed get isLoggedIn() {
    return !!(this.token && this.token.access && this.token.refresh);
  }

  @computed get token() {
    return this.tokenStore.token;
  }

  set token(token: JWTToken) {
    this.tokenStore.token = token;
  }

  async refreshToken(): Promise<boolean> {
    if (this.token == null) {
      return false;
    }

    const response = await this.post(
      ROUTES.TOKEN_REFRESH,
      { refresh: this.token.refresh },
      false,
      defaultExtraHeaders,
    );

    if (response.ok) {
      const json = await response.json();
      // Only access token is received, replace on the old token structure
      const newToken = { ...this.token, ...json };
      this.token = newToken;
      return true;
    }

    return false;
  }

  async requestWithRetry(requestCallback: () => Promise<Response>) {
    const response = await requestCallback();
    if (!response.ok) {
      if (response.status === 401) {
        const refreshed = await this.refreshToken();
        if (!refreshed) {
          this.logout();
        } else {
          if (this.token != null) {
            const res = await this.ipCheck(
              ROUTES.IP_CHECK,
              {},
              true,
              this.token,
            );
            if (res.status === 403) {
              this.logout();
            }
            return requestCallback();
          }
        }
      } else {
        return requestCallback();
      }
    }

    return response;
  }

  async post(url: string, data: any, auth: boolean = true, extra?: {}) {
    const request = () => {
      const headers = this.headers.createHeaders(auth, this.token, extra);
      return this.http.post(url, data, headers);
    };

    return !auth ? request() : this.requestWithRetry(request);
  }

  async ipCheck(url: string, data: any, auth: boolean = true, extra?: {}) {
    const headers = this.headers.createHeaders(auth, this.token);
    return this.http.post(url, data, headers);
  }
}
