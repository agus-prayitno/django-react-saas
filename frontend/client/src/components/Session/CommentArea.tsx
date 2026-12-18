import { action, makeObservable, observable } from "mobx";
import { observer, inject } from "mobx-react";
import React, { Component } from "react";
import { Editor, EditorState, ContentState } from "draft-js";

import {
  Comment as CommentData,
  CommentStore,
  compareTagsWithTema,
} from "_common/stores/CommentStore";
import { LoadingScreen } from "_common/components/LoadingScreen";
import { UserProfile } from "_common/services/UserService";
import { Photo } from "../Profile/Photo";
import { CommentEditor } from "./CommentEditor";
import { Tooltip } from "_common/components/Tooltip";
import FontAwesomeIcon from "_common/components/FontAwesomeIcon";

import style from "./EditSession.module.scss";
import commentStyle from "./CommentArea.module.scss";

function hashCode(s: string) {
  let h: number = 0;
  for (let i = 0; i < s.length; i++) {
    // tslint:disable-next-line no-bitwise
    h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  }

  return h;
}

@inject("commentStore")
@observer
export class CommentArea extends Component<
  {
    myProfile: UserProfile;
    profile: UserProfile;
    sessionId: string;
    isManager: boolean;
    sessionNumber: number;
    completed: boolean;
    language?: string;
    commentStore?: CommentStore;
  },
  any
> {
  onReplyToComment = (id: string, text: string) => {
    void this.props.commentStore!.sendReply(this.props.sessionId, id, text);
  };

  onSendNewComment = (text: string, tags?: string[]) => {
    void this.props.commentStore!.sendComment(this.props.sessionId, text, tags);
  };

  onDeleteComment = (id: string) => {
    void this.props.commentStore!.deleteComment(this.props.sessionId, id);
  };

  onEditComment = (id: string, text: string) => {
    void this.props.commentStore!.editComment(this.props.sessionId, id, text);
  };

  onReplyToTema = (text: string) => this.onSendNewComment(text, ["TEMA"]);

  isTemaComment = (comment: any) => {
    const temaComment = this.props.commentStore!.temaComment;
    if (temaComment) {
      return (
        temaComment.uuid === comment.parent || temaComment.uuid === comment.uuid
      );
    }
    return false;
  };

  reply = (id: string) => (ignoredId: string, text: string) =>
    this.onReplyToComment(id, text);

  /**
   * Render all comments and their children, overriding onReplyToComment id with child id
   * @param comments Comments to be rendered
   * @param replyTo Override default reply with this function
   */
  renderComments(
    comments: CommentData[],
    replyTo?: (id: string, text: string) => void,
  ) {
    return comments.map((comment) => (
      <Comment
        key={hashCode(`${comment.uuid}_${comment.comment}`)}
        comment={comment}
        temaComment={this.isTemaComment(comment)}
        profile={
          comment.user === this.props.profile.uuid
            ? this.props.profile
            : this.props.myProfile
        }
        readOnly={comment.user === this.props.profile.uuid}
        onEdit={this.onEditComment}
        onDelete={this.onDeleteComment}
        onReply={replyTo ? replyTo : this.onReplyToComment}
        indent={
          comment.tags.findIndex(compareTagsWithTema) > -1
            ? comment.depth + 1
            : comment.depth
        }
        language={this.props.language}
      >
        {comment.children !== undefined
          ? this.renderComments(
              comment.children,
              // XXX: This make all children have the parent as a reply uuid
              replyTo ? replyTo : this.reply(comment.uuid),
            )
          : ""}
      </Comment>
    ));
  }

  render() {
    if (
      this.props.profile === undefined ||
      this.props.commentStore!.comments === undefined
    ) {
      return <LoadingScreen />;
    }

    return (
      <div className="d-flex flex-column flex-grow-1 m-2">
        <div className={`${commentStyle.comments}`}>
          <nav className={style.nav}>
            <span
              className={`${style.sessionNumber} ${
                this.props.completed ? "" : style.current
              }`}
            >
              {this.props.sessionNumber}
            </span>
            <h3>
              {window.interpolate(
                window.gettext("%(sessionNumber)s SESSION.NUMBER"),
                {
                  sessionNumber: this.props.sessionNumber,
                },
                true,
              )}
            </h3>
            <div />
          </nav>
          {this.props.isManager && (
            <TemaNotification
              onSend={this.onReplyToTema}
              canReply={!this.props.commentStore!.isTemaSet}
            />
          )}
          {!this.props.isManager && <Notification />}
          {this.renderComments(this.props.commentStore!.flattenedComments)}
        </div>

        <InputEditor onSend={this.onSendNewComment} />
      </div>
    );
  }
}

const Notification: React.FC = () => (
  <div
    className={`d-flex mb-2 p-1 rounded ${commentStyle.notification} ${
      commentStyle.bgGradient
    }`}
  >
    <span className={`shadow-sm mr-1`}>
      <FontAwesomeIcon icon="fa-lightbulb" />
    </span>
    <div
      className={`py-2 px-2 rounded d-flex flex-column ${
        commentStyle.preparation
      }`}
    >
      <span>{window.gettext("COMMENTS.MANAGER_PREPARATION_NOTIFICATION")}</span>
    </div>
  </div>
);

@observer
class TemaNotification extends React.Component<{
  canReply?: boolean;
  onSend: (text: string) => void;
}> {
  @observable isReplying = false;

  @action
  onReply = () => {
    this.isReplying = true;
  };
  @action
  onSend = (text: string) => {
    this.isReplying = false;
    this.props.onSend(text);
  };

  render() {
    return (
      <>
        <div
          className={`d-flex mb-2 p-1 ${commentStyle.notification} ${
            commentStyle.temaNotification
          }`}
        >
          <span className={`shadow-sm mr-2`}>
            <FontAwesomeIcon icon="fa-lightbulb" />
          </span>
          <div className={`py-2 px-3 rounded d-flex flex-column`}>
            <span>{window.gettext("COMMENTS.TEMA_NOTIFICATION")}</span>
            {this.props.canReply && (
              <a className="px-3 mt-3" onClick={this.onReply}>
                {window.gettext("COMMENTS.REPLY")}
              </a>
            )}
          </div>
        </div>

        {this.isReplying && (
          <div className="ml-5">
            <InputEditor
              onSend={this.onSend}
              placeholderText={window.gettext("COMMENT.TEMA_PLACEHOLDER")}
            />
          </div>
        )}
      </>
    );
  }
  constructor(...args: any[]) {
    super(args[0]);
    makeObservable(this);
  }
}

@observer
class Comment extends React.Component<{
  comment: CommentData;
  profile: UserProfile;
  indent?: number;
  readOnly?: boolean;
  temaComment?: boolean;
  language?: string;
  onEdit: (id: string, text: string) => void;
  onReply: (id: string, text: string) => void;
  onDelete: (id: string) => void;
  children?: React.ReactNode;
}> {
  @observable focus = false;
  @observable isEditingComment = false;
  @observable isReplying = false;
  @observable editorState = EditorState.createWithContent(
    ContentState.createFromText(this.props.comment.comment),
  );

  @action
  onChange = (editorState: EditorState) => {
    this.isEditingComment = true;
    this.editorState = editorState;
  };

  @action
  onFocus = () => {
    this.focus = true;
  };

  @action
  onBlur = () => {
    if (!this.isEditingComment) {
      this.focus = false;
    }
  };

  @action
  onEdit = () => {
    this.props.onEdit(
      this.props.comment.uuid,
      this.editorState.getCurrentContent().getPlainText(),
    );
    this.isEditingComment = false;
    this.onBlur();
  };

  onDelete = () => {
    this.props.onDelete(this.props.comment.uuid);
  };

  onSendReply = (id: string) => {
    return action((text: string) => {
      this.isReplying = false;
      this.props.onReply(id, text);
    });
  };

  @action
  onReplyClicked = () => {
    this.isReplying = true;
  };

  getPlaceholderText = () => {
    return this.props.temaComment
      ? window.gettext("COMMENT.TEMA_REPLY_PLACEHOLDER")
      : window.gettext("COMMENT.REPLY_PLACEHOLDER");
  };
  render() {
    // Tag list, needs to be a real string, otherwise it won't show in Rosetta.
    window.gettext("TEMA");

    return (
      <>
        <div
          className={`${commentStyle.comment} ${
            this.props.indent && this.props.indent > 1 ? "ml-5" : ""
          } my-2`}
        >
          <div className={`${commentStyle.photo} mr-2`}>
            <Photo profile={this.props.profile} />
          </div>
          <div
            className={`d-flex flex-column flex-grow-1 ${
              commentStyle.commentTextColumn
            }`}
          >
            <div className={`d-flex ${commentStyle.title} mb-1`}>
              <strong>
                {this.props.profile.last_name} {this.props.profile.first_name}
              </strong>
              <time dateTime={this.props.comment.created_at}>
                {new Date(this.props.comment.created_at).toLocaleDateString(
                  /* FIXME: Might need date-fns/luxon/moment.js if we want a more flexible solution,
		     ie. Mon 14:35 and 21 July 14:35 */
                  this.props.language,
                  {
                    day: "numeric",
                    hour: "numeric",
                    minute: "numeric",
                    month: "short",
                    weekday: "short",
                  },
                )}
              </time>
              {this.props.comment.tags &&
                this.props.comment.tags.map((tag) => (
                  <span key={tag}>{window.gettext(tag)}</span>
                ))}
            </div>
            {this.props.readOnly ? (
              <div className={`${commentStyle.editor}`}>
                <div className={commentStyle.input}>
                  <Editor
                    editorState={this.editorState}
                    readOnly={true}
                    // tslint:disable-next-line jsx-no-lambda no-empty
                    onChange={() => {}}
                  />
                </div>
              </div>
            ) : (
              <div
                className={`${commentStyle.editor} ${
                  this.focus ? commentStyle.focus : ""
                }`}
              >
                <CommentEditor
                  editorState={this.editorState}
                  className={commentStyle.input}
                  placeholder={window.gettext("COMMENT.PLACEHOLDER")}
                  onShiftEnter={this.onEdit}
                  onFocus={this.onFocus}
                  onBlur={this.onBlur}
                  onChangeText={this.onChange}
                />
                {this.focus && (
                  <>
                    <Tooltip
                      id="toolip-comment-delete"
                      placement="top"
                      text={window.gettext("TOOLTIP.COMMENT_DELETE")}
                    >
                      <a onClick={this.onDelete}>
                        <FontAwesomeIcon icon="fas fa-trash" />
                      </a>
                    </Tooltip>
                    <Tooltip
                      id="toolip-comment-send"
                      placement="top"
                      text={window.gettext("TOOLTIP.COMMENT_SEND")}
                    >
                      <a onClick={this.onEdit}>
                        <FontAwesomeIcon icon="fas fa-paper-plane" />
                      </a>
                    </Tooltip>
                  </>
                )}
              </div>
            )}
            <div>
              <a onClick={this.onReplyClicked}>
                {window.gettext("COMMENTS.REPLY")}
              </a>
            </div>
          </div>
        </div>

        {this.props.children}

        {this.isReplying && (
          <div
            className={`${
              this.props.indent && this.props.indent > 0 ? "ml-5" : ""
            } mb-2`}
          >
            <InputEditor
              key={`${this.props.comment.uuid}-reply`}
              autoFocus={true}
              placeholderText={this.getPlaceholderText()}
              onSend={this.onSendReply(this.props.comment.uuid)}
            />
          </div>
        )}
      </>
    );
  }
  constructor(...args: any[]) {
    super(args[0]);
    makeObservable(this);
  }
}

type InputEditorProps = {
  id?: string;
  placeholderText?: string;
  autoFocus?: boolean;
  onSend: (text: string) => void;
};

@observer
class InputEditor extends React.Component<InputEditorProps> {
  @observable focus = false;
  @observable editorState = EditorState.createWithContent(
    ContentState.createFromText(""),
  );

  placeholderText = "";

  constructor(props: InputEditorProps) {
    super(props);
    makeObservable(this);

    this.placeholderText =
      props.placeholderText !== undefined
        ? props.placeholderText
        : window.gettext("COMMENT.PLACEHOLDER");
  }

  @action
  onChange = (editorState: EditorState) => {
    this.editorState = editorState;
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
  send = () => {
    this.props.onSend(this.editorState.getCurrentContent().getPlainText());
    this.editorState = EditorState.createWithContent(
      ContentState.createFromText(""),
    );
  };

  render() {
    return (
      <div>
        <div className={commentStyle.explanationText}>
          {window.gettext("COMMENT.SEND_EXPLANATION")}
        </div>
        <div
          className={`${commentStyle.editor} ${commentStyle.standalone} ${
            this.focus ? commentStyle.focus : ""
          }`}
        >
          <CommentEditor
            autoFocus={this.props.autoFocus}
            editorState={this.editorState}
            className={commentStyle.input}
            placeholder={window.gettext(this.placeholderText)}
            onChangeText={this.onChange}
            onShiftEnter={this.send}
            onFocus={this.onFocus}
            onBlur={this.onBlur}
          />
          <Tooltip
            id="toolip-comment-send"
            placement="top"
            text={window.gettext("TOOLTIP.COMMENT_SEND")}
          >
            <a onClick={this.send}>
              <FontAwesomeIcon icon="fas fa-paper-plane" />
            </a>
          </Tooltip>
        </div>
      </div>
    );
  }
}
