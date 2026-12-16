import { ROUTES } from "_common/Routes";
import UserService, { IUserService } from "_common/services/UserService";
import { HttpService } from "_common/services/HttpService";
import { IHeaders } from "_common/services/Headers";
import { ITokenService } from "_common/services/TokenService";
import SessionService from "_common/services/SessionService";

export interface IUserFormService extends IUserService {
  /**
   * Updates a user with the given form data
   * @param userId The id of the user to update
   * @param formData The form data for creating user that will be sent.
   */
  updateWithForm(userId: number, formData: FormData): Promise<any>;

  /**
   * Create a new user
   * @param formData The form data for creating user that will be sent.
   */
  createWithForm(formData: FormData): Promise<any>;

  /**
   * Send a photo as form data to the backend
   *
   * @param formData The form data holding the image binary
   */
  uploadPhoto(formData: FormData): Promise<any>;
}

const handleError = (prefix: string, json: Record<string, any>): never => {
  const keys = Object.keys(json);
  const error: string[] = [];
  keys.forEach((key) => {
    if (json[key].length > 0) {
      error.push(json[key]);
    }
  });
  window.scrollTo(0, 0);
  throw Error(`${prefix}: ${window.gettext(error.pop())}`);
};

export default class UserFormService
  extends UserService
  implements IUserFormService
{
  async updateWithForm(userId: number, formData: FormData): Promise<any> {
    const response = await this.session.patch(ROUTES.USER(userId), formData);

    const json = await response.json();
    if (
      response.status !== 200 &&
      response.status !== 201 &&
      response.status !== 204
    ) {
      handleError(window.gettext("Update failed"), json);
    } else {
      return json;
    }
  }

  async createWithForm(formData: FormData): Promise<any> {
    const response = await this.session.post(ROUTES.USER(), formData);

    const json = await response.json();
    const prefix = await window.gettext("Error");
    if (
      response.status !== 200 &&
      response.status !== 201 &&
      response.status !== 204
    ) {
      handleError(prefix, json);
    } else {
      return json;
    }
  }

  async uploadPhoto(formData: FormData): Promise<any> {
    const response = await this.session.post(ROUTES.PHOTO, formData);

    const json = await response.json();
    if (
      response.status !== 200 &&
      response.status !== 201 &&
      response.status !== 204
    ) {
      handleError(window.gettext("Could not upload the photo"), json);
    } else {
      return json;
    }
  }
}

export interface IUserServiceFactory {
  build(
    http: HttpService<any>,
    headers: IHeaders,
    tokens: ITokenService,
  ): IUserFormService;
}

export class UserServiceFactory implements IUserServiceFactory {
  build(
    http: HttpService<any>,
    headers: IHeaders,
    tokens: ITokenService,
  ): IUserFormService {
    return new UserFormService(new SessionService(http, headers, tokens));
  }
}
