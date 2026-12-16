import { RouteComponentProps } from "react-router-dom";
import { inject, observer } from "mobx-react";
import { UserStore } from "_common/stores/UserStore";
import { ViewStore } from "_common/stores/ViewStore";
import PeopleList from "../People/PeopleList";
import { RouteComponentPropsType } from "_common/utils/RouteUtils";
import { NavigationBar } from "../Screen/NavigationBar";

export const PeopleListScreenNavbar = (props: RouteComponentProps) => (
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
          onRejectInvite={(id) => void props.userStore.rejectInvite(id)}
          onResendInvite={(id) => void props.userStore.resendInvite(id)}
          onAcceptInvite={(id) => void props.userStore.acceptInvite(id)}
          loadProfile={() => void props.userStore.loadProfile()}
        />
      );
    },
  ),
);
