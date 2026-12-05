import { RouteComponentPropsType } from "_common/utils/RouteUtils";
import { NotFound } from "_common/components/ErrorPages/NotFound";
import { NavigationBar } from "../Screen/NavigationBar";

export const NotFoundScreenNavbar = (props) => (
  <NavigationBar
    {...props}
    mobileBack={true}
    desktopBack={false}
    title={window.gettext("NOT_FOUND")}
  />
);

export function NotFoundScreen(
  props: RouteComponentPropsType<{}, {}>,
): JSX.Element {
  return <NotFound />;
}
