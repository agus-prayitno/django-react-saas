import { inject, observer } from "mobx-react";
import { Component } from "react";
import { Button, Container, Form } from "react-bootstrap";
import { makeObservable, observable, action, runInAction } from "mobx";
import TranslationService from "_common/services/TranslationService";

@inject("service")
@observer
export class ChangeLanguage extends Component<any, any> {
  @observable language = "";
  @observable error = "";
  @observable languageList = {};
  @observable languageOptionList = {};
  languageService: TranslationService;

  constructor(props) {
    super(props);
    makeObservable(this);
    this.languageService = props.service.language;
    this.language = "en";
    this.getLanguageList();
  }

  @action
  getLanguageList = async () => {
    const response = await this.languageService.getLanguages();
    const json = await response.json();
    runInAction(() => {
      this.languageList = json;
    });
  };

  getLanguageOptionList = () => {
    const entry: JSX.Element[] = [];
    console.log(this.languageList);
    for (const [key, value] of Object.entries(this.languageList)) {
      entry.push(
        <option key={key} value={key}>
          {String(value)}
        </option>,
      );
    }
    return entry;
  };

  changePassword = async (event) => {
    event.preventDefault();
    const postData = {
      language: this.language,
    };

    this.languageService.changeLanguage(postData);
  };

  @action
  onChangeLanguage = (e) => {
    this.language = e.target.value;
  };

  // TO-DO integrate the select options with GET_LIST_OF_LANGUAGES service
  render() {
    const languageList = this.getLanguageOptionList();
    return (
      <Container
        className="justify-content-md-center text-center"
        style={{ alignItems: "center" }}
      >
        <Form
          style={{ maxWidth: "300px", width: "100%", margin: "0 auto" }}
          onSubmit={this.changePassword}
        >
          {this.error && <p>{this.error}</p>}
          <Form.Group controlId="language">
            <Form.Label>Change Language</Form.Label>
            <Form.Control
              as="select"
              onChange={this.onChangeLanguage}
              value={this.language}
            >
              {languageList}
            </Form.Control>
          </Form.Group>
          {this.languageService.message}
          <Button variant="primary" type="submit">
            Submit
          </Button>
        </Form>
      </Container>
    );
  }
}

export default ChangeLanguage;
