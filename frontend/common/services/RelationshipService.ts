import { ISessionService } from "./SessionService";
import { ROUTES } from "../Routes";
import { RelationshipStatus } from "./UserService";

export type RelationshipRequest = {
  manager?: number;
  subordinate?: number;
};

export interface IRelationshipService {
  /**
   * Create a new request for relationship between two users
   * @param request Request the other user to be manager or subordinate
   * @returns The requesting manager and subordinate ids
   */
  create(
    request: RelationshipRequest,
  ): Promise<{ manager: number; subordinate: number }>;

  /**
   * Changes the status of a relationship between users
   * @param uuid The relationship request
   * @param approve Approve or reject the relationship request
   * @returns Detail describing what happend
   */
  changeStatus(uuid: number, approve: boolean): Promise<{ detail: string }>;

  /**
   * Resend a relationship invite
   * @param uuid The relationship request
   * @returns Detail describing what happend
   */
  resendInvite(uuid: number): Promise<{ detail: string }>;
}

export class RelationshipService implements IRelationshipService {
  constructor(private session: ISessionService) {}

  async create(request: {
    manager?: number;
    subordinate?: number;
  }): Promise<{ manager: number; subordinate: number }> {
    const response = await this.session.post(ROUTES.REQUEST, request);

    if (response.status !== 200 && response.status !== 201) {
      throw Error(window.gettext("Could not create request"));
    }

    return response.json();
  }

  async changeStatus(
    uuid: number,
    approve: boolean,
  ): Promise<{ detail: string }> {
    const response = await this.session.patch(`${ROUTES.REQUEST}${uuid}/`, {
      status: approve
        ? RelationshipStatus.APPROVED
        : RelationshipStatus.REJECTED,
    });

    if (response.status !== 200 && response.status !== 201) {
      throw Error(window.gettext("Could not modify status"));
    }

    return response.json();
  }

  async resendInvite(uuid: number): Promise<{ detail: string }> {
    const response = await this.session.patch(
      `${ROUTES.RESEND_INVITE}${uuid}/`,
      {},
    );

    if (response.status !== 200 && response.status !== 201) {
      throw Error(window.gettext("Could not resend invite"));
    }

    return response.json();
  }
}
