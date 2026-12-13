import { isObservableProp } from "mobx";
import { UserStore } from "../UserStore";
import TranslationService from "../../services/TranslationService";

// See client/src/components/Dashboard/__tests__/ObservableFields.test.tsx:
// a decorated field without an initializer is not observable.
it("UserStore.profile is observable", () => {
  const none: any = {};
  const store = new UserStore(none, none, none, none, none, none);
  expect(isObservableProp(store, "profile")).toBe(true);
});

it.each(["translationCatalog", "message"])(
  "TranslationService.%s is observable",
  (field) => {
    const service = new TranslationService({} as any);
    expect(isObservableProp(service, field)).toBe(true);
  },
);
