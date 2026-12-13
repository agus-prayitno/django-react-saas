import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { Provider } from "mobx-react";
import UserProfilePhoto from "../UserProfilePhoto";

jest.mock("../UserProfilePhoto.module.scss", () => ({}));
jest.mock("_common/components/ImageUpload/ImageUpload", () => ({
  __esModule: true,
  default: (p: any) => {
    const fd = new FormData();
    fd.append("registration_photo", new Blob(["x"]), "a.png");
    return (
      <div>
        <button onClick={() => p.onImageSelected(fd)}>select</button>
        <button onClick={() => p.onImageRemoved()}>remove</button>
        <button onClick={() => p.onError(new Error("too big"))}>fail</button>
      </div>
    );
  },
}));

function setup(opts: any = {}) {
  const service = {
    getProfile: jest.fn().mockResolvedValue({
      profile: { uuid: "u1", first_name: "Bert", last_name: "Smith" },
    }),
    get: jest
      .fn()
      .mockResolvedValue({ registration_photo_thumbnail2: "http://p/x.png" }),
    updateWithForm: jest.fn().mockResolvedValue({}),
    ...opts,
  };
  const factory = { build: jest.fn().mockReturnValue(service) };
  const onSubmitted = jest.fn();
  const utils = render(
    <Provider tokens={{}} userServiceFactory={factory}>
      <UserProfilePhoto onSubmitted={onSubmitted} />
    </Provider>,
  );
  return { ...utils, service, onSubmitted };
}

const submit = () => screen.getByText("Upload Photo") as HTMLButtonElement;

describe("UserProfilePhoto", () => {
  it("loads the name and photo", async () => {
    setup();
    expect(await screen.findByText(/Smith\s+Bert/)).toBeTruthy();
    await waitFor(() =>
      expect(document.querySelector("img")!.getAttribute("src")).toBe(
        "http://p/x.png",
      ),
    );
  });

  it("shows the placeholder when the user has no photo", async () => {
    const { service } = setup({
      get: jest.fn().mockResolvedValue({ registration_photo_thumbnail2: null }),
    });
    await screen.findByText(/Smith\s+Bert/);
    expect(service.get).toHaveBeenCalledWith("u1");
    expect(document.querySelector("img.placeholder")).toBeTruthy();
  });

  it("does nothing when there is no profile response", async () => {
    const { service } = setup({
      getProfile: jest.fn().mockResolvedValue(null),
    });
    await waitFor(() => expect(service.getProfile).toHaveBeenCalled());
    expect(service.get).not.toHaveBeenCalled();
  });

  it("shows an error when loading fails", async () => {
    setup({
      getProfile: jest.fn().mockRejectedValue(new Error("load failed")),
    });
    expect(await screen.findByText("load failed")).toBeTruthy();
  });

  it("keeps upload disabled until a photo is selected, and again after removal", async () => {
    setup();
    await screen.findByText(/Smith\s+Bert/);
    expect(submit().disabled).toBe(true);
    fireEvent.click(screen.getByText("select"));
    await waitFor(() => expect(submit().disabled).toBe(false));
    fireEvent.click(screen.getByText("remove"));
    await waitFor(() => expect(submit().disabled).toBe(true));
  });

  it("disables upload on an image error and clears it on the next selection", async () => {
    setup();
    await screen.findByText(/Smith\s+Bert/);
    fireEvent.click(screen.getByText("select"));
    fireEvent.click(screen.getByText("fail"));
    expect(await screen.findByText("too big")).toBeTruthy();
    expect(submit().disabled).toBe(true);
    fireEvent.click(screen.getByText("select"));
    await waitFor(() => expect(screen.queryByText("too big")).toBeNull());
    expect(submit().disabled).toBe(false);
  });

  it("uploads the photo and reports success", async () => {
    const { service, onSubmitted } = setup();
    await screen.findByText(/Smith\s+Bert/);
    fireEvent.click(screen.getByText("select"));
    await act(async () => {
      fireEvent.click(submit());
    });
    expect(service.updateWithForm).toHaveBeenCalledTimes(1);
    const [uuid, form] = service.updateWithForm.mock.calls[0];
    expect(uuid).toBe("u1");
    expect((form as FormData).has("registration_photo")).toBe(true);
    expect(onSubmitted).toHaveBeenCalled();
  });

  it("shows the error and does not report success when upload fails", async () => {
    const { onSubmitted } = setup({
      updateWithForm: jest.fn().mockRejectedValue(new Error("upload failed")),
    });
    await screen.findByText(/Smith\s+Bert/);
    fireEvent.click(screen.getByText("select"));
    await act(async () => {
      fireEvent.click(submit());
    });
    expect(screen.getByText("upload failed")).toBeTruthy();
    expect(onSubmitted).not.toHaveBeenCalled();
  });

  it("does not upload when the profile never loaded", async () => {
    const { service, onSubmitted } = setup({
      getProfile: jest.fn().mockResolvedValue(null),
    });
    await waitFor(() => expect(service.getProfile).toHaveBeenCalled());
    fireEvent.click(screen.getByText("select"));
    await act(async () => {
      fireEvent.click(submit());
    });
    expect(service.updateWithForm).not.toHaveBeenCalled();
    expect(onSubmitted).not.toHaveBeenCalled();
  });
});
