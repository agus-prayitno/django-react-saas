import uuid as uuid

from django.conf import settings
from django.db import models, transaction
from django_comments.abstracts import CommentAbstractModel
from django_comments.managers import CommentManager
from taggit.managers import TaggableManager

from o3.settings import LANGUAGES
from users.models import Session

PATH_SEPARATOR = getattr(settings, 'COMMENT_PATH_SEPARATOR', '/')
PATH_DIGITS = getattr(settings, 'COMMENT_PATH_DIGITS', 10)


class Suggestion(models.Model):  # noqa: DJ008 (no __str__ yet, none of the code or admin displays this model)
    suggestion = models.CharField(max_length=256)
    language = models.CharField(choices=LANGUAGES, max_length=256)
    uuid = models.UUIDField(default=uuid.uuid4)


class SessionComment(CommentAbstractModel):
    # Keep the comment target field compatible with the existing database schema.
    object_pk = models.TextField(verbose_name='object ID')
    is_removed = models.BooleanField(
        default=False,
        help_text='Check this box if the comment is inappropriate. A "This comment has been removed" message will be displayed instead.',
        verbose_name='is removed',
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    parent = models.ForeignKey(
        'self',
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        default=None,
        related_name='children',
        verbose_name=('Parent'),
    )
    last_child = models.ForeignKey(
        'self', null=True, blank=True, on_delete=models.CASCADE, verbose_name=('Last child')
    )
    tree_path = models.CharField(('Tree path'), max_length=500, editable=False)
    session = models.ForeignKey(Session, on_delete=models.CASCADE, related_name='comment_session')
    objects = CommentManager()
    tags = TaggableManager()
    uuid = models.UUIDField(default=uuid.uuid4)

    @property
    def depth(self):
        return len(self.tree_path.split(PATH_SEPARATOR))

    @transaction.atomic
    def save(self, *args, **kwargs):
        skip_tree_path = kwargs.pop('skip_tree_path', False)
        super().save(*args, **kwargs)
        if skip_tree_path:
            return None

        tree_path = str(self.pk).zfill(PATH_DIGITS)
        if self.parent:
            tree_path = PATH_SEPARATOR.join((self.parent.tree_path, tree_path))

            self.parent.last_child = self
            SessionComment.objects.filter(pk=self.parent_id).update(last_child=self.id)

        self.tree_path = tree_path
        SessionComment.objects.filter(pk=self.pk).update(tree_path=self.tree_path)

    def delete(self, *args, **kwargs):
        if self.parent_id:
            try:
                prev_child = (
                    SessionComment.objects.filter(parent=self.parent_id)
                    .exclude(pk=self.pk)
                    .order_by('-submit_date')[0]
                )
            except IndexError:
                prev_child = None
            if prev_child:
                SessionComment.objects.filter(pk=self.parent_id).update(last_child=prev_child)
            else:
                SessionComment.objects.filter(pk=self.parent_id).update(last_child=None)

        super().delete(*args, **kwargs)

    class Meta:
        ordering = ('tree_path',)
        db_table = 'session_comment'
        verbose_name = 'Session comment'
        verbose_name_plural = 'Session comments'
