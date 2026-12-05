import { IHttpService, HttpService } from "./HttpService";
import SessionService, { ISessionService } from "./SessionService";
import CompanyService, { ICompanyService } from "./CompanyService";
import UserService, { IUserService } from "./UserService";
import AuthService, { IAuthServices } from "./AuthService";
import { Headers, IHeaders } from "./Headers";
import TokenService, { ITokenService } from "./TokenService";
import TranslationService, { ITranslationService } from "./TranslationService";
import {
  IRelationshipService,
  RelationshipService,
} from "./RelationshipService";
import { IRatingService, RatingService } from "./RatingService";
import { IGraphService, GraphService } from "./GraphService";
import { ICommentService, CommentService } from "./CommentService";
import { ISuggestionService, SuggestionService } from "./SuggestionService";
import {
  ISessionMemoService,
  SessionMemoService,
} from "_common/services/SessionMemoService";

export default class Services {
  http: IHttpService<any>;
  session: ISessionService;
  company: ICompanyService;
  user: IUserService;
  auth: IAuthServices;
  headers: IHeaders;
  language: ITranslationService;
  rating: IRatingService;
  relationship: IRelationshipService;
  tokens: ITokenService;
  graph: IGraphService;
  comment: ICommentService;
  suggestion: ISuggestionService;
  sessionMemo: ISessionMemoService;

  constructor() {
    this.http = new HttpService();
    this.headers = new Headers();
    this.tokens = new TokenService(this.http, this.headers);
    this.session = new SessionService(this.http, this.headers, this.tokens);
    this.company = new CompanyService(this.session);
    this.auth = new AuthService(this.http, this.session);
    this.user = new UserService(this.session);
    this.language = new TranslationService(this.session);
    this.relationship = new RelationshipService(this.session);
    this.rating = new RatingService(this.session);
    this.graph = new GraphService(this.session);
    this.comment = new CommentService(this.session);
    this.suggestion = new SuggestionService(this.session);
    this.sessionMemo = new SessionMemoService(this.session);
  }
}
