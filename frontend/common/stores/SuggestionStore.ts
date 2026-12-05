import { makeObservable, action, observable } from "mobx";
import {
  ISuggestionService,
  Suggestion as SuggestionData,
} from "_common/services/SuggestionService";

export type Suggestion = SuggestionData;

export class SuggestionStore {
  @observable suggestions: Suggestion[] = [];

  constructor(private suggestionService: ISuggestionService) {
    makeObservable(this);
  }

  @action
  async loadSuggestions(language: string) {
    this.suggestions = await this.suggestionService.list(language);
  }
}
