import { makeObservable, action, computed, observable } from "mobx";
import {
  ICommentService,
  Comment as CommentData,
} from "_common/services/CommentService";

export type Comment = CommentData;

export class CommentStore {
  @observable comments: Comment[] = [];

  constructor(private commentService: ICommentService) {
    makeObservable(this);
  }

  @action
  async loadComments(uuid: string) {
    this.comments = await this.commentService.list(uuid);
  }

  @action
  async sendComment(session: string, comment: string, tags?: string[]) {
    const tagsStringified = JSON.stringify(tags);
    await this.commentService.create({
      comment,
      session,
      tags: tagsStringified,
    });
    void this.loadComments(session);
  }

  @action
  async sendReply(session: string, parent: string, comment: string) {
    await this.commentService.create({ parent, session, comment });
    void this.loadComments(session);
  }

  @action
  async editComment(
    session: string,
    uuid: string,
    comment: string,
    tags?: string,
  ) {
    await this.commentService.edit(uuid, { comment, tags });
    void this.loadComments(session);
  }

  @action
  async deleteComment(session: string, uuid: string) {
    await this.commentService.delete(uuid);
    void this.loadComments(session);
  }

  @computed get flattenedComments() {
    return flatten(this.comments, 1).sort(prioritizeTemaTags);
  }

  @computed get isTemaSet() {
    return (
      this.comments.findIndex(
        (comment) => comment.tags.findIndex(compareTagsWithTema) > -1,
      ) > -1
    );
  }

  @computed get temaComment() {
    return this.comments.find(
      (comment) => comment.tags.findIndex(compareTagsWithTema) > -1,
    );
  }
}

const flatten = (comments: Comment[], levels: number): Comment[] => {
  if (levels > 0) {
    return comments.map(({ children, ...c }) => {
      const comment: Comment = c;
      comment.children = flatten(children!, levels - 1);
      return comment;
    });
  } else {
    return comments.reduce((p, { children, ...comment }) => {
      return p.concat(comment, flatten(children!, 0));
    }, new Array<Comment>());
  }
};

const prioritizeTemaTags = (a: Comment, b: Comment) => {
  const i = a.tags.findIndex(compareTagsWithTema);
  const j = b.tags.findIndex(compareTagsWithTema);

  return i === j ? 0 : i > j ? -1 : 1;
};

export const compareTagsWithTema = (t: string) => t.toUpperCase() === "TEMA";
