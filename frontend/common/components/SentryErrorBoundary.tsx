import * as Sentry from "@sentry/browser";
import { Component, PropsWithChildren } from "react";
import { observer } from "mobx-react";
import { UserStore } from "_common/stores/UserStore";

/**
 * Component for wrapping error dialog and sending exceptions to Sentry.
 */
@observer
export class SentryErrorBoundary extends Component<
  PropsWithChildren<{
    userStore: UserStore;
  }>,
  any
> {
  constructor(props: any) {
    super(props);
    this.state = { error: null };
  }

  componentDidCatch(error: any, errorInfo: any) {
    this.setState({ error });

    Sentry.withScope((scope) => {
      Object.keys(errorInfo).forEach((key) => {
        scope.setExtra(key, errorInfo[key]);
      });
      Sentry.captureException(error);
    });

    // BUG 1162: User not able to use the app after error occurs because of local storage.
    this.props.userStore.logout();
  }

  /**
   * Shows the Sentry default dialog.
   */
  showReportDialog = () => {
    Sentry.showReportDialog();
  };

  render() {
    if (this.state.error) {
      return <a onClick={this.showReportDialog}>Report feedback</a>;
    } else {
      return this.props.children;
    }
  }
}
