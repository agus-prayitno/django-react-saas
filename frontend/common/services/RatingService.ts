import { ISessionService } from "./SessionService";
import { ROUTES } from "_common/Routes";

export interface IRatingService {
  /**
   * Retrieve all the team session ratings
   * @param manager_id__uuid Optional manager id
   * @param subordinate_id__uuid Optional subordinate id
   */
  list(query: {
    manager_id__uuid?: string;
    subordinate_id__uuid?: string;
  }): Promise<Ratings>;

  /**
   * Create a session rating
   * @param rating The rating for a manager
   */
  create(rating: Rating): Promise<Rating>;

  /**
   * Get a specific rating
   * @param uuid The uuid for a specific session
   */
  get(uuid: string): Promise<Rating>;

  /**
   * Change a specific rating
   * @param rating The rating for a manager
   */
  edit(rating: Rating): Promise<Rating>;

  /**
   * Remove a specific rating
   * @param uuid The uuid for a specific session
   */
  delete(uuid: string): Promise<void>;
}

export type Rating = {
  id?: number;
  uuid?: string;
  subordinate_id?: number;
  manager_id?: number;
  date: string;
  length: number;
  subordinate_rating?: number;
};

export type Ratings = {
  sessions: Rating[];
};

export class RatingService implements IRatingService {
  constructor(private session: ISessionService) {}

  async list(query: {
    manager_id__uuid?: string;
    subordinate_id__uuid?: string;
  }): Promise<Ratings> {
    const queryString = Object.keys(query)
      .map(
        (k) =>
          encodeURIComponent(k) +
          "=" +
          encodeURIComponent(query[k as keyof typeof query] ?? ""),
      )
      .join("&");

    const response = await this.session.get(
      `${ROUTES.SESSION()}?${queryString}`,
    );

    if (response.status !== 200) {
      throw Error(window.gettext("Could not retrieve team sessions"));
    }

    return response.json();
  }

  async create(rating: Rating): Promise<Rating> {
    const response = await this.session.post(ROUTES.SESSION(), rating);

    if (response.status !== 200 && response.status !== 201) {
      throw Error(window.gettext("Could not create team session"));
    }

    return response.json();
  }

  async get(uuid: string): Promise<Rating> {
    const response = await this.session.get(ROUTES.SESSION(uuid));

    if (response.status !== 200) {
      throw Error(window.gettext("Could not retrieve team session"));
    }

    return response.json();
  }

  async delete(uuid: string): Promise<void> {
    const response = await this.session.delete(ROUTES.SESSION(uuid));

    if (response.status !== 204) {
      throw Error(window.gettext("Could not delete team session"));
    }
  }

  async edit(rating: Rating): Promise<Rating> {
    const response = await this.session.patch(
      ROUTES.SESSION(rating.uuid),
      rating,
    );

    if (response.status !== 200) {
      throw Error(window.gettext("Could not edit team session"));
    }

    return response.json();
  }
}

export const compareRatingsByDate = (a: Rating, b: Rating) =>
  new Date(a.date).getTime() - new Date(b.date).getTime();
