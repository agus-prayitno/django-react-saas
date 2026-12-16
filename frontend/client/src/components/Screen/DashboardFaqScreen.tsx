import { RouteComponentProps } from "react-router-dom";
import { RouteComponentPropsType } from "_common/utils/RouteUtils";
import { DashboardFaq } from "../Faq/Faq";
import { NavigationBar } from "../Screen/NavigationBar";

export const DashboardFaqScreenNavbar = (props: RouteComponentProps) => (
  <NavigationBar
    {...props}
    mobileBack={true}
    desktopBack={false}
    title={window.gettext("Dashboard FAQ")}
  />
);

export function DashboardFaqScreen(
  props: RouteComponentPropsType<{}, {}>,
): JSX.Element {
  return <DashboardFaq />;
}
