import datetime
from types import SimpleNamespace
from unittest import mock

from django.contrib.auth.models import Group

from api.models import Company
from api.tests.base_test import BaseTestCase
from interaction.permissions import (
    CommentPermission,
    CommentsPermission,
    DemoAdminSuggestionPermission,
)
from users.models import AuthUser, Session


class PermissionTestBase(BaseTestCase):
    @classmethod
    def setUpTestData(cls):
        cls.company = Company.objects.create(
            name='Acme', from_date=datetime.date.today(), volume=10
        )
        cls.manager = cls.make_user('Mia', 'Manager')
        cls.sub = cls.make_user('Sam', 'Sub')
        cls.outsider = cls.make_user('Olga', 'Outside')
        cls.session = Session.objects.create(
            subordinate_id=cls.sub, manager_id=cls.manager, date='2030-01-01T10:00:00Z', length=30
        )

    @classmethod
    def make_user(cls, first_name, last_name):
        payload = cls.assign(cls.temp, first_name, last_name)
        return AuthUser.objects.create_user(is_activated='active', company=cls.company, **payload)

    def request(self, user, data=None):
        return SimpleNamespace(user=user, data=data if data is not None else {})


class CommentsPermissionTests(PermissionTestBase):
    permission = CommentsPermission()

    def view(self, action):
        return SimpleNamespace(action=action)

    def test_the_manager_of_a_session_can_retrieve_its_comments(self):
        self.assertTrue(
            self.permission.has_object_permission(
                self.request(self.manager), self.view('retrieve'), self.session
            )
        )

    def test_the_subordinate_of_a_session_can_retrieve_its_comments(self):
        self.assertTrue(
            self.permission.has_object_permission(
                self.request(self.sub), self.view('retrieve'), self.session
            )
        )

    def test_someone_outside_the_session_cannot_retrieve_its_comments(self):
        self.assertFalse(
            self.permission.has_object_permission(
                self.request(self.outsider), self.view('retrieve'), self.session
            )
        )

    def test_other_actions_are_always_refused(self):
        self.assertFalse(
            self.permission.has_object_permission(
                self.request(self.manager), self.view('destroy'), self.session
            )
        )


class CommentPermissionTests(PermissionTestBase):
    permission = CommentPermission()

    def view(self, action):
        return SimpleNamespace(action=action)

    def test_creating_in_a_session_you_belong_to_is_allowed(self):
        request = self.request(self.sub, {'session': str(self.session.uuid)})
        self.assertTrue(self.permission.has_permission(request, self.view('create')))

    def test_creating_in_a_session_you_do_not_belong_to_is_refused(self):
        request = self.request(self.outsider, {'session': str(self.session.uuid)})
        self.assertFalse(self.permission.has_permission(request, self.view('create')))

    def test_creating_in_an_unknown_session_is_refused(self):
        request = self.request(self.sub, {'session': '00000000-0000-0000-0000-000000000000'})
        self.assertFalse(self.permission.has_permission(request, self.view('create')))

    def test_creating_in_a_malformed_session_is_refused(self):
        request = self.request(self.sub, {'session': 'nonsense'})
        self.assertFalse(self.permission.has_permission(request, self.view('create')))

    def test_an_unexpected_lookup_error_is_not_swallowed(self):
        request = self.request(self.sub, {'session': str(self.session.uuid)})
        with (
            mock.patch.object(Session.objects, 'get', side_effect=RuntimeError('database down')),
            self.assertRaises(RuntimeError),
        ):
            self.permission.has_permission(request, self.view('create'))

    def test_creating_with_no_session_in_the_data_is_refused(self):
        request = self.request(self.sub, {'comment': 'hello'})
        self.assertFalse(self.permission.has_permission(request, self.view('create')))

    def test_creating_with_an_empty_body_is_left_to_validation(self):
        self.assertTrue(self.permission.has_permission(self.request(self.sub), self.view('create')))

    def test_other_actions_pass_the_list_level_check(self):
        self.assertTrue(
            self.permission.has_permission(self.request(self.sub), self.view('retrieve'))
        )

    def test_only_the_author_can_retrieve_edit_or_delete_a_comment(self):
        comment = SimpleNamespace(user=self.sub)
        for action in ('retrieve', 'partial_update', 'destroy'):
            with self.subTest(action=action):
                self.assertTrue(
                    self.permission.has_object_permission(
                        self.request(self.sub), self.view(action), comment
                    )
                )
                self.assertFalse(
                    self.permission.has_object_permission(
                        self.request(self.manager), self.view(action), comment
                    )
                )

    def test_a_full_update_is_never_allowed(self):
        comment = SimpleNamespace(user=self.sub)
        self.assertFalse(
            self.permission.has_object_permission(
                self.request(self.sub), self.view('update'), comment
            )
        )


class DemoAdminSuggestionPermissionTests(PermissionTestBase):
    def test_a_demo_admin_is_allowed(self):
        self.manager.groups.add(Group.objects.get(name='demo_admin'))
        self.assertTrue(
            DemoAdminSuggestionPermission().has_permission(self.request(self.manager), None)
        )

    def test_other_users_are_refused(self):
        self.outsider.groups.add(Group.objects.get(name='hr_user'))
        self.assertFalse(
            DemoAdminSuggestionPermission().has_permission(self.request(self.outsider), None)
        )
