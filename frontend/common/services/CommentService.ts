import { ISessionService } from "./SessionService";
import { ROUTES } from "_common/Routes";

export type Comment = {
  comment: string;
  uuid: string;
  parent: string | null;
  created_at: string;
  updated_at: string;
  user: string;
  tags: string[];
  session: string;
  last_child: number | null;
  depth: number;
  children?: Comment[];
};

export type PostComment = {
  comment: string;
  parent?: string;
  session?: string;
  tags?: string;
};

export interface ICommentService {
  /**
   * Retrieve all the team session comments
   * @param uuid session UUID
   */
  list(uuid: string): Promise<Comment[]>;

  /**
   * Create a session comment
   * @param comment Comment
   */
  create(comment: PostComment): Promise<Comment>;

  /**
   * Get a specific comment
   * @param uuid The uuid for a specific comment
   */
  get(uuid: string): Promise<Comment>;

  /**
   * Change a specific comment
   * @param uuid The rating for a manager
   * @param comment Edited comment, may only include comment and/or tags.
   */
  edit(uuid: string, comment: PostComment): Promise<Comment>;

  /**
   * Remove a specific comment
   * @param uuid The uuid for a specific comment
   */
  delete(uuid: string): Promise<void>;
}

export class CommentService implements ICommentService {
  constructor(private session: ISessionService) {}

  async list(uuid: string): Promise<Comment[]> {
    const response = await this.session.get(`${ROUTES.COMMENTS}${uuid}/`);

    if (response.status !== 200) {
      throw Error(window.gettext("Could not retrieve session comments"));
    }

    return response.json();
  }

  async create(comment: PostComment): Promise<Comment> {
    const response = await this.session.post(ROUTES.COMMENT, comment);

    if (response.status !== 200 && response.status !== 201) {
      throw Error(window.gettext("Could not create session comment"));
    }

    return response.json();
  }

  async get(uuid: string): Promise<Comment> {
    const response = await this.session.get(`${ROUTES.COMMENT}${uuid}/`);

    if (response.status !== 200) {
      throw Error(window.gettext("Could not retrieve comment"));
    }

    return response.json();
  }

  async delete(uuid: string): Promise<void> {
    const response = await this.session.delete(`${ROUTES.COMMENT}${uuid}/`);

    if (response.status !== 204) {
      throw Error(window.gettext("Could not delete session comment"));
    }
  }

  async edit(uuid: string, comment: PostComment): Promise<Comment> {
    const response = await this.session.patch(
      `${ROUTES.COMMENT}${uuid}/`,
      comment,
    );

    if (response.status !== 200) {
      throw Error(window.gettext("Could not edit session comment"));
    }

    return response.json();
  }
}

export const compareCommentsByDate = (a: Comment, b: Comment) =>
  new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
