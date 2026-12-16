import { act, fireEvent, render } from "@testing-library/react";
import UserDetail from "../UserDetail";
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
  find(selector: string): {
    length: number;
    simulate(event: string, value?: any): Promise<void>;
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
  async updateWithForm(uuid: number, formData: FormData) {
    createFn();
  }
  async createWithForm(formData: FormData) {
    createFn();
  }
  async uploadPhoto(formData: FormData) {
    return;
  }
  async create(user: User) {
    return;
  }
  async edit(uuid: number, user: User) {
    editFn();
  }
  async get(uuid: string) {
    getFn();
  }
  async getUsers() {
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

beforeEach(() => {
  let instance: any;
  const view = render(
    <UserDetail
      // the injected, observed class still hands back the real instance
      ref={(c: any) => {
        if (c) instance = c;
      }}
      user={new MockUserService()}
      userServiceFactory={new MockUserServiceFactory()}
      history={new History()}
      match={{ params: { uuid: 0 } }}
    />,
  );
  wrapper = {
    find(selector: string) {
      const id = selector.match(/#([\w-]+)/)![1];
      const matches = Array.from(
        view.container.querySelectorAll(`[id="${id}"]`),
      );
      return {
        length: matches.length,
        simulate(event: string, value?: any) {
          const element = matches[0];
          if (!element) return Promise.resolve();
          // handlers are async, so settle them inside an awaited act scope
          return act(async () => {
            if (event === "click") {
              fireEvent.click(element);
            } else {
              fireEvent.change(element, {
                target: { value: value?.target?.value ?? "" },
              });
            }
          });
        },
      };
    },
    unmount: () => view.unmount(),
  };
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
  void act(() => instance.forceUpdate());
});
