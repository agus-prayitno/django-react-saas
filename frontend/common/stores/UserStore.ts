import {
  makeObservable,
  action,
  computed,
  observable,
  flow,
  runInAction,
} from "mobx";
import {
  IUserService,
  RelationshipData,
  UserProfile,
} from "_common/services/UserService";
import { ITokenService } from "_common/services/TokenService";
import {
  autoStore,
  loadLocalStorage as load,
  saveLocalStorage as save,
} from "_common/stores/autoStore";
import {
  IRelationshipService,
  RelationshipRequest,
} from "_common/services/RelationshipService";
import { ITranslationService } from "_common/services/TranslationService";
import {
  IRatingService,
  Ratings,
  Rating,
} from "_common/services/RatingService";
import {
  ISessionMemoService,
  SessionMemo,
} from "_common/services/SessionMemoService";

export enum LoginMethod {
  NONE,
  EMAIL,
  COMPANY,
}

export class UserStore {
  @observable profile?: RelationshipData = undefined;
  @observable error: any = "";
  @observable ratings: Map<string, Ratings> = new Map();
  @observable profiles: Map<string, UserProfile> = new Map();
  @observable userMemo: SessionMemo = { session: "", memo: "" };
  @observable sessionMemoLastSaved: {
    sessionId: string;
    timestamp: number;
  } | null = null;

  @observable loginMethod = LoginMethod.NONE;
  @observable companyId = "";

  constructor(
    private tokenService: ITokenService,
    private userService: IUserService,
    private relationshipService: IRelationshipService,
    private ratingService: IRatingService,
    private languageService: ITranslationService,
    private sessionMemoService: ISessionMemoService,
  ) {
    makeObservable(this);
    autoStore(this.loginMethod, "loginMethod", load, save);
  }

  isManager(uuid: string): boolean {
    const profile = this.userProfile;
    if (profile!.manager.filter((user) => user.uuid === uuid).length === 1) {
      return true;
    } else {
      return false;
    }
  }

  @computed get userProfile() {
    return this.profile;
  }

  @computed get isLoggedIn() {
    return this.tokenService.isLoggedIn;
  }

  // tslint:disable-next-line: member-ordering
  login = flow(function* (
    this: UserStore,
    email: string,
    password: string,
    asAdmin: boolean = false,
  ) {
    try {
      this.error = "";

      yield this.tokenService.login(email, password, asAdmin);
      yield this.loadProfile();
      this.loginMethod = LoginMethod.EMAIL;

      if (
        asAdmin &&
        this.profile!.profile.hr_user !== true &&
        this.profile!.profile.demo_admin !== true
      ) {
        this.logout();
        throw Error(
          window.gettext(
            "To login to this page, you must have an administrator account.",
          ),
        );
      }

      void this.languageService.refreshLanguage();
    } catch (error: any) {
      this.error = error.message;
    }
  }).bind(this);

  // tslint:disable-next-line: member-ordering
  loginWithCompanyId = flow(function* (
    this: UserStore,
    companyId: string,
    employeeId: string,
    password: string,
    asAdmin: boolean = false,
  ) {
    try {
      this.error = "";

      yield this.tokenService.loginWithCompanyId(
        companyId,
        employeeId,
        password,
        asAdmin,
      );
      yield this.loadProfile();
      this.loginMethod = LoginMethod.COMPANY;

      if (
        asAdmin &&
        this.profile!.profile.hr_user !== true &&
        this.profile!.profile.demo_admin !== true
      ) {
        this.logout();
        throw Error(
          window.gettext(
            "To login to this page, you must have an administrator account.",
          ),
        );
      }

      void this.languageService.refreshLanguage();
    } catch (error: any) {
      this.error = error.message;
    }
  }).bind(this);

  @action logout() {
    this.tokenService.logout();
    if (this.profile) {
      this.companyId = this.profile!.profile.company;
    }
    this.profile = undefined;
  }

  @action loadProfile = async () => {
    const profile = await this.userService.getProfile();
    runInAction(() => {
      this.profile = profile || undefined;
    });
  };

  /**
   * Event handler for when a user accepts an invitation from some card
   */
  acceptInvite = async (profileId: number) => {
    await this.relationshipService.changeStatus(profileId, true);
    void this.loadProfile();
  };

  /**
   * Event handler for when a user rejects an invitation from some card
   */
  rejectInvite = async (profileId: number) => {
    await this.relationshipService.changeStatus(profileId, false);
    void this.loadProfile();
  };

  /**
   * Event handler for when a user resends an invitation from some card
   */
  resendInvite = async (profileId: number) => {
    await this.relationshipService.resendInvite(profileId);
  };

  sendInvite = async (request: RelationshipRequest) => {
    try {
      await this.relationshipService.create(request);
    } catch (error: any) {
      this.error = error.message;
    }
    void this.loadProfile();
  };

  /**
   * Load a list of ratings/team sessions for a user
   * @param uuid User id
   */
  // tslint:disable-next-line: member-ordering
  loadRatingListForUuid = flow(function* (this: UserStore, uuid: string) {
    const isManager: boolean = this.isManager(uuid);
    const data = isManager
      ? { manager_id__uuid: uuid }
      : { subordinate_id__uuid: uuid };

    try {
      const response: Ratings = yield this.ratingService.list(data);
      this.ratings.set(uuid, response);
    } catch (error: any) {
      this.error = error.message;
    }
  }).bind(this);

  /**
   * Remove a rating/session between users
   * @param uuid User id, will be reloaded later with `loadRatingListForUuid`
   * @param sessionId Id for the session to be removed
   */
  removeRating = async (uuid: string, sessionId: string) => {
    await this.ratingService.delete(sessionId);
    void this.loadRatingListForUuid(uuid);
  };

  /**
   * Creates a new rating or updates the passed in rating
   * @param profile The profile to rate against
   * @param isSubordinate Is this profile a subordinate
   * @param rating Rating data
   */

  async createOrUpdateMemo(sessionMemo: any) {
    // We don't update the state, or else it causes strangeness with the cursor moving to the end of the memo
    // or other oddities.
    const memo = await this.sessionMemoService.post(sessionMemo);

    // Server sends session null initially so we should update it this time
    if (this.userMemo.session == null) {
      this.userMemo.session = memo.session;
    }

    this.sessionMemoLastSaved = {
      sessionId: sessionMemo.session,
      timestamp: Date.now(),
    };
  }

  async getMemo(sessionId: string) {
    this.userMemo = await this.sessionMemoService.get(sessionId);
    this.sessionMemoLastSaved = null;
  }

  createOrEditRating = async (
    profile: UserProfile,
    isSubordinate: boolean,
    rating: Rating,
  ) => {
    // use manager/subordinate id/pk for session registration
    if (isSubordinate) {
      rating.subordinate_id = profile!.id;
      rating.subordinate_rating = undefined;
    } else {
      rating.manager_id = profile!.id;
    }

    // Update a rating
    if (rating.id !== undefined) {
      await this.ratingService.edit(rating);

      // Create a new rating
    } else {
      await this.ratingService.create(rating);
    }

    void this.loadRatingListForUuid(profile.uuid);
  };

  /**
   * Loads a user profile and adds to `profiles` property if found
   * @param uuid User id
   */
  loadUserProfile = async (uuid: string) => {
    try {
      const response = await this.userService.get(uuid);
      this.profiles.set(uuid, response);
    } catch (error: any) {
      this.error = error.message;
    }
  };
}
