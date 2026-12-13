import UserFormService, { UserServiceFactory } from "../UserService";
import { HttpService } from "_common/services/HttpService";
import { Headers } from "_common/services/Headers";

const reply = (status: number, body: any) => ({
  status,
  json: async () => body,
});

const build = (status: number, body: any = { id: 1 }) => {
  const session: any = {
    patch: jest.fn().mockResolvedValue(reply(status, body)),
    post: jest.fn().mockResolvedValue(reply(status, body)),
  };
  return { session, service: new UserFormService(session) };
};

describe("admin UserFormService", () => {
  beforeEach(() => {
    window.scrollTo = jest.fn() as any;
  });

  it.each([200, 201, 204])("returns the body on status %s", async (status) => {
    const { service } = build(status);
    expect(await service.updateWithForm(1, new FormData())).toEqual({ id: 1 });
    expect(await service.createWithForm(new FormData())).toEqual({ id: 1 });
    expect(await service.uploadPhoto(new FormData())).toEqual({ id: 1 });
  });

  it("turns server field errors into one message and scrolls to the top", async () => {
    const { service } = build(400, { email: ["Already used"], first_name: [] });
    await expect(service.updateWithForm(1, new FormData())).rejects.toThrow(
      "Update failed: Already used",
    );
    await expect(service.createWithForm(new FormData())).rejects.toThrow(
      "Error: Already used",
    );
    await expect(service.uploadPhoto(new FormData())).rejects.toThrow(
      "Could not upload the photo: Already used",
    );
    expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
  });

  it("builds a form service from the factory", () => {
    const built = new UserServiceFactory().build(
      new HttpService(),
      new Headers(),
      { token: null } as any,
    );
    expect(built).toBeInstanceOf(UserFormService);
  });
});
