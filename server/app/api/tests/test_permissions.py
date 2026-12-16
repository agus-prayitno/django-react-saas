import datetime
import uuid
from types import SimpleNamespace

from django.contrib.auth.models import AnonymousUser, Group
from django.core.management import call_command

from api import permissions as perms
from api.models import Company
from users.models import Hierarchy, Session

from .base_test import BaseTestCase


def make_request(user, method='GET', data=None):
    """A minimal stand in for a DRF request: the permissions only read these four things."""
    return SimpleNamespace(
        user=user, method=method, data=data or {}, _request=SimpleNamespace(method=method)
    )


def make_view(action=None, **kwargs):
    return SimpleNamespace(action=action, kwargs=kwargs)


class PermissionTestCase(BaseTestCase):
    """Builds two companies and one user per role, then checks each permission class on its own."""

    @classmethod
    def setUpTestData(cls):
        # the role groups must exist before users join them
        call_command('seed_demo_roles', verbosity=0)
        today = datetime.date.today()
        payload = {
            'from_date': today,
            'to_date': today + datetime.timedelta(days=365),
            'volume': 100,
        }
        cls.company = Company.objects.create(
            name='Perm Company', enable_login_uuid=False, **payload
        )
        cls.other_company = Company.objects.create(
            name='Other Perm Company', enable_login_uuid=False, **payload
        )
        cls.admin = cls.make_user('Admin', 'Perm', cls.company, 'demo_admin')
        cls.hr = cls.make_user('Hr', 'Perm', cls.company, 'hr_user')
        cls.dashboard = cls.make_user('Dash', 'Perm', cls.company, 'dashboard_user')
        cls.manager = cls.make_user('Manager', 'Perm', cls.company)
        cls.sub = cls.make_user('Sub', 'Perm', cls.company)
        cls.plain = cls.make_user('Plain', 'Perm', cls.company)
        cls.outsider = cls.make_user('Outsider', 'Perm', cls.other_company)
        cls.other_hr = cls.make_user('OtherHr', 'Perm', cls.other_company, 'hr_user')
        cls.nocompany_hr = cls.make_user('NoCo', 'Perm', None, 'hr_user')
        Hierarchy.objects.create(manager=cls.manager, subordinate=cls.sub, status='approved')

    @classmethod
    def make_user(cls, first, last, company, group=None):
        user = cls.create_user(first, last, company)
        user.company = company
        user.save()
        if group:
            user.groups.add(Group.objects.get(name=group))
        return user


class SessionPermissionListTests(PermissionTestCase):
    permission = perms.SessionPermissionList()

    def test_subordinate_can_create_a_session_with_an_approved_manager(self):
        request = make_request(self.sub, 'POST', {'manager_id': self.manager.id})
        self.assertTrue(self.permission.has_permission(request, None))

    def test_manager_can_create_a_session_with_an_approved_subordinate(self):
        request = make_request(self.manager, 'POST', {'subordinate_id': self.sub.id})
        self.assertTrue(self.permission.has_permission(request, None))

    def test_session_with_a_manager_who_is_not_approved_is_refused(self):
        request = make_request(self.plain, 'POST', {'manager_id': self.manager.id})
        self.assertFalse(self.permission.has_permission(request, None))

    def test_session_with_a_manager_from_another_company_is_refused(self):
        request = make_request(self.outsider, 'POST', {'manager_id': self.manager.id})
        self.assertFalse(self.permission.has_permission(request, None))

    def test_session_with_a_subordinate_who_is_not_approved_is_refused(self):
        request = make_request(self.manager, 'POST', {'subordinate_id': self.plain.id})
        self.assertFalse(self.permission.has_permission(request, None))

    def test_manager_cannot_set_the_subordinate_rating_when_creating(self):
        request = make_request(
            self.manager, 'POST', {'subordinate_id': self.sub.id, 'subordinate_rating': 3}
        )
        self.assertFalse(self.permission.has_permission(request, None))

    def test_create_without_manager_or_subordinate_is_refused(self):
        request = make_request(self.manager, 'POST', {})
        self.assertFalse(self.permission.has_permission(request, None))

    def test_reading_the_list_is_allowed_and_other_methods_are_not(self):
        self.assertTrue(self.permission.has_permission(make_request(self.plain, 'GET'), None))
        self.assertFalse(self.permission.has_permission(make_request(self.plain, 'PATCH'), None))
        self.assertFalse(self.permission.has_permission(make_request(self.plain, 'DELETE'), None))

    def test_only_the_two_people_in_a_session_can_read_it(self):
        session = SimpleNamespace(manager_id_id=self.manager.id, subordinate_id_id=self.sub.id)
        for user, expected in ((self.manager, True), (self.sub, True), (self.plain, False)):
            with self.subTest(user=user.first_name):
                self.assertEqual(
                    self.permission.has_object_permission(make_request(user, 'GET'), None, session),
                    expected,
                )

    def test_object_permission_does_not_restrict_writes(self):
        # writes are guarded by SessionPermissionDetail, not here
        session = SimpleNamespace(manager_id_id=self.manager.id, subordinate_id_id=self.sub.id)
        self.assertTrue(
            self.permission.has_object_permission(make_request(self.plain, 'PATCH'), None, session)
        )


class SessionPermissionDetailTests(PermissionTestCase):
    permission = perms.SessionPermissionDetail()

    def setUp(self):
        self.session = SimpleNamespace(manager_id_id=self.manager.id, subordinate_id_id=self.sub.id)

    def test_manager_and_subordinate_can_change_their_session(self):
        for user in (self.manager, self.sub):
            with self.subTest(user=user.first_name):
                self.assertTrue(
                    self.permission.has_object_permission(
                        make_request(user, 'PATCH', {'comment': 'x'}), None, self.session
                    )
                )

    def test_someone_outside_the_session_is_refused(self):
        self.assertFalse(
            self.permission.has_object_permission(
                make_request(self.plain, 'PATCH'), None, self.session
            )
        )

    def test_manager_cannot_write_the_subordinate_rating(self):
        request = make_request(self.manager, 'PATCH', {'subordinate_rating': 5})
        self.assertFalse(self.permission.has_object_permission(request, None, self.session))

    def test_subordinate_can_write_their_own_rating(self):
        request = make_request(self.sub, 'PATCH', {'subordinate_rating': 5})
        self.assertTrue(self.permission.has_object_permission(request, None, self.session))


class CsvCreatePermissionTests(PermissionTestCase):
    permission = perms.CsvCreatePermission()

    def test_admin_and_hr_can_upload(self):
        for user in (self.admin, self.hr):
            with self.subTest(user=user.first_name):
                self.assertTrue(self.permission.has_permission(make_request(user, 'POST'), None))

    def test_plain_user_and_anonymous_cannot_upload(self):
        self.assertFalse(self.permission.has_permission(make_request(self.plain, 'POST'), None))
        self.assertFalse(
            self.permission.has_permission(make_request(AnonymousUser(), 'POST'), None)
        )

    def test_reading_is_not_restricted(self):
        self.assertTrue(self.permission.has_permission(make_request(self.plain, 'GET'), None))


class UserBulkActionPermissionTests(PermissionTestCase):
    permission = perms.UserBulkActionPermission()

    def test_admin_can_bulk_activate_any_company(self):
        request = make_request(self.admin, 'PATCH', {'company': str(self.other_company.uuid)})
        self.assertTrue(self.permission.has_permission(request, None))

    def test_hr_can_bulk_activate_only_their_own_company(self):
        own = make_request(self.hr, 'PATCH', {'company': str(self.company.uuid)})
        other = make_request(self.hr, 'PUT', {'company': str(self.other_company.uuid)})
        self.assertTrue(self.permission.has_permission(own, None))
        self.assertFalse(self.permission.has_permission(other, None))

    def test_hr_without_a_company_cannot_bulk_activate(self):
        request = make_request(self.nocompany_hr, 'PATCH', {'company': 'None'})
        self.assertFalse(self.permission.has_permission(request, None))

    def test_hr_can_reactivate(self):
        self.assertTrue(self.permission.has_permission(make_request(self.hr, 'GET'), None))

    def test_plain_user_and_anonymous_are_refused(self):
        self.assertFalse(self.permission.has_permission(make_request(self.plain, 'GET'), None))
        self.assertFalse(self.permission.has_permission(make_request(AnonymousUser(), 'GET'), None))


class UserCreatePermissionTests(PermissionTestCase):
    permission = perms.UserCreatePermission()

    def test_admin_can_create_in_any_company(self):
        request = make_request(self.admin, 'POST', {'company': str(self.other_company.uuid)})
        self.assertTrue(self.permission.has_permission(request, None))

    def test_hr_can_create_only_in_their_company(self):
        own = make_request(self.hr, 'POST', {'company': str(self.company.uuid)})
        other = make_request(self.hr, 'POST', {'company': str(self.other_company.uuid)})
        self.assertTrue(self.permission.has_permission(own, None))
        self.assertFalse(self.permission.has_permission(other, None))

    def test_plain_user_and_anonymous_cannot_create(self):
        self.assertFalse(self.permission.has_permission(make_request(self.plain, 'POST'), None))
        self.assertFalse(
            self.permission.has_permission(make_request(AnonymousUser(), 'POST'), None)
        )

    def test_other_methods_pass_through(self):
        self.assertTrue(self.permission.has_permission(make_request(self.plain, 'GET'), None))


class UserDetailPermissionTests(PermissionTestCase):
    permission = perms.UserDetailPermission()

    def check(self, user, method, target):
        return self.permission.has_object_permission(make_request(user, method), None, target)

    def test_anonymous_can_neither_view_nor_edit(self):
        self.assertFalse(self.check(AnonymousUser(), 'GET', self.sub))
        self.assertFalse(self.check(AnonymousUser(), 'PATCH', self.sub))

    def test_people_in_an_approved_relationship_can_view_each_other(self):
        self.assertTrue(self.check(self.manager, 'GET', self.sub))
        self.assertTrue(self.check(self.sub, 'GET', self.manager))

    def test_user_can_view_themselves(self):
        self.assertTrue(self.check(self.plain, 'GET', self.plain))

    def test_admin_can_view_anyone(self):
        self.assertTrue(self.check(self.admin, 'GET', self.outsider))

    def test_hr_can_view_their_company_but_not_another(self):
        self.assertTrue(self.check(self.hr, 'GET', self.plain))
        self.assertFalse(self.check(self.hr, 'GET', self.outsider))

    def test_unrelated_plain_user_cannot_view(self):
        self.assertFalse(self.check(self.plain, 'GET', self.sub))

    def test_a_pending_relationship_does_not_allow_viewing(self):
        Hierarchy.objects.create(manager=self.plain, subordinate=self.outsider, status='sent')
        self.assertFalse(self.check(self.plain, 'GET', self.outsider))

    def test_admin_can_edit_anyone(self):
        self.assertTrue(self.check(self.admin, 'PATCH', self.outsider))

    def test_hr_can_edit_their_company_but_not_another(self):
        self.assertTrue(self.check(self.hr, 'PATCH', self.plain))
        self.assertFalse(self.check(self.hr, 'PATCH', self.outsider))

    def test_plain_user_can_edit_only_themselves(self):
        self.assertTrue(self.check(self.plain, 'PUT', self.plain))
        self.assertFalse(self.check(self.plain, 'PUT', self.sub))

    def test_anonymous_is_refused_on_edit(self):
        self.assertFalse(self.check(AnonymousUser(), 'PUT', self.sub))

    def test_other_methods_are_left_to_the_view(self):
        self.assertTrue(self.check(self.plain, 'DELETE', self.sub))


class CompanyPermissionTests(PermissionTestCase):
    permission = perms.CompanyPermission()

    def test_only_admin_can_list_companies(self):
        self.assertTrue(self.permission.has_permission(make_request(self.admin, 'GET'), None))
        self.assertFalse(self.permission.has_permission(make_request(self.hr, 'GET'), None))
        self.assertFalse(self.permission.has_permission(make_request(AnonymousUser(), 'GET'), None))

    def test_only_admin_can_create_a_company(self):
        self.assertTrue(self.permission.has_permission(make_request(self.admin, 'POST'), None))
        self.assertFalse(self.permission.has_permission(make_request(self.hr, 'POST'), None))
        self.assertFalse(
            self.permission.has_permission(make_request(AnonymousUser(), 'POST'), None)
        )

    def test_other_methods_pass_through(self):
        self.assertTrue(self.permission.has_permission(make_request(self.plain, 'DELETE'), None))


class CompanyDetailPermissionTests(PermissionTestCase):
    permission = perms.CompanyDetailPermission()

    def check(self, user, method, company):
        return self.permission.has_object_permission(make_request(user, method), None, company)

    def test_admin_can_view_any_company(self):
        self.assertTrue(self.check(self.admin, 'GET', self.other_company))

    def test_member_can_view_their_own_company_only(self):
        self.assertTrue(self.check(self.plain, 'GET', self.company))
        self.assertFalse(self.check(self.plain, 'GET', self.other_company))

    def test_anonymous_cannot_view(self):
        self.assertFalse(self.check(AnonymousUser(), 'GET', self.company))

    def test_only_admin_can_edit_or_delete(self):
        for method in ('PATCH', 'PUT', 'DELETE'):
            with self.subTest(method=method):
                self.assertTrue(self.check(self.admin, method, self.company))
                self.assertFalse(self.check(self.hr, method, self.company))
                self.assertFalse(self.check(AnonymousUser(), method, self.company))

    def test_post_on_a_company_is_refused(self):
        self.assertFalse(self.check(self.admin, 'POST', self.company))


class HierarchyPermissionTests(PermissionTestCase):
    permission = perms.HierarchyPermission()

    def test_reading_and_other_methods_are_allowed(self):
        self.assertTrue(self.permission.has_permission(make_request(self.plain, 'GET'), None))
        self.assertTrue(self.permission.has_permission(make_request(self.plain, 'PATCH'), None))

    def test_request_to_a_manager_in_the_same_company_is_allowed(self):
        request = make_request(self.plain, 'POST', {'manager': self.manager.pk})
        self.assertTrue(self.permission.has_permission(request, None))

    def test_request_to_a_manager_in_another_company_is_refused(self):
        request = make_request(self.plain, 'POST', {'manager': self.outsider.pk})
        self.assertFalse(self.permission.has_permission(request, None))

    def test_request_to_a_subordinate_in_the_same_company_is_allowed(self):
        request = make_request(self.plain, 'POST', {'subordinate': self.sub.pk})
        self.assertTrue(self.permission.has_permission(request, None))

    def test_request_to_a_subordinate_in_another_company_is_refused(self):
        request = make_request(self.plain, 'POST', {'subordinate': self.outsider.pk})
        self.assertFalse(self.permission.has_permission(request, None))

    def test_request_to_an_unknown_user_is_left_to_the_view(self):
        for field in ('manager', 'subordinate'):
            with self.subTest(field=field):
                request = make_request(self.plain, 'POST', {field: 999999})
                self.assertTrue(self.permission.has_permission(request, None))

    def test_request_naming_nobody_is_left_to_the_view(self):
        self.assertTrue(self.permission.has_permission(make_request(self.plain, 'POST', {}), None))


class DashboardPermissionTests(PermissionTestCase):
    def test_dashboard_group_member_is_allowed(self):
        permission = perms.DashboardDefaultPermission()
        self.assertTrue(permission.has_permission(make_request(self.dashboard), None))

    def test_user_without_groups_is_refused(self):
        permission = perms.DashboardDefaultPermission()
        self.assertFalse(permission.has_permission(make_request(self.plain), None))

    def test_member_of_another_group_is_refused(self):
        permission = perms.DashboardDefaultPermission()
        self.assertFalse(permission.has_permission(make_request(self.hr), None))


class StatisticsDataPermissionTests(PermissionTestCase):
    permission = perms.StatisticsDataPermission()

    def allowed(self, user, uuid_value=None):
        view = make_view(**({'uuid': uuid_value} if uuid_value is not None else {}))
        return self.permission.has_permission(make_request(user), view)

    def test_without_a_target_it_follows_the_dashboard_rule(self):
        self.assertTrue(self.allowed(self.dashboard))
        self.assertFalse(self.allowed(self.plain))

    def test_dashboard_user_can_see_anyone_in_the_url(self):
        self.assertTrue(self.allowed(self.dashboard, str(self.sub.uuid)))

    def test_manager_can_see_their_subordinate(self):
        self.assertTrue(self.allowed(self.manager, str(self.sub.uuid)))

    def test_user_can_see_their_own_stats(self):
        self.assertTrue(self.allowed(self.plain, str(self.plain.uuid)))

    def test_user_cannot_see_someone_they_do_not_manage(self):
        self.assertFalse(self.allowed(self.plain, str(self.sub.uuid)))

    def test_subordinate_cannot_see_their_manager(self):
        self.assertFalse(self.allowed(self.sub, str(self.manager.uuid)))

    def test_unknown_uuid_is_left_to_the_view_to_report(self):
        self.assertTrue(self.allowed(self.plain, str(uuid.uuid4())))


class CompanyUsersPermissionTests(PermissionTestCase):
    permission = perms.CompanyUsersPermission()

    def check(self, user, method, company):
        return self.permission.has_object_permission(make_request(user, method), None, company)

    def test_admin_can_read_and_delete_in_any_company(self):
        for method in ('GET', 'DELETE'):
            with self.subTest(method=method):
                self.assertTrue(self.check(self.admin, method, self.other_company))

    def test_hr_can_read_and_delete_only_in_their_company(self):
        for method in ('GET', 'DELETE'):
            with self.subTest(method=method):
                self.assertTrue(self.check(self.hr, method, self.company))
                self.assertFalse(self.check(self.hr, method, self.other_company))

    def test_plain_user_is_refused_even_in_their_company(self):
        self.assertFalse(self.check(self.plain, 'GET', self.company))
        self.assertFalse(self.check(self.plain, 'DELETE', self.company))

    def test_other_methods_pass_through(self):
        self.assertTrue(self.check(self.plain, 'PATCH', self.company))


class RelationshipPermissionTests(PermissionTestCase):
    permission = perms.RelationshipPermission()

    def setUp(self):
        # the manager asked to be the manager, so the subordinate is the one who may approve
        self.relationship = SimpleNamespace(
            manager_id=self.manager.id, subordinate_id=self.sub.id, requester_id=self.manager.id
        )

    def check(self, user, method='PATCH', data=None):
        return self.permission.has_object_permission(
            make_request(user, method, data), None, self.relationship
        )

    def test_the_other_side_can_approve(self):
        self.assertTrue(self.check(self.sub, data={'status': 'approved'}))

    def test_requester_cannot_approve_their_own_request(self):
        self.assertFalse(self.check(self.manager, data={'status': 'approved'}))

    def test_requester_can_still_reject_or_withdraw(self):
        self.assertTrue(self.check(self.manager, data={'status': 'rejected'}))

    def test_someone_outside_the_relationship_is_refused(self):
        self.assertFalse(self.check(self.plain, data={'status': 'rejected'}))

    def test_reading_is_not_restricted(self):
        self.assertTrue(self.check(self.plain, 'GET'))


class SessionMemoPermissionTests(PermissionTestCase):
    permission = perms.SessionMemoPermission()

    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        cls.session = Session.objects.create(
            manager_id=cls.manager, subordinate_id=cls.sub, date='2019-03-03'
        )

    def create_request(self, user, session_value):
        return make_request(user, 'POST', {'session': session_value})

    def test_people_in_the_session_can_add_a_memo(self):
        for user in (self.manager, self.sub):
            with self.subTest(user=user.first_name):
                request = self.create_request(user, str(self.session.uuid))
                self.assertTrue(self.permission.has_permission(request, make_view('create')))

    def test_outsider_cannot_add_a_memo(self):
        request = self.create_request(self.plain, str(self.session.uuid))
        self.assertFalse(self.permission.has_permission(request, make_view('create')))

    def test_memo_for_a_missing_session_is_refused(self):
        request = self.create_request(self.manager, str(uuid.uuid4()))
        self.assertFalse(self.permission.has_permission(request, make_view('create')))

    def test_memo_with_a_malformed_session_id_is_refused(self):
        request = self.create_request(self.manager, 'not-a-uuid')
        self.assertFalse(self.permission.has_permission(request, make_view('create')))

    def test_other_actions_pass_through(self):
        request = make_request(self.plain, 'GET')
        self.assertTrue(self.permission.has_permission(request, make_view('retrieve')))

    def test_only_people_in_the_session_can_read_its_memo(self):
        memo = SimpleNamespace(session=self.session)
        for user, expected in ((self.manager, True), (self.sub, True), (self.plain, False)):
            with self.subTest(user=user.first_name):
                self.assertEqual(
                    self.permission.has_object_permission(make_request(user), None, memo), expected
                )

    def test_a_missing_memo_is_left_to_the_view(self):
        self.assertTrue(self.permission.has_object_permission(make_request(self.plain), None, None))


class CompanyIpPermissionTests(PermissionTestCase):
    list_permission = perms.CompanyIpListPermission()
    create_permission = perms.IpCreatePermission()

    def check(self, user, method, ip_row):
        return self.list_permission.has_object_permission(make_request(user, method), None, ip_row)

    def test_admin_can_read_and_change_any_ip_row(self):
        row = SimpleNamespace(company=self.other_company)
        for method in ('GET', 'PATCH', 'DELETE'):
            with self.subTest(method=method):
                self.assertTrue(self.check(self.admin, method, row))

    def test_hr_can_read_and_change_rows_of_their_company_only(self):
        own = SimpleNamespace(company=self.company)
        other = SimpleNamespace(company=self.other_company)
        for method in ('GET', 'PUT', 'DELETE'):
            with self.subTest(method=method):
                self.assertTrue(self.check(self.hr, method, own))
                self.assertFalse(self.check(self.hr, method, other))

    def test_plain_user_and_anonymous_are_refused(self):
        row = SimpleNamespace(company=self.company)
        for method in ('GET', 'PATCH', 'DELETE'):
            with self.subTest(method=method):
                self.assertFalse(self.check(self.plain, method, row))
                self.assertFalse(self.check(AnonymousUser(), method, row))

    def test_post_on_a_row_is_left_to_the_view(self):
        self.assertTrue(self.check(self.plain, 'POST', SimpleNamespace(company=self.company)))

    def test_admin_can_create_a_row_for_any_company(self):
        request = make_request(self.admin, 'POST', {'company': str(self.other_company.uuid)})
        self.assertTrue(self.create_permission.has_permission(request, None))

    def test_hr_can_create_a_row_only_for_their_company(self):
        own = make_request(self.hr, 'POST', {'company': str(self.company.uuid)})
        other = make_request(self.hr, 'POST', {'company': str(self.other_company.uuid)})
        self.assertTrue(self.create_permission.has_permission(own, None))
        self.assertFalse(self.create_permission.has_permission(other, None))

    def test_plain_user_and_anonymous_cannot_create_a_row(self):
        self.assertFalse(
            self.create_permission.has_permission(make_request(self.plain, 'POST'), None)
        )
        self.assertFalse(
            self.create_permission.has_permission(make_request(AnonymousUser(), 'POST'), None)
        )

    def test_reading_the_collection_is_not_restricted_here(self):
        self.assertTrue(
            self.create_permission.has_permission(make_request(self.plain, 'GET'), None)
        )


class CompanyIpPermissionOnACompanyTests(PermissionTestCase):
    """CompanyIpDetail checks the permission against the company itself, not an ip row."""

    permission = perms.CompanyIpListPermission()

    def check(self, user, company):
        return self.permission.has_object_permission(make_request(user, 'GET'), None, company)

    def test_hr_can_view_their_own_company(self):
        self.assertTrue(self.check(self.hr, self.company))

    def test_hr_cannot_view_another_company(self):
        self.assertFalse(self.check(self.hr, self.other_company))

    def test_admin_can_view_any_company(self):
        self.assertTrue(self.check(self.admin, self.other_company))

    def test_plain_user_cannot_view_a_company(self):
        self.assertFalse(self.check(self.plain, self.company))
