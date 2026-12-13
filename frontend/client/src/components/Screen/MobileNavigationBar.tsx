import React from "react";
import { inject, observer } from "mobx-react";
import { ViewStore } from "_common/stores/ViewStore";
import { Navbar, Button, NavDropdown } from "react-bootstrap";
import SafeAnchor from "react-bootstrap/SafeAnchor";

import FontAwesomeIcon from "_common/components/FontAwesomeIcon";

import style from "./NavigationBar.module.scss";

export interface IPropsType {
  isDesktop?: boolean;
  titleText: string;
  goBack?: () => void;
  logout: () => void;
  resetPassword?: () => void;
  editProfile: () => void;
  viewDashboard?: () => void;
  faq?: () => void;
  dashboardFaq?: () => void;
  viewStore?: ViewStore;
}

export const MobileNavigationBar: React.FC<IPropsType> = inject("viewStore")(
  observer((props) => {
    return (
      <Navbar className={`${style["navigation-bar"]}`}>
        <div>
          <BackHamburger
            goBack={props.goBack}
            toggleMenu={props.viewStore!.onToggleSidebar}
          />
        </div>
        <div className={style.titleText}>{props.titleText}</div>
        <div className="d-flex">
          {props.viewDashboard && (
            <NavigationButton
              icon="fa-chart-bar"
              onClick={props.viewDashboard}
            />
          )}
          {/* NOTE: title actually accepts ReactNode! */}
          {/* see react-bootstrap/react-bootstrap#928 */}
          <NavDropdown
            id="nav-set-btn"
            className={`${style["dropdown-btn"]}`}
            title={FakeTitle()}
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
	      TODO: Should be shown when there is sufficient text later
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
        </div>
      </Navbar>
    );
  }),
);

interface IButtonPropsType {
  icon: string;
  onClick?: () => void;
}

function NavigationButton(props: IButtonPropsType): JSX.Element {
  return (
    <Button
      className={`${style["navigation-btn"]}`}
      variant="link"
      onClick={props.onClick}
    >
      <FontAwesomeIcon icon={props.icon} />
    </Button>
  );
}

interface IBackButtonPropsType {
  goBack?: () => void;
  toggleMenu?: () => void;
}

function BackHamburger(props: IBackButtonPropsType): JSX.Element {
  if (props.goBack) {
    return <BackButton goBack={props.goBack} />;
  }
  return <NavigationButton icon="fa-bars" onClick={props.toggleMenu} />;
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
