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
  @observable isWaitingForResponse: boolean = false;
  @observable inquirySent: boolean = false;

  constructor(props: IContactFormProperties) {
    super(props);
    makeObservable(this);
  }

  @action
  setContactContent = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    this.contactContent = e.currentTarget.value;
  };

  @action
  onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    this.isWaitingForResponse = true;

    const data = {
      contactContent: this.contactContent,
    };
    try {
      const response = await this.props.session.post(ROUTES.SEND_CONTACT, data);
      // Parse the body on purpose: a non JSON reply must land in the catch below.
      await response.json();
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
