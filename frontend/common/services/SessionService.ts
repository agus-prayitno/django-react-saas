import { ITokenService } from "./TokenService";
import { IHttpService } from "./HttpService";
import { IHeaders } from "./Headers";

export interface ISessionService {
  /**
   * Get data from a URL.
   * @param url to GET from
   * @param auth This request should be authenticated with JWT token. Default `true`
   */
  get(
    url: string,
    auth?: boolean,
    params?: object,
    extra?: {},
  ): Promise<Response>;

  /**
   * Delete data designtaed by a URL.
   * @param url to GET from
   * @param auth This request should be authenticated with JWT token. Default `true`
   */
  delete(url: string, auth?: boolean, extra?: {}): Promise<Response>;

  /**
   * PATCH data to a URL.
   * @param url to be requested
   * @param data JSON object that will be stringified
   * @param auth This request should be authenticated with JWT token. Default `true`
   */
  patch(url: string, data: any, auth?: boolean, extra?: {}): Promise<Response>;

  /**
   * POST data to a URL.
   * @param url to be requested
   * @param data JSON object that will be stringified
   * @param auth This request should be authenticated with JWT token. Default `true`
   */
  post(url: string, data: any, auth?: boolean, extra?: {}): Promise<Response>;

  /**
   * PUT data to a URL.
   * @param url to be requested
   * @param data JSON object that will be stringified
   * @param auth This request should be authenticated with JWT token. Default `true`
   */
  put(url: string, data: any, auth?: boolean, extra?: {}): Promise<Response>;
}

export default class SessionService implements ISessionService {
  constructor(
    private http: IHttpService<any>,
    private headers: IHeaders,
    private tokens: ITokenService,
  ) {}

  async get(url: string, auth: boolean = true, params?: object, extra?: {}) {
    const request = () => {
      const headers = this.headers.createHeaders(
        auth,
        this.tokens.token,
        extra,
      );
      return this.http.get(url, headers, params);
    };

    return !auth ? request() : this.tokens.requestWithRetry(request);
  }

  async delete(url: string, auth: boolean = true, extra?: {}) {
    const deleteHeader = { X_HTTP_METHOD_OVERRIDE: "DELETE" };
    const extraHeader = { ...extra, ...deleteHeader };
    const request = () => {
      const headers = this.headers.createHeaders(
        auth,
        this.tokens.token,
        extraHeader,
      );
      // return this.http.delete(url, headers);
      const data = {};
      return this.http.post(url, data, headers);
    };

    return !auth ? request() : this.tokens.requestWithRetry(request);
  }

  async patch(url: string, data: any, auth: boolean = true, extra?: {}) {
    const request = () => {
      const headers = this.headers.createHeaders(
        auth,
        this.tokens.token,
        extra,
      );
      return this.http.patch(url, data, headers);
    };

    return !auth ? request() : this.tokens.requestWithRetry(request);
  }

  async post(url: string, data: any, auth: boolean = true, extra?: {}) {
    const request = () => {
      const headers = this.headers.createHeaders(
        auth,
        this.tokens.token,
        extra,
      );
      return this.http.post(url, data, headers);
    };

    return !auth ? request() : this.tokens.requestWithRetry(request);
  }

  async put(url: string, data: any, auth: boolean = true, extra?: {}) {
    const request = () => {
      const headers = this.headers.createHeaders(
        auth,
        this.tokens.token,
        extra,
      );
      return this.http.put(url, data, headers);
    };

    return !auth ? request() : this.tokens.requestWithRetry(request);
  }
}
