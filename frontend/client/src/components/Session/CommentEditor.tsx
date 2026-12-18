import React from "react";
import { Editor, EditorState, getDefaultKeyBinding } from "draft-js";

export class CommentEditor extends React.Component<
  {
    editorState: EditorState;
    autoFocus?: boolean;
    placeholder?: string;
    onFocus?: () => void;
    onBlur?: () => void;
    onShiftEnter?: () => void;
    onChangeText: (editorState: EditorState) => void;
  } & JSX.IntrinsicElements["div"]
> {
  editor?: Editor;

  onFocus = (event: React.FocusEvent) => {
    if (this.props.onFocus) {
      this.props.onFocus();
    }
  };

  onBlur = (event: React.FocusEvent) => {
    if (this.props.onBlur) {
      this.props.onBlur();
    }
  };

  setEditor = (editor: Editor) => {
    this.editor = editor;
  };

  focusEditor = () => {
    if (this.editor) {
      this.editor.focus();
    }
  };

  componentDidMount() {
    if (this.props.autoFocus) {
      this.focusEditor();
    }
  }

  customBindingFn = (e: any) => {
    if (e.keyCode === 13 && e.shiftKey) {
      if (this.props.onShiftEnter) {
        this.props.onShiftEnter();
      }
      return "";
    }
    return getDefaultKeyBinding(e);
  };

  render() {
    const { className } = this.props;
    return (
      <div
        className={`${className ? className : ""}`}
        onClick={this.focusEditor}
      >
        <Editor
          ref={this.setEditor}
          editorState={this.props.editorState}
          placeholder={this.props.placeholder}
          stripPastedStyles={true}
          keyBindingFn={this.customBindingFn}
          onChange={this.props.onChangeText}
          onFocus={this.onFocus}
          onBlur={this.onBlur}
        />
      </div>
    );
  }
}
