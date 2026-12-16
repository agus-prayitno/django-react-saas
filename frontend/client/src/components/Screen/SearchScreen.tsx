import { RouteComponentProps } from "react-router-dom";
import { RouteComponentPropsType } from "_common/utils/RouteUtils";
import { Search } from "../People/Search";
import { UserStore } from "_common/stores/UserStore";
import { inject, observer } from "mobx-react";
import { NavigationBar } from "../Screen/NavigationBar";

export const SearchScreenNavbar = (props: RouteComponentProps) => (
  <NavigationBar
    {...props}
    mobileBack={true}
    desktopBack={false}
    title={window.gettext("SEARCH")}
  />
);

export const SearchScreen = inject("userStore")(
  observer(
    (
      props: RouteComponentPropsType<{}, {}> & { userStore: UserStore },
    ): JSX.Element => {
      const params = new URLSearchParams(props.location.search);
      const isManager = params.get("manager") === "true";
      return (
        <Search addingManager={isManager} relations={props.userStore.profile} />
      );
    },
  ),
);
