import { fireEvent, render, screen, within } from "@testing-library/react";
import { ContentState, EditorState } from "draft-js";
import { CommentArea } from "../CommentArea";

// draft-js needs a real browser to type into, so the editor is swapped for a
// textarea that feeds plain text back through the same props.
jest.mock("../CommentEditor", () => ({
  CommentEditor: (p: any) => (
    <textarea
      aria-label={p.placeholder}
      value={p.editorState.getCurrentContent().getPlainText()}
      onChange={(e) =>
        p.onChangeText(
          EditorState.createWithContent(
            ContentState.createFromText(e.target.value),
          ),
        )
      }
      onFocus={p.onFocus}
      onBlur={p.onBlur}
      onKeyDown={(e) => e.key === "Enter" && e.shiftKey && p.onShiftEnter()}
    />
  ),
}));
jest.mock("_common/components/LoadingScreen", () => ({
  LoadingScreen: () => <div data-testid="loading" />,
}));
jest.mock("../../Profile/Photo", () => ({
  Photo: (p: any) => <span data-testid="photo">{p.profile.uuid}</span>,
}));

const me: any = { uuid: "me", first_name: "Mia", last_name: "Manager" };
const them: any = { uuid: "them", first_name: "Taro", last_name: "Yamada" };

const c = (uuid: string, user: string, comment: string, over: any = {}) => ({
  uuid,
  user,
  comment,
  tags: [],
  depth: 0,
  created_at: "2026-01-02T10:00:00Z",
  ...over,
});

function setup(over: { store?: any; props?: any } = {}) {
  const commentStore: any = {
    comments: [],
    flattenedComments: [],
    isTemaSet: false,
    temaComment: undefined,
    sendComment: jest.fn(),
    sendReply: jest.fn(),
    deleteComment: jest.fn(),
    editComment: jest.fn(),
    ...over.store,
  };
  const utils = render(
    <CommentArea
      {...({
        myProfile: me,
        profile: them,
        sessionId: "s1",
        isManager: true,
        sessionNumber: 3,
        completed: false,
        language: "en",
        commentStore,
        ...over.props,
      } as any)}
    />,
  );
  return { commentStore, ...utils };
}

// The row that holds a given comment's text: the closest ancestor that also
// holds that comment's photo. Editable comments show their text in the editor,
// read only ones render it as plain text. Style classes are empty under Jest,
// so the row cannot be found by class name.
const rowOf = (text: string) => {
  let el = (screen.queryByDisplayValue(text) ?? screen.getByText(text))
    .parentElement;
  while (el && !el.querySelector('[data-testid="photo"]')) {
    el = el.parentElement;
  }
  return el as HTMLElement;
};

// The editor at the bottom, found through its explanation text.
const newCommentBox = () =>
  screen.getByText("COMMENT.SEND_EXPLANATION").parentElement as HTMLElement;

const type = (label: string, text: string, index = 0) =>
  fireEvent.change(screen.getAllByLabelText(label)[index], {
    target: { value: text },
  });

describe("CommentArea", () => {
  describe("loading", () => {
    it("shows nothing but a loader while comments are not loaded", () => {
      setup({ store: { comments: undefined } });
      expect(screen.getByTestId("loading")).toBeTruthy();
      expect(screen.queryByText("COMMENT.SEND_EXPLANATION")).toBeNull();
    });

    it("shows the loader while the profile is missing", () => {
      setup({ props: { profile: undefined } });
      expect(screen.getByTestId("loading")).toBeTruthy();
      expect(screen.queryByText("COMMENT.SEND_EXPLANATION")).toBeNull();
    });
  });

  describe("header", () => {
    it("shows the session number", () => {
      setup();
      expect(screen.getByText("3")).toBeTruthy();
      // The test setup's interpolate stub returns the translation key.
      expect(
        screen.getByRole("heading", {
          level: 3,
          name: "%(sessionNumber)s SESSION.NUMBER",
        }),
      ).toBeTruthy();
    });
  });

  describe("manager and subordinate views", () => {
    it("shows the TEMA notice to a manager, not the preparation notice", () => {
      setup({ props: { isManager: true } });
      expect(screen.getByText("COMMENTS.TEMA_NOTIFICATION")).toBeTruthy();
      expect(
        screen.queryByText("COMMENTS.MANAGER_PREPARATION_NOTIFICATION"),
      ).toBeNull();
    });

    it("shows the preparation notice to a subordinate, not the TEMA notice", () => {
      setup({ props: { isManager: false } });
      expect(
        screen.getByText("COMMENTS.MANAGER_PREPARATION_NOTIFICATION"),
      ).toBeTruthy();
      expect(screen.queryByText("COMMENTS.TEMA_NOTIFICATION")).toBeNull();
    });

    it("hides the TEMA reply link once a TEMA is already set", () => {
      setup({ store: { isTemaSet: true } });
      expect(screen.queryByText("COMMENTS.REPLY")).toBeNull();
    });
  });

  describe("new comments", () => {
    it("sends typed text as a new comment and clears the input", () => {
      const { commentStore } = setup();
      type("COMMENT.PLACEHOLDER", "hello team");
      fireEvent.keyDown(screen.getByLabelText("COMMENT.PLACEHOLDER"), {
        key: "Enter",
        shiftKey: true,
      });
      expect(commentStore.sendComment).toHaveBeenCalledWith(
        "s1",
        "hello team",
        undefined,
      );
      expect(
        (screen.getByLabelText("COMMENT.PLACEHOLDER") as HTMLTextAreaElement)
          .value,
      ).toBe("");
    });

    it("sends via the paper plane icon too", () => {
      const { commentStore } = setup();
      type("COMMENT.PLACEHOLDER", "via icon");
      fireEvent.click(newCommentBox().querySelector("a")!);
      expect(commentStore.sendComment).toHaveBeenCalledWith(
        "s1",
        "via icon",
        undefined,
      );
    });
  });

  describe("TEMA reply", () => {
    it("opens an editor and sends the reply tagged TEMA", () => {
      const { commentStore } = setup();
      fireEvent.click(screen.getByText("COMMENTS.REPLY"));
      type("COMMENT.TEMA_PLACEHOLDER", "my topic");
      fireEvent.keyDown(screen.getByLabelText("COMMENT.TEMA_PLACEHOLDER"), {
        key: "Enter",
        shiftKey: true,
      });
      expect(commentStore.sendComment).toHaveBeenCalledWith("s1", "my topic", [
        "TEMA",
      ]);
      expect(screen.queryByLabelText("COMMENT.TEMA_PLACEHOLDER")).toBeNull();
    });
  });

  describe("comment list", () => {
    it("shows the author name from the right profile", () => {
      setup({
        store: {
          flattenedComments: [
            c("c1", "them", "from them"),
            c("c2", "me", "from me"),
          ],
        },
      });
      expect(screen.getByText("Yamada Taro")).toBeTruthy();
      expect(screen.getByText("Manager Mia")).toBeTruthy();
    });

    it("makes the other person's comment read only and mine editable", () => {
      setup({
        store: {
          flattenedComments: [
            c("c1", "them", "from them"),
            c("c2", "me", "from me"),
          ],
        },
      });
      // Only my own comment gets an editor; the new comment box is the other.
      expect(screen.getAllByLabelText("COMMENT.PLACEHOLDER")).toHaveLength(2);
      expect(screen.getByText("from them")).toBeTruthy();
    });

    it("shows translated tags next to the comment", () => {
      setup({
        store: {
          flattenedComments: [c("c1", "me", "tagged", { tags: ["TEMA"] })],
        },
      });
      expect(screen.getByText("TEMA")).toBeTruthy();
    });

    it("renders nested replies", () => {
      setup({
        store: {
          flattenedComments: [
            c("c1", "me", "parent", {
              children: [c("c2", "them", "child", { depth: 1 })],
            }),
          ],
        },
      });
      expect(screen.getByText("child")).toBeTruthy();
    });

    it("edits my comment and sends the new text", () => {
      const { commentStore } = setup({
        store: { flattenedComments: [c("c2", "me", "old")] },
      });
      const row = within(rowOf("old"));
      fireEvent.focus(row.getByLabelText("COMMENT.PLACEHOLDER"));
      fireEvent.change(row.getByLabelText("COMMENT.PLACEHOLDER"), {
        target: { value: "new text" },
      });
      fireEvent.keyDown(row.getByLabelText("COMMENT.PLACEHOLDER"), {
        key: "Enter",
        shiftKey: true,
      });
      expect(commentStore.editComment).toHaveBeenCalledWith(
        "s1",
        "c2",
        "new text",
      );
    });

    it("deletes my comment from the focus toolbar", () => {
      const { commentStore } = setup({
        store: { flattenedComments: [c("c2", "me", "bye")] },
      });
      const row = rowOf("bye");
      fireEvent.focus(within(row).getByLabelText("COMMENT.PLACEHOLDER"));
      const trash = row.querySelector("[class*='trash']");
      fireEvent.click(trash!.closest("a")!);
      expect(commentStore.deleteComment).toHaveBeenCalledWith("s1", "c2");
    });

    it("replies to a comment with the comment's id", () => {
      const { commentStore } = setup({
        store: { flattenedComments: [c("c1", "them", "question")] },
        props: { isManager: false },
      });
      fireEvent.click(screen.getByText("COMMENTS.REPLY"));
      type("COMMENT.REPLY_PLACEHOLDER", "answer");
      fireEvent.keyDown(screen.getByLabelText("COMMENT.REPLY_PLACEHOLDER"), {
        key: "Enter",
        shiftKey: true,
      });
      expect(commentStore.sendReply).toHaveBeenCalledWith("s1", "c1", "answer");
    });

    it("uses the TEMA placeholder when replying inside the TEMA thread", () => {
      setup({
        store: {
          flattenedComments: [c("c1", "them", "topic")],
          temaComment: { uuid: "c1" },
        },
        props: { isManager: false },
      });
      fireEvent.click(screen.getByText("COMMENTS.REPLY"));
      expect(
        screen.getByLabelText("COMMENT.TEMA_REPLY_PLACEHOLDER"),
      ).toBeTruthy();
    });

    // Deliberate (see the XXX note in CommentArea.renderComments): the thread
    // is flat, so a reply to a child is attached to the top level parent.
    it("sends replies to a child under the top level parent", () => {
      const { commentStore } = setup({
        store: {
          flattenedComments: [
            c("p", "me", "parent", {
              children: [c("k", "them", "kid", { depth: 1 })],
            }),
          ],
        },
        props: { isManager: false },
      });
      const kidRow = rowOf("kid");
      // Guard the helper: the child's row must not be the parent's row.
      expect(within(kidRow).queryByDisplayValue("parent")).toBeNull();
      fireEvent.click(within(kidRow).getByText("COMMENTS.REPLY"));
      type("COMMENT.REPLY_PLACEHOLDER", "to kid");
      fireEvent.keyDown(screen.getByLabelText("COMMENT.REPLY_PLACEHOLDER"), {
        key: "Enter",
        shiftKey: true,
      });
      expect(commentStore.sendReply).toHaveBeenCalledWith("s1", "p", "to kid");
    });
  });
});
