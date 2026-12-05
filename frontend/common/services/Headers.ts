import { JWTToken } from "./TokenService";

export const defaultExtraHeaders = {
  "Content-type": "application/json; charset=utf-8",
};

export const defaultHeaders = {
  Accept: "application/json; charset=utf-8",
  ...defaultExtraHeaders,
};

export const defaultFormHeaders = {
  Accept: "application/json; charset=utf-8",
};

export interface IHeaders {
  createHeaders(auth: boolean, token: JWTToken, extraHeaders?: {}): any;
}

export class Headers implements IHeaders {
  createHeaders(auth: boolean = true, token: JWTToken, extraHeaders?: {}): any {
    return auth && token !== null
      ? {
          Authorization: `Bearer ${token.access}`,
          ...extraHeaders,
          ...defaultHeaders,
        }
      : {
          ...extraHeaders,
          ...defaultHeaders,
        };
  }
}

/**
 * A specific implementation of the above service which is
 * not swpecifiying the content-type as `application/json`
 */
export class FormHeaders extends Headers {
  createHeaders(auth: boolean = true, token: JWTToken, extraHeaders?: {}): any {
    return auth && token !== null
      ? {
          Authorization: `Bearer ${token.access}`,
          ...extraHeaders,
          ...defaultFormHeaders,
        }
      : {
          ...extraHeaders,
          ...defaultFormHeaders,
        };
  }
}
