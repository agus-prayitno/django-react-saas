import { RouteComponentProps } from "react-router-dom";
import { RouteComponentPropsType } from "_common/utils/RouteUtils";
import { GenericFaq } from "../Faq/Faq";
import { NavigationBar } from "./NavigationBar";

export const FaqScreenNavbar = (props: RouteComponentProps) => (
  <NavigationBar
    {...props}
    mobileBack={true}
    desktopBack={false}
    title={window.gettext("FAQ")}
  />
);

export function FaqScreen(props: RouteComponentPropsType<{}, {}>): JSX.Element {
  return <GenericFaq />;
}
