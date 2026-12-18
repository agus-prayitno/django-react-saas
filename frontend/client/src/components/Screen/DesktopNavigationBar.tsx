import { Navbar, Button, NavDropdown, NavItem } from "react-bootstrap";
import SafeAnchor from "react-bootstrap/SafeAnchor";
import { Tooltip } from "_common/components/Tooltip";

import FontAwesomeIcon from "_common/components/FontAwesomeIcon";

import styles from "./NavigationBar.module.scss";
import { NavLink } from "react-router-dom";

// Vite keeps the dashed class names; the .d.ts can only list camelCase ones, so add
// the dashed ones used here. Any other name is still checked against the .d.ts.
const style: typeof styles &
  Record<"navigation-bar" | "dropdown-btn" | "back-btn", string> =
  styles as any;

interface IPropsType {
  isDesktop?: boolean;
  goBack?: () => void;
  logout: () => void;
  resetPassword?: () => void;
  editProfile: () => void;
  viewDashboard?: () => void;
  faq?: () => void;
  dashboardFaq?: () => void;
  titleText?: string;
  currentLocation: string;
}

export function DesktopNavigationBar(props: IPropsType): JSX.Element {
  return (
    <Navbar
      className={`${style["navigation-bar"]}`}
      data-testid="signed-in-marker"
    >
      <div className="flex-shrink-1 mx-4">
        <BackLogo goBack={props.goBack} />
      </div>
      {props.goBack === undefined && (
        <div className={`flex-shrink-1 d-flex h-100`}>
          <NavLink
            activeClassName={style.active}
            className={style.navItem}
            to="/home"
          >
            {window.gettext("Home")}
          </NavLink>
          {props.viewDashboard && (
            <NavLink
              activeClassName={style.active}
              className={style.navItem}
              to="/dashboard"
            >
              {window.gettext("Dashboard")}
            </NavLink>
          )}
          {props.currentLocation !== "/home" &&
            props.currentLocation !== "/dashboard" && (
              <NavItem className={`${style.navItem} ${style.active}`}>
                {props.titleText}
              </NavItem>
            )}
        </div>
      )}
      <div className="flex-grow-1 text-center" />
      <div className="flex-shrink-1 d-flex">
        <Tooltip
          id="toolip-settings"
          placement="left"
          text={window.gettext("TOOLTIP.SETTINGS")}
        >
          {/* NOTE: title actually accepts ReactNode! */}
          {/* see react-bootstrap/react-bootstrap#928 */}
          <NavDropdown
            id="nav-set-btn"
            className={`${style["dropdown-btn"]}`}
            title={FakeTitle()}
            alignRight={true}
          >
            <NavDropdown.Item as={SafeAnchor} onClick={props.editProfile}>
              <FontAwesomeIcon icon="fa-user-circle" />{" "}
              {window.gettext("PROFILE_EDIT")}
            </NavDropdown.Item>
            <NavDropdown.Item as={SafeAnchor} onClick={props.resetPassword}>
              <FontAwesomeIcon icon="fa-sync" />{" "}
              {window.gettext("RESET_YOUR_PASSWORD")}
            </NavDropdown.Item>
            <NavDropdown.Item as={SafeAnchor} onClick={props.faq}>
              <FontAwesomeIcon icon="fa-info-circle" /> {window.gettext("FAQ")}
            </NavDropdown.Item>
            {/*
	    TODO: Show when we have sufficient text
	    props.viewDashboard && (
	      <NavDropdown.Item onClick={props.dashboardFaq}>
		<FontAwesomeIcon icon="fa-info-circle" />{" "}
		{window.gettext("Dashboard FAQ")}
	      </NavDropdown.Item>
	    )*/}
            <NavDropdown.Item as={SafeAnchor} onClick={props.logout}>
              <FontAwesomeIcon icon="fa-sign-out-alt" />{" "}
              {window.gettext("LOGOUT")}
            </NavDropdown.Item>
          </NavDropdown>
        </Tooltip>
      </div>
    </Navbar>
  );
}

interface IBackButtonPropsType {
  goBack?: () => void;
  toggleMenu?: () => void;
}

function BackLogo(props: IBackButtonPropsType): JSX.Element {
  if (props.goBack) {
    return <BackButton goBack={props.goBack} />;
  }
  return <strong style={{ lineHeight: "40px" }}>Team Sessions Demo</strong>;
}

export function BackButton(props: IBackButtonPropsType): JSX.Element {
  return (
    <Button
      className={`${style["back-btn"]}`}
      variant="link"
      onClick={props.goBack}
    >
      <FontAwesomeIcon icon="fa-angle-left" />
      {window.gettext("BACK")}
    </Button>
  );
}

function FakeTitle(): string {
  return (<FontAwesomeIcon icon="fa-cog" />) as any as string;
}
