import { Component } from "react";
import { observer } from "mobx-react";
import { makeObservable, observable, action, runInAction } from "mobx";
import Input from "./Input";
import Image from "./Image";
import { rotate90, rotate180, rotate270 } from "./ImageUpload.module.scss";

interface ImageUploadProperty {
  onError: (e: Error) => void;
  onImageSelected: (formData: FormData) => void;
}

type ImageUploadState = {};

const DEGREE_270: number = 8;
const DEGREE_180: number = 3;
const DEGREE_090: number = 6;
const KILO: number = 1024;
const MAX_FILE_SIZE_IN_MB: number = 5;
const NOT_JPEG: number = -2;
const NOT_DEFINED: number = -1;
const CHECK_SOI_MARKER: number = 0xffd8;
const CHECK_EXIF_ASCII_STRING: number = 0x45786966;
const CHECK_LITTLE_ENDIAN: number = 0x4949;
const ORIENTATION_TAG: number = 0x0112;

@observer
export default class ImageUpload extends Component<
  ImageUploadProperty,
  ImageUploadState
> {
  // The image file in binary format which can be passed to the FormData
  @observable image = observable.box<File | any>(undefined);
  @observable rotation = "";

  @action
  removeImage = () => {
    this.image.set(undefined);
  };

  @action
  onFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (!selected) return;
    this.image.set(selected);

    const file = (await this.image.get()) as File;

    if (file.type !== "image/jpeg" && file.type !== "image/png") {
      this.props.onError(
        new Error(window.gettext("ERROR.PHOTO_MUST_BE_JPEG_OR_PNG")),
      );
      this.removeImage();
      return;
    }

    this.getOrientation(file, (orientation: number) => {
      switch (orientation) {
        case DEGREE_270: {
          runInAction(() => {
            this.rotation = rotate270;
          });
          break;
        }
        case DEGREE_180: {
          runInAction(() => {
            this.rotation = rotate180;
          });
          break;
        }
        case DEGREE_090: {
          runInAction(() => {
            this.rotation = rotate90;
          });
          break;
        }
        default: {
          runInAction(() => {
            this.rotation = "";
          });
          break;
        }
      }
    });

    const fileSize = file.size / KILO / KILO;
    if (fileSize > MAX_FILE_SIZE_IN_MB) {
      this.props.onError(
        new Error(window.gettext("The file must not be bigger than 5 MB")),
      );
    }

    const formData = new FormData();
    formData.append("registration_photo", file, file.name);

    this.props.onImageSelected(formData);
  };

  // Code from https://stackoverflow.com/questions/7584794/accessing-jpeg-exif-rotation-data-in-javascript-on-the-client-side
  getOrientation = (file: File, callback: (orientation: number) => void) => {
    const reader = new FileReader();
    reader.onload = (e: any) => {
      const view = new DataView(e.target.result);
      if (view.getUint16(0, false) !== CHECK_SOI_MARKER) {
        return callback(NOT_JPEG);
      }
      const length = view.byteLength;
      let offset = 2;
      while (offset < length) {
        if (view.getUint16(offset + 2, false) <= 8) {
          return callback(NOT_DEFINED);
        }
        const marker = view.getUint16(offset, false);
        offset += 2;
        if (marker === 0xffe1) {
          if (
            view.getUint32((offset += 2), false) !== CHECK_EXIF_ASCII_STRING
          ) {
            return callback(NOT_DEFINED);
          }

          const little =
            view.getUint16((offset += 6), false) === CHECK_LITTLE_ENDIAN;
          offset += view.getUint32(offset + 4, little);
          const tags = view.getUint16(offset, little);
          offset += 2;
          for (let i = 0; i < tags; i++) {
            if (view.getUint16(offset + i * 12, little) === ORIENTATION_TAG) {
              return callback(view.getUint16(offset + i * 12 + 8, little));
            }
          }
          // tslint:disable:no-bitwise
        } else if ((marker & 0xff00) !== 0xff00) {
          break;
        } else {
          offset += view.getUint16(offset, false);
        }
      }
      return callback(NOT_DEFINED);
    };
    reader.readAsArrayBuffer(file);
  };

  render() {
    const content = () => {
      switch (true) {
        case !!this.image.get():
          return (
            <Image
              image={this.image.get()}
              removeImage={this.removeImage}
              imageClass={this.rotation}
            />
          );
        default:
          return <Input onChange={(e) => void this.onFileSelected(e)} />;
      }
    };

    return (
      <div>
        <div className="buttons">{content()}</div>
      </div>
    );
  }
  constructor(...args: any[]) {
    super(args[0]);
    makeObservable(this);
  }
}
