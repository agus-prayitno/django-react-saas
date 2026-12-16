import React from "react";
import { RouteComponentProps } from "react-router-dom";
import { inject, observer } from "mobx-react";
import { MobileNavigationBar } from "./MobileNavigationBar";
import { DesktopNavigationBar } from "./DesktopNavigationBar";
import Services from "_common/services/Services";
import { UserStore } from "_common/stores/UserStore";
import { ViewStore } from "_common/stores/ViewStore";

@inject("service", "userStore", "viewStore")
@observer
export class NavigationBar extends React.Component<
  RouteComponentProps & {
    service?: Services;
    userStore?: UserStore;
    viewStore?: ViewStore;

    mobileBack: boolean;
    desktopBack: boolean;
    title: string;
    /* TODO: Potentially, we could add a string/callback to this component, and we could get rid
     * of the code in onBack. This would make us have more granular control over the back-button
     * behaviour. */
  }
> {
  /**
   * Event handler for when the user clicks faq
   */
  onFaq = () => {
    this.props.history.replace("/faq");
  };
  /**
   * Event handler for when the user clicks dashboard faq
   */
  onDashboardFaq = () => {
    this.props.history.replace("/dashboard_faq");
  };
  /**
   * Event handler for when the user clicks reset password
   */
  onResetPassword = () => {
    this.props.history.push("/reset");
  };
  /**
   * Event handler for when the user decides to logout
   */
  onLogout = () => {
    this.props.userStore!.logout();
    void this.props.service!.language.refreshLanguage();
  };
  /**
   * Event handler for when the user decides to go back
   */
  onBack = async () => {
    // The routing for the back button is, unfortunately, complicated.
    //
    // Before, we naively called this.props.history.goBack().  But this fails if someone, for example
    // copy-pastes a URL into a new browser window, or clicks a link from an email, or performs some other
    // action such that there is no back history.
    //
    // So, we do something a bit more complicated with the back button.
    if (this.props.history.location.pathname.match(/\/session\/(.*)\/view\//)) {
      // In this case, we are clicking the back button from the session details scren.
      let backUrl;
      // In case of the desktop, the back button from the session view should take the user
      // back to the main session screen (no /list at the end.)
      if (this.props.viewStore!.desktop) {
        backUrl = this.props.history.location.pathname.replace(
          /\/view\/.*/,
          "",
        );
      }
      // But, in the case of mobile, instead we want to take the user back to the session list.
      // (with /list at the end.)
      else {
        backUrl = this.props.history.location.pathname.replace(
          /\/view\/.*/,
          "/list",
        );
      }
      this.props.history.push(backUrl);
    } else if (
      this.props.history.location.pathname.match(/\/session\/([-a-zA-Z0-9]*)/)
    ) {
      // If the user is clicking back instead from the main session page or session list page,
      // we do something a bit complicated again....
      // We get the UUID from the pathname (I didn't know of a better way to do it.)
      const uuid = this.props.history.location.pathname
        .replace(/.*\/session\/(.*)/, "$1")
        .replace(/(.*)\/(.*)/, "$1");
      // We see if the profile is loaded or not.
      if (this.props.userStore!.profiles.get(uuid) === undefined) {
        // No, so we load it.  (Otherwise we can't determine if they are the manager or subordinate.)
        await this.props.userStore!.loadUserProfile(uuid);
      }
      if (
        !this.props.userStore!.profiles.get(uuid) ||
        this.props.userStore!.isManager(uuid)
      ) {
        // If the profile is _still_ undefined (e.g. a bad uuid), OR they are the manager,
        // we just send them back to the home page.
        this.props.history.push("/home/");
      } else {
        // Otherwise we send them back to the subordinate tab.
        this.props.history.push("/home/?view=subordinates");
      }
    }
    // None of the above apply, so instead we go back to home.
    // It mostly makes sense or at least isn't obviously a bad place to go.
    else {
      this.props.history.push("/home/");
    }
  };
  /**
   * Event handler for when the user decides to edit profile
   */
  onEditProfile = () => {
    this.props.history.push("/profile/edit");
  };
  /**
   * Event handler for when the user decides to view dashboard
   */
  viewDashboard = () => {
    this.props.history.push("/dashboard");
  };

  canViewDashboard() {
    return this.props.userStore!.userProfile &&
      this.props.userStore!.userProfile.profile.dashboard_user
      ? this.viewDashboard
      : undefined;
  }

  renderNavBar(back: boolean, titleText: string): JSX.Element {
    const goBack = back ? () => void this.onBack() : undefined;
    return (
      <MobileNavigationBar
        isDesktop={this.props.viewStore!.desktop}
        editProfile={this.onEditProfile}
        goBack={goBack}
        resetPassword={this.onResetPassword}
        faq={this.onFaq}
        dashboardFaq={this.onDashboardFaq}
        logout={this.onLogout}
        titleText={titleText}
        viewDashboard={this.canViewDashboard()}
      />
    );
  }

  renderDesktopNavBar(back: boolean, title: string): JSX.Element {
    const goBack = back ? () => void this.onBack() : undefined;
    return (
      <DesktopNavigationBar
        goBack={goBack}
        editProfile={this.onEditProfile}
        resetPassword={this.onResetPassword}
        faq={this.onFaq}
        dashboardFaq={this.onDashboardFaq}
        logout={this.onLogout}
        titleText={title}
        viewDashboard={this.canViewDashboard()}
        currentLocation={this.props.location.pathname}
      />
    );
  }

  render() {
    return this.props.viewStore!.desktop
      ? this.renderDesktopNavBar(this.props.desktopBack, this.props.title)
      : this.renderNavBar(this.props.mobileBack, this.props.title);
  }
}
