import { act } from "react-test-renderer";
import UserDetail from "../UserDetail";
import * as TestRenderer from "react-test-renderer";
import { User } from "_common/services/UserService";
import {
  IUserFormService,
  IUserServiceFactory,
} from "../../../services/UserService";
import { HttpService } from "_common/services/HttpService";
import { IHeaders } from "_common/services/Headers";
import { ITokenService } from "_common/services/TokenService";

export const fails = false;
export const succeeds = true;
export const triggered = false;
export const removed = true;
export const createFn = jest.fn();
export const editFn = jest.fn();
export const getFn = jest.fn();
export const getUsersFn = jest.fn();
export const historyFn = jest.fn();
export const getProfileFn = jest.fn();
export const searchFn = jest.fn();

export let validationHandler: jest.SpyInstance;
export let disablingHandler: jest.SpyInstance;
export let errorHandler: jest.SpyInstance;
interface TestWrapper {
  root: TestRenderer.ReactTestInstance;
  find(selector: string): {
    length: number;
    simulate(event: string, value?: any): void;
  };
  unmount(): void;
}

export let wrapper: TestWrapper;

export class History {
  async goBack() {
    await historyFn();
  }
}

export class MockUserService implements IUserFormService {
  updateWithForm(uuid: number, formData: FormData) {
    createFn();
  }
  createWithForm(formData: FormData) {
    createFn();
  }
  uploadPhoto(formData: FormData) {
    return;
  }
  create(user: User) {
    return;
  }
  edit(uuid: number, user: User) {
    editFn();
  }
  get(uuid: string) {
    getFn();
  }
  getUsers() {
    getUsersFn();
  }
  getProfile() {
    return getProfileFn();
  }
  isHRUser() {
    return getFn();
  }
  search() {
    return searchFn();
  }
}

class MockUserServiceFactory implements IUserServiceFactory {
  build(
    http: HttpService<any>,
    headers: IHeaders,
    tokens: ITokenService,
  ): IUserFormService {
    return new MockUserService();
  }
}

beforeAll(() => {
  let renderer: TestRenderer.ReactTestRenderer;
  act(() => {
    renderer = TestRenderer.create(
      <UserDetail
        user={new MockUserService()}
        userServiceFactory={new MockUserServiceFactory()}
        history={new History()}
        match={{ params: { uuid: 0 } }}
      />,
    );
  });
  wrapper = {
    root: renderer.root,
    find(selector: string) {
      const id = selector.match(/#([\w-]+)/)![1];
      const matches = renderer.root.findAll((node) => node.props.id === id);
      return {
        length: matches.length,
        simulate(event: string, value?: any) {
          const eventProp = event === "click" ? "onClick" : "onChange";
          const handler = matches[0] && matches[0].props[eventProp];
          if (handler) {
            const simulatedEvent = {
              preventDefault: jest.fn(),
              stopPropagation: jest.fn(),
              target: { value: "", ...(value && value.target) },
              ...value,
            };
            // handlers may be async, so the act scope is async too; attaching
            // a then marks it as awaited and keeps React from warning
            act(() => handler(simulatedEvent)).then(() => undefined);
          }
        },
      };
    },
    unmount: () => renderer.unmount(),
  };
  const component = renderer.root.findAll(
    (node) =>
      node.instance &&
      typeof (node.instance as any).formValidationPasses === "function",
  )[0];
  const instance = component.instance as any;
  instance.form.current = {
    checkValidity: () =>
      Boolean(
        instance.firstName.get() &&
        instance.lastName.get() &&
        instance.email.get(),
      ),
    classList: { add: jest.fn() },
  };
  validationHandler = jest.spyOn(instance, "formValidationPasses");
  disablingHandler = jest.spyOn(instance, "waitingForResponse", "set");
  errorHandler = jest.spyOn(instance, "error", "set");
  act(() => instance.forceUpdate());
});
