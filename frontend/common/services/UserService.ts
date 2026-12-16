import { ROUTES } from "../Routes";
import { ISessionService } from "./SessionService";
import { HttpService } from "_common/services/HttpService";
import { IHeaders } from "_common/services/Headers";
import { ITokenService } from "_common/services/TokenService";
import SessionService from "_common/services/SessionService";

export interface IUserService {
  /**
   * Create a new user
   * @param user The JSON structure for creating user that will be sent.
   */
  create(user: User): Promise<any>;

  /**
   * Create a new user
   * @param formData The form data for creating user that will be sent.
   */
  createWithForm(formData: FormData): Promise<any>;

  /**
   * Edit an existing user
   * @param uuid of the user
   * @param user JSON structure for the user's updated data
   */
  edit(uuid: number, user: User): Promise<any>;

  /**
   * Get an existing user
   * @param uuid of the user
   */
  get(uuid: string): Promise<any>;

  /**
   * Get all users. Updates internal list of of users. Sets users to `null`
   * if error response.
   */
  getUsers(): Promise<any>;

  /**
   * Get profile. Retrieves the profile for the user and it's relationships.
   */
  getProfile(): Promise<RelationshipData | null>;

  /**
   * Returns whether the user is an HR user
   */
  isHRUser(): Promise<boolean>;

  /**
   * Searches for a user by text and optionally within a specific department
   */
  search(
    text: string,
    department?: string,
    page?: number,
  ): Promise<SearchResult>;

  /**
   * Send a photo as form data to the backend
   *
   * @param formData The form data holding the image binary
   */
  uploadPhoto(formData: FormData): Promise<any>;
}

export default class UserService implements IUserService {
  constructor(protected session: ISessionService) {}

  async create(user: User) {
    const response = await this.session.post(ROUTES.USER(), user);

    if (response.status !== 200 && response.status !== 201) {
      throw Error(window.gettext("Could not create user"));
    }

    return response.json();
  }

  async createWithForm(formData: FormData) {
    const response = await this.session.post(ROUTES.USER(), formData);

    if (response.status !== 201) {
      throw Error(
        window.interpolate(
          window.gettext("Could not upload user data (%(error)s)"),
          { error: response.statusText },
          true,
        ),
      );
    }

    return response.json();
  }

  async edit(uuid: number, user: User) {
    const response = await this.session.put(`${ROUTES.USER(uuid)}`, user);

    if (response.status !== 200 && response.status !== 201) {
      throw Error(window.gettext("Could not edit user"));
    }

    return response.json();
  }

  async get(uuid: string) {
    const response = await this.session.get(`${ROUTES.USER(uuid)}`);

    if (response.status !== 200) {
      throw Error(window.gettext("Could not retrieve user"));
    }

    return response.json();
  }

  async getUsers() {
    const response = await this.session.get(ROUTES.USER());

    if (response.status !== 200) {
      throw Error(window.gettext("Could not get users"));
    }

    return response.json();
  }

  async getProfile(): Promise<RelationshipData | null> {
    const response = await this.session.get(ROUTES.PROFILE);
    const json = await response.json();

    return response.status !== 200 ? null : json;
  }

  async isHRUser() {
    const response = await this.session.get(ROUTES.PROFILE);
    const json = await response.json();

    if (response.status !== 200) {
      return false;
    }

    const isHRUser: boolean = json.profile.hr_user
      ? json.profile.hr_user
      : false;
    return isHRUser;
  }

  async search(text: string, department?: string, page: number = 0) {
    const response = await this.session.post(ROUTES.SEARCH_USER(page), {
      department,
      text,
    });
    const json = await response.json();

    return response.status !== 200 ? null : json;
  }

  async uploadPhoto(formData: FormData) {
    const response = await this.session.post(ROUTES.PHOTO, formData);

    if (response.status !== 201) {
      throw Error(
        window.interpolate(
          window.gettext("Could not upload the photo (%(error)s)"),
          { error: response.statusText },
          true,
        ),
      );
    }

    return response.json();
  }
}

/**
 * Sorts profile based on {@link RelationshipStatus}, where pending invitations have priority
 */
export const sortProfilesByStatus = (
  a: UserProfile,
  b: UserProfile,
): number => {
  if (a.status === b.status) {
    return 0;
  }
  if (
    a.status === RelationshipStatus.APPROVED &&
    b.status === RelationshipStatus.SENT
  ) {
    return -1;
  }
  if (
    a.status === RelationshipStatus.APPROVED &&
    b.status === RelationshipStatus.REJECTED
  ) {
    return -1;
  }

  return 1;
};

export enum Gender {
  Female = "F",
  Male = "M",
}

export type User = {
  employee_id: string;
  first_name: string;
  last_name: string;
  first_name_kana: string;
  last_name_kana: string;
  email: string;
  gender: string;
  birth_date: string;
  job_title: string;
  department: string;
  groups?: any[];
  hiring_date: string;
  language?: string;
  memo: string;
  company?: any;
  uuid: string;
};

export type UserProfileCommonWithoutGroup = User & {
  active_language?: string;
  last_login?: any;
  is_activated?: string;
  is_active?: boolean;
  is_staff?: boolean;
  is_superuser?: boolean;
  date_joined?: Date;
  username?: string;
  timezone?: any;
  user_permissions?: any[];
  status?: RelationshipStatus;
  requester_id?: number;
  hr_user?: boolean;
  dashboard_user?: boolean;
  demo_admin?: boolean;
  registration_photo_thumbnail2?: string;
};

export type UserProfileCommon = User & {
  active_language?: string;
  last_login?: any;
  is_activated?: string;
  is_active?: boolean;
  is_staff?: boolean;
  is_superuser?: boolean;
  date_joined?: Date;
  username?: string;
  timezone?: any;
  user_permissions?: any[];
  status?: RelationshipStatus;
  requester_id?: number;
  hr_user?: boolean;
  dashboard_user?: boolean;
  demo_admin?: boolean;
  registration_photo_thumbnail2?: string;
  lock_status?: string;
};

export type UserProfile = UserProfileCommon & {
  id: number;
};

export function createUserFormData(user: UserProfileCommon) {
  const formData = new FormData();
  formData.append("employee_id", user.employee_id);
  formData.append("first_name", user.first_name);
  formData.append("last_name", user.last_name);
  formData.append("first_name_kana", user.first_name_kana);
  formData.append("last_name_kana", user.last_name_kana);
  formData.append("email", user.email);
  if (user.gender) {
    formData.append("gender", user.gender);
  }
  if (user.birth_date) {
    formData.append("birth_date", user.birth_date);
  } else {
    formData.append("birth_date", "");
  }
  formData.append("job_title", user.job_title);
  formData.append("department", user.department);
  if (user.hiring_date) {
    formData.append("hiring_date", user.hiring_date);
  } else {
    formData.append("hiring_date", "");
  }
  formData.append("memo", user.memo);
  if (user.company) {
    formData.append("company", "" + user.company);
  }
  if (user.language) {
    formData.append("language", "" + user.language);
  }
  formData.append("hr_user", "" + user.hr_user);
  formData.append("dashboard_user", "" + user.dashboard_user);

  return formData;
}

export function createUserFormDataWithoutGroup(
  user: UserProfileCommonWithoutGroup,
) {
  const formData = new FormData();
  formData.append("employee_id", user.employee_id);
  formData.append("first_name", user.first_name);
  formData.append("last_name", user.last_name);
  formData.append("first_name_kana", user.first_name_kana);
  formData.append("last_name_kana", user.last_name_kana);
  formData.append("email", user.email);
  if (user.gender) {
    formData.append("gender", user.gender);
  }
  if (user.birth_date) {
    formData.append("birth_date", user.birth_date);
  } else {
    formData.append("birth_date", "");
  }
  formData.append("job_title", user.job_title);
  formData.append("department", user.department);
  if (user.hiring_date) {
    formData.append("hiring_date", user.hiring_date);
  } else {
    formData.append("hiring_date", "");
  }
  formData.append("memo", user.memo);
  if (user.company) {
    formData.append("company", "" + user.company);
  }
  if (user.language) {
    formData.append("language", "" + user.language);
  }
  return formData;
}

export function newProfileData(): UserProfile {
  return {
    birth_date: "",
    company: null,
    date_joined: new Date(),
    department: "",
    email: "",
    employee_id: "",
    first_name: "",
    first_name_kana: "",
    gender: "",
    groups: [],
    hiring_date: "",
    id: 0,
    is_activated: "not_yet_active",
    is_active: false,
    is_staff: false,
    is_superuser: false,
    job_title: "",
    language: "ja",
    last_login: null,
    last_name: "",
    last_name_kana: "",
    lock_status: "UNLOCKED",
    memo: "",
    timezone: null,
    user_permissions: [],
    username: "",
    uuid: "uuid",
  };
}

export type RelationshipData = {
  manager: UserProfile[];
  subordinate: UserProfile[];
  profile: UserProfile;
};

export enum RelationshipStatus {
  APPROVED = "approved",
  REJECTED = "rejected",
  SENT = "sent",
  NONE = "",
}

export type SearchResult = {
  /** Number of results */
  result_count: number;

  /** User profiles */
  results: UserProfile[];

  /** Departments for the resulting profiles */
  departments: string[];
};

export interface IUserFormService extends IUserService {
  /**
   * Updates a user with the given form data
   * @param userId The id of the user to update
   * @param formData The form data for creating user that will be sent.
   */
  updateWithForm(uuid: string, formData: FormData): Promise<any>;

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

export class UserFormService extends UserService implements IUserFormService {
  async updateWithForm(uuid: string, formData: FormData) {
    const response = await this.session.patch(ROUTES.USER(uuid), formData);

    if (
      response.status !== 200 &&
      response.status !== 201 &&
      response.status !== 204
    ) {
      throw Error(
        window.interpolate(
          window.gettext("Update failed (%(error)s)"),
          { error: response.statusText },
          true,
        ),
      );
    }

    return response.json();
  }

  async createWithForm(formData: FormData) {
    const response = await this.session.post(ROUTES.USER(), formData);

    if (
      response.status !== 200 &&
      response.status !== 201 &&
      response.status !== 204
    ) {
      throw Error(
        window.interpolate(
          window.gettext("Creation failed (%(error)s)"),
          { error: response.statusText },
          true,
        ),
      );
    }

    return response.json();
  }

  async uploadPhoto(formData: FormData) {
    const response = await this.session.post(ROUTES.PHOTO, formData);

    if (
      response.status !== 200 &&
      response.status !== 201 &&
      response.status !== 204
    ) {
      throw Error(
        window.interpolate(
          window.gettext("Could not upload the photo (%(error)s)"),
          { error: response.statusText },
          true,
        ),
      );
    }

    return response.json();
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

export const genderTranslated = (value: string) => {
  switch (value) {
    case Gender.Female:
      return window.gettext("Female");
    case Gender.Male:
      return window.gettext("Male");
    default:
      return window.gettext("Not selected");
  }
};
