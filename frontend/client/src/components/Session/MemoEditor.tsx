import {
  makeObservable,
  observable,
  reaction,
  action,
  runInAction,
} from "mobx";
import { observer, inject } from "mobx-react";
import React from "react";
import { Modal, Button, Form } from "react-bootstrap";
import FontAwesomeIcon from "_common/components/FontAwesomeIcon";
import { SuggestionStore, Suggestion } from "_common/stores/SuggestionStore";
import { Tooltip } from "_common/components/Tooltip";
import { formatDateToTimeString } from "_common/utils/DateUtils";
import commentStyle from "./CommentArea.module.scss";
import style from "./MemoEditor.module.scss";

@inject("suggestionStore")
@observer
export class MemoEditor extends React.Component<{
  id?: string;
  autoFocus?: boolean;
  suggestionStore?: SuggestionStore;
  language: string;
  showSuggestionButton?: boolean;
  initialValue?: string;
  onChange: (text: string) => void;
  lastSaved: number;
}> {
  @observable showSuggestions = false;
  @observable focus = false;
  @observable didCopy = false;
  @observable editorText: any = "";

  memoReaction: any;

  @action
  componentDidUpdate(event: Readonly<MemoEditor["props"]>) {
    if (this.props.initialValue !== event.initialValue) {
      // Prevent accidentally saving new text when switching between sessions
      this.memoReaction();
      // Update memo with new text
      this.editorText = this.props.initialValue;
      // Hook up rate limiter
      this.rateLimitMemo();
    }
  }

  @action
  componentDidMount() {
    if (this.props.initialValue) {
      this.editorText = this.props.initialValue;
    }
    this.rateLimitMemo();

    void this.props.suggestionStore!.loadSuggestions(this.props.language);
  }

  componentWillUnmount() {
    // Necessary to dispose any reactions
    this.memoReaction();
  }

  rateLimitMemo = () => {
    // Rate limit the sending of text...
    this.memoReaction = reaction(
      () => this.editorText,
      (text) => {
        this.send(text);
      },
      { delay: 1000 }, // ... to 1 second.
    );
  };

  @action
  onChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
    this.editorText = event.target.value;
  };

  @action
  onFocus = () => {
    this.focus = true;
  };

  @action
  onBlur = () => {
    this.focus = false;
  };

  @action
  onSuggestionToggle = () => {
    this.didCopy = false;
    void this.props.suggestionStore!.loadSuggestions(this.props.language);
    this.showSuggestions = !this.showSuggestions;
  };

  onSuggestionRefresh = () => {
    void this.props.suggestionStore!.loadSuggestions(this.props.language);
  };

  onCopySuggestion = (s: Suggestion) => {
    return () => {
      runInAction(() => {
        this.didCopy = true;
      });
      // this check is unreasonable so i disabled it
      // tslint:disable-next-line:prefer-conditional-expression
      if (this.editorText) {
        runInAction(() => {
          this.editorText = this.editorText + "\n" + s.suggestion;
        });
      } else {
        runInAction(() => {
          this.editorText = this.editorText + s.suggestion;
        });
      }
    };
  };

  send = (text: string) => {
    this.props.onChange(text);
  };

  render() {
    return (
      <>
        <div
          className={`${commentStyle.editor} ${commentStyle.textarea} ${
            style.memo
          } ${this.focus ? commentStyle.focus : ""}`}
        >
          <div className={style.memoLabel}>
            <div>
              <FontAwesomeIcon icon="fa-pencil" />{" "}
              {window.gettext("MEMO.LABEL")}
            </div>
            {this.props.lastSaved > 0 && (
              <div className={style.memoTime}>
                {`${window.gettext("MEMO.WAS_SAVED")} ${formatDateToTimeString(
                  new Date(this.props.lastSaved),
                )}`}
              </div>
            )}
          </div>
          <div className={style.memoInput}>
            {/* FIXME: We might want to change to CommentEditor at some point.
		It's buggy on Android currently. Some of them are known issues
		by the community.
		Edit -> Type text -> Remove all text -> Crash at some point */}

            <Form.Control
              className="flex-grow-1 w-100 h-100"
              as="textarea"
              placeholder={window.gettext("MEMO.PLACEHOLDER")}
              value={this.editorText}
              onChange={this.onChange}
              onFocus={this.onFocus}
              onBlur={this.onBlur}
            />
          </div>

          {this.props.showSuggestionButton && (
            <div className={style.button}>
              <a onClick={this.onSuggestionToggle} className={`shadow-sm`}>
                <FontAwesomeIcon icon="fas fa-lightbulb" />
                <span>{window.gettext("SUGGESTIONS.ADD")}</span>
              </a>
            </div>
          )}
        </div>

        <Modal
          size="lg"
          show={this.showSuggestions}
          onHide={this.onSuggestionToggle}
          centered={true}
          animation={false}
          dialogAs={Modal.Dialog}
        >
          <Modal.Header closeButton={true}>
            <Modal.Title>{window.gettext("SUGGESTIONS.TITLE")}</Modal.Title>
          </Modal.Header>
          <Modal.Body>
            {this.props.suggestionStore!.suggestions.map((s) => (
              <div key={s.uuid} className={style.suggestion}>
                <span className={`flex-grow-1`}>{s.suggestion}</span>
                <Tooltip
                  id="toolip-question-copy"
                  placement="top"
                  text={window.gettext("TOOLTIP.QUESTION_COPY")}
                >
                  <a
                    className={style.copyButton}
                    onClick={this.onCopySuggestion(s)}
                  >
                    <FontAwesomeIcon icon="fa-copy" />
                  </a>
                </Tooltip>
              </div>
            ))}
          </Modal.Body>
          <Modal.Footer>
            {this.didCopy && (
              <span>{window.gettext("SUGGESTIONS.DID_COPY")}</span>
            )}
            <Button onClick={this.onSuggestionRefresh}>
              {window.gettext("SUGGESTIONS.REFRESH")}
            </Button>
          </Modal.Footer>
        </Modal>
      </>
    );
  }
  constructor(...args: any[]) {
    super(args[0]);
    makeObservable(this);
  }
}
