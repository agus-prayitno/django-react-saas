import { Component } from "react";
import { Image as BootstrapImage } from "react-bootstrap";
import { observer } from "mobx-react";
import { observable, runInAction } from "mobx";
import FontAwesomeIcon from "_common/components/FontAwesomeIcon";

@observer
export default class Image extends Component<
  { image: File; removeImage: () => void; imageClass: string },
  {}
> {
  // This is the URI which we pass to the image tag's src attribute
  imageURI = observable.box<string>("");

  render() {
    const reader = new FileReader();

    reader.onload = (event: ProgressEvent) => {
      runInAction(() => {
        this.imageURI.set(event.target ? (event.target as any).result : "");
      });
    };

    reader.readAsDataURL(this.props.image);

    return (
      <div className="fadein">
        <div onClick={this.props.removeImage} className="delete">
          <FontAwesomeIcon icon="fa-times-circle" />
        </div>
        <BootstrapImage
          src={this.imageURI.get() || undefined}
          alt={this.props.image.name}
          fluid={true}
          className={this.props.imageClass}
        />
      </div>
    );
  }
}
