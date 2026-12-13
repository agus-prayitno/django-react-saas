import { isObservableProp } from "mobx";
import ContactForm from "../ContactForm";
import CompanyEdit from "../CompanyEdit";
import UserDetail from "../UserDetail";

// See client/src/components/Dashboard/__tests__/ObservableFields.test.tsx:
// a decorated field without an initializer is not observable.
const inner = (c: any) => c.wrappedComponent ?? c;
const service = { company: {}, user: {}, tokens: {} };
// CSVUpload.uploadInput is a DOM ref that render never reads, so it stays plain.

it.each([
  {
    name: "ContactForm",
    component: ContactForm,
    props: { user: {}, session: {} },
    field: "responseMessage",
  },
  {
    name: "CompanyEdit",
    component: CompanyEdit,
    props: { service, match: { params: {} } },
    field: "activeLanguage",
  },
  {
    name: "UserDetail",
    component: UserDetail,
    props: { user: {} },
    field: "activeLanguage",
  },
])("$name.$field is observable", ({ component, props, field }) => {
  const view = new (inner(component))(props);
  expect(isObservableProp(view, field)).toBe(true);
});
