import { RouteComponentProps } from "react-router-dom";
import { inject, observer } from "mobx-react";
import { RouteComponentPropsType } from "_common/utils/RouteUtils";
import { UserStore } from "_common/stores/UserStore";
import UserProfilePhoto from "../Profile/UserProfilePhoto";
import { NavigationBar } from "./NavigationBar";

export const ProfilePhotoScreenNavbar = (props: RouteComponentProps) => (
  <NavigationBar
    {...props}
    mobileBack={true}
    desktopBack={true}
    title={window.gettext("UPLOAD_PROFILE_PHOTO")}
  />
);

export const ProfilePhotoScreen = inject("userStore")(
  observer(
    (
      props: RouteComponentPropsType<{}, {}> & {
        userStore: UserStore;
      },
    ): JSX.Element => {
      const onSubmit = (): void => {
        props.history.goBack();
        void props.userStore.loadProfile();
      };
      return <UserProfilePhoto onSubmitted={onSubmit} />;
    },
  ),
);
