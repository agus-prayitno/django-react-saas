import { Component } from "react";
import { observer } from "mobx-react";
import { makeObservable, observable, action } from "mobx";
import Input from "./Input";
import Image from "./Image";

interface ImageUploadProperty {
  onError: (e: Error) => void;
  onImageSelected: (formData: FormData) => void;
  onImageRemoved: () => void;
}

type ImageUploadState = {};

@observer
export default class ImageUpload extends Component<
  ImageUploadProperty,
  ImageUploadState
> {
  // The image file in binary format which can be passed to the FormData
  image = observable.box<File | any>(undefined);

  allowableExtension: string[] = ["gif", "png", "jpg", "jpeg", "heic"];

  constructor(props: ImageUploadProperty) {
    super(props);
    makeObservable(this);
  }

  getFileExtension = (filename: string): string => {
    let fileExtension: string = "";
    if (filename.lastIndexOf(".") > 0) {
      fileExtension = filename.substring(
        filename.lastIndexOf(".") + 1,
        filename.length,
      );
    }
    return fileExtension;
  };

  @action
  removeImage = () => {
    this.image.set(undefined);
    this.props.onImageRemoved();
  };

  @action
  onFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const filename: string = e.target.files![0].name;
    if (
      this.allowableExtension.includes(
        this.getFileExtension(filename).toLowerCase(),
      ) === false
    ) {
      this.props.onError(
        new Error(window.gettext("The selected file is not an image file.")),
      );
      // to avoid user uploading huge file into client browser
      return;
    }

    this.image.set(Array.from(e.target.files!)[0] as File);

    const file: File = await this.image.get();

    const fileSize = file.size / 1024 / 1024;
    if (fileSize > 5) {
      this.props.onError(
        new Error(window.gettext("The file must not be bigger than 5 MB")),
      );
      // to avoid client browser from holding huge file
      return;
    }

    const formData = new FormData();
    formData.append("registration_photo", file, file.name);

    this.props.onImageSelected(formData);
  };

  render() {
    const content = () => {
      switch (true) {
        case !!this.image.get():
          return (
            <Image image={this.image.get()} removeImage={this.removeImage} />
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
}
