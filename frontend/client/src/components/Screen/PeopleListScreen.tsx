import { inject, observer } from "mobx-react";
import { UserStore } from "_common/stores/UserStore";
import { ViewStore } from "_common/stores/ViewStore";
import PeopleList from "../People/PeopleList";
import { RouteComponentPropsType } from "_common/utils/RouteUtils";
import { NavigationBar } from "../Screen/NavigationBar";

export const PeopleListScreenNavbar = (props) => (
  <NavigationBar
    {...props}
    mobileBack={false}
    desktopBack={false}
    title={window.gettext("HOME")}
  />
);

export const PeopleListScreen = inject(
  "userStore",
  "viewStore",
)(
  observer(
    (
      props: RouteComponentPropsType<{}, {}> & {
        userStore: UserStore;
        viewStore: ViewStore;
      },
    ) => {
      return (
        <PeopleList
          {...props}
          isDesktop={props.viewStore.desktop}
          profile={props.userStore.userProfile!}
          onRejectInvite={props.userStore.rejectInvite}
          onResendInvite={props.userStore.resendInvite}
          onAcceptInvite={props.userStore.acceptInvite}
          loadProfile={props.userStore.loadProfile}
        />
      );
    },
  ),
);
