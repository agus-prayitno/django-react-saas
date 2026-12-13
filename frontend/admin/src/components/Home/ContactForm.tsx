import { Component } from "react";
import { inject, observer } from "mobx-react";
import { makeObservable, observable, action, runInAction } from "mobx";
import ContactFormTemplate from "./contact-form/ContactFormTemplate";
import ContactFormSuccess from "./contact-form/ContactFormSuccess";
import { ROUTES } from "_common/Routes";
import { IUserService } from "_common/services/UserService";
import { ISessionService } from "_common/services/SessionService";

export interface IContactFormProperties {
  session: ISessionService;
  user: IUserService;
}

@inject("user", "session")
@observer
export default class ContactForm extends Component<
  IContactFormProperties,
  any
> {
  @observable contactContent = "";
  @observable userStatusLoaded = false;
  @observable isWaitingForResponse: boolean = false;
  @observable inquirySent: boolean = false;
  @observable responseMessage: any = undefined;

  constructor(props) {
    super(props);
    makeObservable(this);
  }

  async componentDidMount() {
    this.userStatusLoaded = true;
  }

  @action
  setContactContent = (e) => {
    this.contactContent = e.currentTarget.value;
  };

  @action
  onSubmit = async (event) => {
    event.preventDefault();
    this.isWaitingForResponse = true;

    const data = {
      contactContent: this.contactContent,
    };
    try {
      const response = await this.props.session.post(ROUTES.SEND_CONTACT, data);
      const json = await response.json();
      this.responseMessage = json.detail;
      runInAction(() => {
        this.isWaitingForResponse = false;
        this.inquirySent = true;
      });
    } catch (error: any) {
      runInAction(() => {
        this.isWaitingForResponse = false;
      });
    }
  };

  render() {
    if (this.inquirySent) {
      return <ContactFormSuccess />;
    } else {
      return (
        <ContactFormTemplate
          onSubmit={this.onSubmit}
          setContactContent={this.setContactContent}
          contactContent={this.contactContent}
          isWaitingForResponse={this.isWaitingForResponse}
        />
      );
    }
  }
}
