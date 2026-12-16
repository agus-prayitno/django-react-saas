import { RouteComponentProps } from "react-router-dom";
import { RouteComponentPropsType } from "_common/utils/RouteUtils";
import { UserProfileDetail } from "../Profile/UserProfileDetail";
import { NavigationBar } from "./NavigationBar";

export const ProfileViewScreenNavbar = (props: RouteComponentProps) => (
  <NavigationBar
    {...props}
    mobileBack={true}
    desktopBack={false}
    title={window.gettext("VIEW_PROFILE")}
  />
);

export function ProfileViewScreen(
  props: RouteComponentPropsType<
    {
      uuid: string;
    },
    {}
  >,
) {
  const uuid = props.match.params.uuid;

  return <UserProfileDetail uuid={uuid} />;
}
