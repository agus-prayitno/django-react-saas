import datetime

from django.contrib.contenttypes.models import ContentType
from django.contrib.sites.models import Site

from api.models import Company
from api.tests.base_test import BaseTestCase
from interaction.models import PATH_DIGITS, PATH_SEPARATOR, SessionComment
from users.models import AuthUser, Session


class SessionCommentTreeTests(BaseTestCase):
    @classmethod
    def setUpTestData(cls):
        company = Company.objects.create(name='Acme', from_date=datetime.date.today(), volume=10)
        payload = cls.assign(cls.temp, 'Mia', 'Manager')
        cls.manager = AuthUser.objects.create_user(
            is_activated='active', company=company, **payload
        )
        payload = cls.assign(cls.temp, 'Sam', 'Sub')
        cls.sub = AuthUser.objects.create_user(is_activated='active', company=company, **payload)
        cls.session = Session.objects.create(
            subordinate_id=cls.sub, manager_id=cls.manager, date='2030-01-01T10:00:00Z', length=30
        )

    def comment(self, text='hi', parent=None, **save_kwargs):
        comment = SessionComment(
            content_type=ContentType.objects.get_for_model(Session),
            object_pk=str(self.session.pk),
            site=Site.objects.get_current(),
            user=self.sub,
            comment=text,
            session=self.session,
            parent=parent,
        )
        comment.save(**save_kwargs)
        comment.refresh_from_db()
        return comment

    def test_a_top_level_comment_gets_its_own_padded_path(self):
        comment = self.comment()
        self.assertEqual(comment.tree_path, str(comment.pk).zfill(PATH_DIGITS))
        self.assertEqual(comment.depth, 1)

    def test_a_reply_extends_the_path_of_its_parent(self):
        parent = self.comment('parent')
        reply = self.comment('reply', parent=parent)
        self.assertEqual(
            reply.tree_path,
            PATH_SEPARATOR.join((parent.tree_path, str(reply.pk).zfill(PATH_DIGITS))),
        )
        self.assertEqual(reply.depth, 2)

    def test_a_reply_becomes_the_last_child_of_its_parent(self):
        parent = self.comment('parent')
        reply = self.comment('reply', parent=parent)
        parent.refresh_from_db()
        self.assertEqual(parent.last_child_id, reply.pk)

    def test_saving_can_skip_the_path_update(self):
        comment = self.comment(skip_tree_path=True)
        self.assertEqual(comment.tree_path, '')

    def test_deleting_the_newest_reply_points_the_parent_at_the_previous_one(self):
        parent = self.comment('parent')
        first = self.comment('first', parent=parent)
        second = self.comment('second', parent=parent)
        second.delete()
        parent.refresh_from_db()
        self.assertEqual(parent.last_child_id, first.pk)

    def test_deleting_the_only_reply_clears_the_last_child_of_the_parent(self):
        parent = self.comment('parent')
        reply = self.comment('reply', parent=parent)
        reply.delete()
        parent.refresh_from_db()
        self.assertIsNone(parent.last_child_id)

    def test_deleting_a_top_level_comment_removes_it(self):
        comment = self.comment()
        comment.delete()
        self.assertFalse(SessionComment.objects.filter(pk=comment.pk).exists())
