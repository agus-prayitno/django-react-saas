import { ROUTES } from "../Routes";
import { IHttpService } from "./HttpService";
import { ISessionService } from "./SessionService";

export interface IAuthServices {
  resetRequest(data: any): Promise<{
    detail?: string;
    email?: string;
    ip_message?: string;
    company_error?: string;
  }>;

  resetPassword(data: any): Promise<{
    refresh?: string;
    access?: string;
    password?: string;
    password_confirm?: string;
    non_field_errors?: string;
  }>;

  changePassword(data: any): Promise<Response>;
  validateDjangoToken(data: any): Promise<{ is_valid?: boolean }>;
}

export default class AuthServices implements IAuthServices {
  readonly COMMON_HEADERS = {
    Accept: "application/json",
    "Content-type": "application/json",
  };

  constructor(
    private http: IHttpService<any>,
    private session: ISessionService,
  ) {}

  async resetRequest(data: any): Promise<{
    detail?: string;
    email?: string;
    ip_message?: string;
    company_error?: string;
  }> {
    const response = await this.http.post(
      ROUTES.AUTH.RESET_REQUEST,
      data,
      this.COMMON_HEADERS,
    );
    return response.json();
  }

  async validateDjangoToken(data: any): Promise<{ is_valid?: boolean }> {
    const response = await this.http.post(
      ROUTES.TOKEN_VALIDATE,
      data,
      this.COMMON_HEADERS,
    );
    return response.json();
  }

  async resetPassword(data: any): Promise<{
    refresh?: string;
    access?: string;
    password?: string;
    userid?: string;
    password_confirm?: string;
    non_field_errors?: string;
    token?: string;
  }> {
    const response = await this.http.post(
      ROUTES.AUTH.RESET,
      data,
      this.COMMON_HEADERS,
    );
    return response.json();
  }

  async changePassword(data: any) {
    return this.session.post(ROUTES.AUTH.CHANGE, data);
  }
}
