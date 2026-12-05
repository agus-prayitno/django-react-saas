import { ROUTES } from "_common/Routes";
import { ISessionService } from "./SessionService";

export type SessionMemo = {
  session: string;
  memo: string;
};

export interface ISessionMemoService {
  post(sessionMemo: SessionMemo): Promise<SessionMemo>;
  get(sessionId: string): Promise<SessionMemo>;
}

export class SessionMemoService implements ISessionMemoService {
  constructor(private session: ISessionService) {}

  async post(sesionMemo: SessionMemo): Promise<SessionMemo> {
    const response = await this.session.post(
      `${ROUTES.SESSION_MEMO()}`,
      sesionMemo,
    );

    if (response.status !== 200) {
      throw Error(window.gettext("Could not retrieve team session"));
    }
    return response.json();
  }

  async get(sessionId: string): Promise<SessionMemo> {
    const response = await this.session.get(ROUTES.SESSION_MEMO(sessionId));

    if (response.status !== 200) {
      throw Error(window.gettext("Could not retrieve team session"));
    }

    return response.json();
  }
}
