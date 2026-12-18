import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import ImageUpload from "../image-upload/ImageUpload";

const jpeg = (
  build: (view: DataView) => void,
  size = 60,
  type = "image/jpeg",
) => {
  const buffer = new ArrayBuffer(size);
  build(new DataView(buffer));
  return new File([buffer], "photo.jpg", { type });
};

const exif = (orientation: number) =>
  jpeg((v) => {
    v.setUint16(0, 0xffd8);
    v.setUint16(2, 0xffe1);
    v.setUint16(4, 40);
    v.setUint32(6, 0x45786966);
    v.setUint16(12, 0x4949);
    v.setUint32(16, 8, true);
    v.setUint16(20, 1, true);
    v.setUint16(22, 0x0112, true);
    v.setUint16(30, orientation, true);
  });

const mount = () => {
  const onError = jest.fn();
  const onImageSelected = jest.fn();
  const view = render(
    <ImageUpload onError={onError} onImageSelected={onImageSelected} />,
  );
  const pick = (file: File) =>
    fireEvent.change(view.container.querySelector("input[type=file]")!, {
      target: { files: [file] },
    });
  return { onError, onImageSelected, pick, view };
};

describe("admin ImageUpload", () => {
  it.each([8, 3, 6, 1])(
    "accepts a jpeg with exif orientation %s",
    async (orientation) => {
      const { pick, onImageSelected, onError } = mount();
      pick(exif(orientation));
      await waitFor(() => expect(onImageSelected).toHaveBeenCalled());
      expect(onError).not.toHaveBeenCalled();
      expect(
        (onImageSelected.mock.calls[0][0] as FormData).get(
          "registration_photo",
        ),
      ).toBeTruthy();
      expect(await screen.findByAltText("photo.jpg")).toBeTruthy();
    },
  );

  it("accepts a jpeg with no exif data and a png", async () => {
    const plain = jpeg((v) => {
      v.setUint16(0, 0xffd8);
      v.setUint16(2, 0xffe0);
      v.setUint16(4, 16);
      v.setUint16(6, 0x4a46);
      v.setUint16(22, 0x0000);
    });
    const a = mount();
    a.pick(plain);
    await waitFor(() => expect(a.onImageSelected).toHaveBeenCalled());
    a.view.unmount();
    const b = mount();
    b.pick(jpeg((v) => v.setUint16(0, 0x8950), 60, "image/png"));
    await waitFor(() => expect(b.onImageSelected).toHaveBeenCalled());
  });

  it("copes with exif blocks it does not understand", async () => {
    const tiny = jpeg((v) => {
      v.setUint16(0, 0xffd8);
      v.setUint16(2, 0xffe1);
      v.setUint16(4, 4);
    });
    const notExif = jpeg((v) => {
      v.setUint16(0, 0xffd8);
      v.setUint16(2, 0xffe1);
      v.setUint16(4, 40);
      v.setUint32(6, 0x12345678);
    });
    const brokenMarker = jpeg((v) => {
      v.setUint16(0, 0xffd8);
      v.setUint16(2, 0x1234);
      v.setUint16(4, 40);
    });
    for (const file of [tiny, notExif, brokenMarker]) {
      const { pick, onImageSelected, view } = mount();
      pick(file);
      await waitFor(() => expect(onImageSelected).toHaveBeenCalled());
      view.unmount();
    }
  });

  it("ignores a change event that carries no file", async () => {
    const { onError, onImageSelected, view } = mount();
    const input = view.container.querySelector("input[type=file]")!;
    fireEvent.change(input, { target: { files: [] } });
    fireEvent.change(input, { target: { files: null } });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(onImageSelected).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
    expect(view.container.querySelector("input[type=file]")).toBeTruthy();
  });

  it("rejects anything that is not a jpeg or png and clears the choice", async () => {
    const { pick, onError, onImageSelected, view } = mount();
    pick(new File(["x"], "doc.pdf", { type: "application/pdf" }));
    await waitFor(() => expect(onError).toHaveBeenCalled());
    expect(onError.mock.calls[0][0].message).toBe(
      "ERROR.PHOTO_MUST_BE_JPEG_OR_PNG",
    );
    expect(onImageSelected).not.toHaveBeenCalled();
    expect(view.container.querySelector("input[type=file]")).toBeTruthy();
  });

  it("reports images over 5 MB", async () => {
    const { pick, onError } = mount();
    const big = exif(1);
    Object.defineProperty(big, "size", { value: 6 * 1024 * 1024 });
    pick(big);
    await waitFor(() => expect(onError).toHaveBeenCalled());
    expect(onError.mock.calls[0][0].message).toBe(
      "The file must not be bigger than 5 MB",
    );
  });

  it("lets the user remove the chosen image", async () => {
    const { pick, view } = mount();
    pick(exif(1));
    await screen.findByAltText("photo.jpg");
    fireEvent.click(view.container.querySelector(".delete")!);
    expect(view.container.querySelector("input[type=file]")).toBeTruthy();
  });
});
