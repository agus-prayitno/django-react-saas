import { ROUTES } from "../Routes";
import { ISessionService } from "./SessionService";
import { makeObservable, action, observable } from "mobx";

export interface ITranslationService {
  changeLanguage(data: any): Promise<void>;
  refreshLanguage(): Promise<void>;
}

const CATALOG_KEY: string = "catalog";

declare global {
  // tslint:disable-next-line:interface-name
  interface Window {
    django: any;
  }
}

export default class TranslationService implements ITranslationService {
  @observable translationCatalog: any = undefined;
  @observable message?: string = undefined;

  constructor(private session: ISessionService) {
    makeObservable(this);
  }

  @action async refreshLanguage() {
    const response = await this.getLanguageCatalog();
    const json = await response.json();
    this.translationCatalog = json[CATALOG_KEY];
    window.django.catalog = this.translationCatalog;
  }

  async changeLanguage(data: any) {
    const response = await this.session.patch(
      ROUTES.LANGUAGE.CHANGE_LANGUAGE,
      data,
    );
    const json = await response.json();
    this.message = json.detail;
    await this.refreshLanguage();
  }
  async getLanguageCatalog() {
    const query = new URLSearchParams(window.location.search);
    const lang = query.get("language");
    let url = ROUTES.LANGUAGE.GET_LANGUAGE_CATALOG;
    if (lang) {
      url = url + "?language=" + lang;
    }
    return this.session.get(url);
  }
  async getLanguages() {
    return this.session.get(ROUTES.LANGUAGE.GET_LIST_OF_LANGUAGES);
  }
}
