import { ISessionService } from "./SessionService";
import { ROUTES } from "_common/Routes";

export type Suggestion = {
  suggestion: string;
  uuid: string;
};

export interface ISuggestionService {
  /**
   * Retrieve new questions
   */
  list(language: string): Promise<Suggestion[]>;
}

export class SuggestionService implements ISuggestionService {
  constructor(private session: ISessionService) {}

  async list(language: string): Promise<Suggestion[]> {
    const response = await this.session.get(
      `${ROUTES.SUGGESTIONS}${language}/`,
    );

    if (response.status !== 200) {
      throw Error(window.gettext("Could not retrieve questions"));
    }

    return response.json();
  }
}
