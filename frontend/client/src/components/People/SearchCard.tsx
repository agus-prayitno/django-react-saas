import { Component } from "react";
import { Button } from "react-bootstrap";

import style from "../Profile/ProfileCard.module.scss";
import {
  IPropsType as ISearchCardPropsType,
  withSearchCard,
} from "../Search/SearchCard";

interface IPropsType extends ISearchCardPropsType {
  disabled?: boolean;
  cancelable?: boolean;
  onInvite: (id: number, event: any) => void;
  onCancel: (id: number, event: any) => void;
}

class PeopleSearchCard extends Component<IPropsType> {
  onCancel = (event: React.MouseEvent) => {
    this.props.onCancel(this.props.profile.id, event);
  };

  onInvite = (event: React.MouseEvent) => {
    this.props.onInvite(this.props.profile.id, event);
  };

  render() {
    const cancelable = !this.props.disabled && this.props.cancelable;

    return (
      <div className={style.primaryActions}>
        <Button
          variant="primary"
          disabled={this.props.disabled}
          onClick={cancelable ? this.onCancel : this.onInvite}
        >
          {cancelable
            ? window.gettext("REQUEST_CANCEL")
            : this.props.disabled
              ? window.gettext("REQUEST_SENT")
              : window.gettext("Invite")}
        </Button>
      </div>
    );
  }
}

export const SearchCard = withSearchCard(PeopleSearchCard);
