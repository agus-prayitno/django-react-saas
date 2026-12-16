import { RouteComponentProps } from "react-router-dom";
import { inject, observer } from "mobx-react";
import { UserStore } from "_common/stores/UserStore";
import UserProfileEdit from "../Profile/UserProfileEdit";
import { RouteComponentPropsType } from "_common/utils/RouteUtils";
import { ITranslationService } from "_common/services/TranslationService";
import { NavigationBar } from "./NavigationBar";

export const ProfileEditScreenNavbar = (props: RouteComponentProps) => (
  <NavigationBar
    {...props}
    mobileBack={true}
    desktopBack={false}
    title={window.gettext("EDIT_PROFILE")}
  />
);

export const ProfileEditScreen = inject(
  "userStore",
  "language",
)(
  observer(
    (
      props: RouteComponentPropsType<{}, {}> & {
        userStore: UserStore;
        language: ITranslationService;
      },
    ): JSX.Element => {
      return (
        <UserProfileEdit
          profile={props.userStore.profile!.profile}
          // tslint:disable-next-line: jsx-no-lambda
          onSubmitted={() =>
            void props.language.refreshLanguage().then(() => {
              void props.userStore.loadProfile();
              props.history.push("/home");
            })
          }
        />
      );
    },
  ),
);
