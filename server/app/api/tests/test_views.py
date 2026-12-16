"""Endpoint tests for the parts of api/views.py the other test modules do not reach.

Covers account lockout and login refusals, the password and language endpoints,
hierarchy requests and their status changes, resend invite, translation catalogs,
company bulk delete, and the small helper endpoints (timezones, token check, IP check).
"""

import datetime
import uuid

from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.core import mail

from api.models import Company, CompanyIpList
from api.utils import TokenGenerator
from users.models import Hierarchy

from .base_test import BaseTestCase

PASSWORD = 'test1234'


class ViewTestCase(BaseTestCase):
    """Two companies and a handful of users, rebuilt for every test."""

    def setUp(self):
        today = datetime.date.today()
        base = {'from_date': today, 'to_date': today + datetime.timedelta(days=365), 'volume': 20}
        self.company = Company.objects.create(name='Views Company', enable_login_uuid=False, **base)
        self.other_company = Company.objects.create(
            name='Views Other', enable_login_uuid=False, **base
        )
        self.admin = self.make_user('admin@views.test', self.company, 'demo_admin')
        self.manager = self.make_user('manager@views.test', self.company)
        self.sub = self.make_user('sub@views.test', self.company)
        self.plain = self.make_user('plain@views.test', self.company)
        self.outsider = self.make_user('outsider@views.test', self.other_company)

    def make_user(self, email, company, group=None, **extra):
        user = get_user_model().objects.create_user(
            email=email,
            username=email,
            password=PASSWORD,
            is_activated='active',
            company=company,
            first_name=email.split('@')[0].title(),
            last_name='Views',
            **extra,
        )
        if group:
            user.groups.add(Group.objects.get(name=group))
        return user

    def login_as(self, user):
        self.login(user.email, PASSWORD)


class LoginRefusalTests(ViewTestCase):
    path = '/api/v1/login/'

    def attempt(self, password=PASSWORD, email='plain@views.test'):
        return self.client.post(
            self.path, {'email': email, 'password': password, 'isAdmin': 'False'}
        )

    def test_wrong_password_counts_a_failed_attempt(self):
        response = self.attempt('wrong-password')
        self.plain.refresh_from_db()
        self.assertEqual(response.status_code, 401)
        self.assertEqual(self.plain.no_login_attempt, 1)
        self.assertEqual(self.plain.lock_status, 'UNLOCKED')

    def test_successful_login_resets_the_failed_attempts(self):
        self.attempt('wrong-password')
        self.attempt('wrong-password')
        response = self.attempt()
        self.plain.refresh_from_db()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.plain.no_login_attempt, 0)

    def test_fifth_failed_attempt_locks_the_account_and_emails_the_user(self):
        for _ in range(4):
            self.attempt('wrong-password')
        response = self.attempt('wrong-password')
        self.plain.refresh_from_db()
        self.assertEqual(response.status_code, 401)
        self.assertEqual(self.plain.lock_status, 'LOCKED')
        self.assertEqual([m.to for m in mail.outbox], [['plain@views.test']])

    def test_locked_account_is_refused_even_with_the_right_password(self):
        self.plain.lock_status = 'LOCKED'
        self.plain.save()
        response = self.attempt()
        self.assertEqual(response.status_code, 401)
        self.assertNotIn('access', response.data)

    def test_user_who_is_not_activated_cannot_log_in(self):
        self.plain.is_activated = 'not_yet_active'
        self.plain.save()
        response = self.attempt()
        self.assertEqual(response.status_code, 401)
        self.assertNotIn('access', response.data)

    def test_login_from_an_address_outside_the_company_ip_list_is_forbidden(self):
        CompanyIpList.objects.create(company=self.company, ip_address='10.9.8.7')
        response = self.attempt()
        self.assertEqual(response.status_code, 403)

    def test_login_from_an_address_on_the_company_ip_list_works(self):
        CompanyIpList.objects.create(company=self.company, ip_address='127.0.0.1')
        self.assertEqual(self.attempt().status_code, 200)

    def test_login_for_a_user_of_an_expired_company_is_refused(self):
        self.company.to_date = datetime.date.today() - datetime.timedelta(days=2)
        self.company.save()
        self.assertEqual(self.attempt().status_code, 401)


class LoginWithEmployeeIdRefusalTests(ViewTestCase):
    def setUp(self):
        super().setUp()
        self.company.enable_login_uuid = True
        self.company.save()
        self.plain.employee_id = 'EMP-1'
        self.plain.save()
        self.path = f'/api/v1/login/{self.company.uuid}/'

    def attempt(self, password=PASSWORD):
        return self.client.post(
            self.path, {'employee_id': 'EMP-1', 'password': password, 'isAdmin': 'False'}
        )

    def test_right_employee_id_and_password_log_in(self):
        self.assertEqual(self.attempt().status_code, 200)

    def test_fifth_failed_attempt_locks_the_account_and_emails_the_user(self):
        for _ in range(5):
            response = self.attempt('wrong-password')
        self.plain.refresh_from_db()
        self.assertEqual(response.status_code, 401)
        self.assertEqual(self.plain.lock_status, 'LOCKED')
        self.assertEqual([m.to for m in mail.outbox], [['plain@views.test']])

    def test_locked_account_is_refused_even_with_the_right_password(self):
        self.plain.lock_status = 'LOCKED'
        self.plain.save()
        self.assertEqual(self.attempt().status_code, 401)

    def test_user_who_is_not_activated_cannot_log_in(self):
        self.plain.is_activated = 'not_yet_active'
        self.plain.save()
        response = self.attempt()
        self.assertEqual(response.status_code, 401)
        self.assertNotIn('access', response.data)


class PasswordEndpointTests(ViewTestCase):
    new_password = 'Br4nd-New!pw'

    def test_reset_request_emails_the_user_a_link(self):
        response = self.client.post(
            '/api/v1/password/reset_request/',
            {'email': 'plain@views.test', 'bounceback_url': 'client'},
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual([m.to for m in mail.outbox], [['plain@views.test']])
        self.assertIn('/reset_confirm/', mail.outbox[0].body)

    def test_reset_request_for_an_unknown_email_is_a_validation_error(self):
        response = self.client.post(
            '/api/v1/password/reset_request/',
            {'email': 'nobody@views.test', 'bounceback_url': 'client'},
        )
        self.assertEqual(response.status_code, 400)
        self.assertEqual(mail.outbox, [])

    def test_reset_request_is_refused_for_a_user_who_is_not_activated(self):
        self.plain.is_activated = 'not_yet_active'
        self.plain.save()
        response = self.client.post(
            '/api/v1/password/reset_request/',
            {'email': 'plain@views.test', 'bounceback_url': 'client'},
        )
        self.assertEqual(response.status_code, 400)
        self.assertEqual(mail.outbox, [])

    def confirm(self, **overrides):
        payload = {
            'userid': str(self.plain.uuid),
            'token': TokenGenerator().make_token(self.plain),
            'password': self.new_password,
            'password_confirm': self.new_password,
        }
        payload.update(overrides)
        return self.client.post('/api/v1/password/reset/', payload)

    def test_reset_confirm_sets_the_password_and_returns_tokens(self):
        response = self.confirm()
        self.assertEqual(response.status_code, 200)
        self.assertIn('access', response.data)
        self.assertIn('refresh', response.data)
        self.plain.refresh_from_db()
        self.assertTrue(self.plain.check_password(self.new_password))

    def test_reset_confirm_unlocks_a_locked_account(self):
        self.plain.lock_status = 'LOCKED'
        self.plain.no_login_attempt = 5
        self.plain.save()
        token = TokenGenerator().make_token(self.plain)
        self.assertEqual(self.confirm(token=token).status_code, 200)
        self.plain.refresh_from_db()
        self.assertEqual((self.plain.lock_status, self.plain.no_login_attempt), ('UNLOCKED', 0))

    def test_reset_confirm_with_a_wrong_token_changes_nothing(self):
        response = self.confirm(token='not-a-real-token')
        self.assertEqual(response.status_code, 400)
        self.plain.refresh_from_db()
        self.assertTrue(self.plain.check_password(PASSWORD))

    def test_reset_confirm_with_an_unknown_user_is_refused(self):
        self.assertEqual(self.confirm(userid=str(uuid.uuid4())).status_code, 400)

    def test_reset_confirm_with_mismatched_passwords_is_refused(self):
        self.assertEqual(self.confirm(password_confirm='something-else-1!').status_code, 400)

    def test_reset_confirm_rejects_a_short_password(self):
        self.assertEqual(self.confirm(password='Ab1!', password_confirm='Ab1!').status_code, 400)

    def test_reset_confirm_does_not_need_a_login(self):
        self.client.credentials()
        self.assertEqual(self.confirm().status_code, 200)

    def test_change_password_with_the_right_old_password_works(self):
        self.login_as(self.plain)
        response = self.client.post(
            '/api/v1/password/change/',
            {
                'old_password': PASSWORD,
                'password': self.new_password,
                'password_confirm': self.new_password,
            },
        )
        self.assertEqual(response.status_code, 200)
        self.plain.refresh_from_db()
        self.assertTrue(self.plain.check_password(self.new_password))

    def test_change_password_with_a_wrong_old_password_changes_nothing(self):
        self.login_as(self.plain)
        response = self.client.post(
            '/api/v1/password/change/',
            {
                'old_password': 'not-my-password',
                'password': self.new_password,
                'password_confirm': self.new_password,
            },
        )
        self.assertEqual(response.status_code, 400)
        self.plain.refresh_from_db()
        self.assertTrue(self.plain.check_password(PASSWORD))

    def test_change_password_requires_a_login(self):
        response = self.client.post(
            '/api/v1/password/change/',
            {
                'old_password': PASSWORD,
                'password': self.new_password,
                'password_confirm': self.new_password,
            },
        )
        self.assertEqual(response.status_code, 401)


class LanguageEndpointTests(ViewTestCase):
    def test_user_can_change_their_language(self):
        self.login_as(self.plain)
        response = self.client.patch('/api/v1/change_language/', {'language': 'ja'})
        self.assertEqual(response.status_code, 200)
        self.plain.refresh_from_db()
        self.assertEqual(self.plain.language, 'ja')

    def test_unsupported_language_is_refused_and_not_saved(self):
        self.login_as(self.plain)
        response = self.client.patch('/api/v1/change_language/', {'language': 'xx'})
        self.assertEqual(response.status_code, 400)
        self.plain.refresh_from_db()
        self.assertNotEqual(self.plain.language, 'xx')

    def test_changing_language_requires_a_login(self):
        response = self.client.patch('/api/v1/change_language/', {'language': 'ja'})
        self.assertEqual(response.status_code, 401)

    def test_language_list_returns_every_configured_language(self):
        self.login_as(self.plain)
        response = self.client.get('/api/v1/language_list/')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data, dict(settings.LANGUAGES))

    def test_language_list_requires_a_login(self):
        self.assertEqual(self.client.get('/api/v1/language_list/').status_code, 401)


class TranslationEndpointTests(ViewTestCase):
    def test_script_endpoint_serves_javascript_without_a_login(self):
        response = self.client.get('/api/v1/jsi18n_script/')
        self.assertEqual(response.status_code, 200)
        self.assertIn('javascript', response['Content-Type'])

    def test_data_endpoint_serves_the_requested_language_without_a_login(self):
        response = self.client.get('/api/v1/jsi18n_data/?language=ja')
        self.assertEqual(response.status_code, 200)
        self.assertIn('catalog', response.json())

    def test_data_endpoint_falls_back_when_the_language_is_unknown(self):
        response = self.client.get('/api/v1/jsi18n_data/?language=xx')
        self.assertEqual(response.status_code, 200)
        self.assertIn('catalog', response.json())


class HierarchyRequestTests(ViewTestCase):
    path = '/api/v1/request/'

    def test_asking_someone_to_be_your_manager_creates_a_pending_request_and_emails_them(self):
        self.login_as(self.sub)
        response = self.client.post(self.path, {'manager': self.manager.id})
        self.assertEqual(response.status_code, 201)
        row = Hierarchy.objects.get(manager=self.manager, subordinate=self.sub)
        self.assertEqual((row.status, row.requester_id), ('sent', self.sub.id))
        self.assertEqual([m.to for m in mail.outbox], [['manager@views.test']])
        self.assertIn('Sub Views', mail.outbox[0].subject)

    def test_asking_someone_to_be_your_subordinate_creates_a_pending_request(self):
        self.login_as(self.manager)
        response = self.client.post(self.path, {'subordinate': self.sub.id})
        self.assertEqual(response.status_code, 201)
        row = Hierarchy.objects.get(manager=self.manager, subordinate=self.sub)
        self.assertEqual((row.status, row.requester_id), ('sent', self.manager.id))
        self.assertEqual([m.to for m in mail.outbox], [['sub@views.test']])

    def test_email_uses_the_language_of_the_person_asked(self):
        self.manager.language = 'en'
        self.manager.save()
        self.login_as(self.sub)
        self.client.post(self.path, {'manager': self.manager.id})
        self.assertIn('has requested to be your subordinate', mail.outbox[0].subject)

    def test_sending_both_manager_and_subordinate_is_refused(self):
        self.login_as(self.plain)
        response = self.client.post(
            self.path, {'manager': self.manager.id, 'subordinate': self.sub.id}
        )
        self.assertEqual(response.status_code, 400)
        self.assertFalse(Hierarchy.objects.exists())

    def test_sending_neither_manager_nor_subordinate_is_refused(self):
        self.login_as(self.plain)
        response = self.client.post(self.path, {})
        self.assertEqual(response.status_code, 400)
        self.assertEqual(mail.outbox, [])

    def test_a_second_pending_request_between_the_same_people_is_refused(self):
        self.login_as(self.sub)
        self.client.post(self.path, {'manager': self.manager.id})
        response = self.client.post(self.path, {'manager': self.manager.id})
        self.assertEqual(response.status_code, 400)
        self.assertEqual(Hierarchy.objects.count(), 1)

    def test_requesting_someone_from_another_company_is_forbidden(self):
        self.login_as(self.sub)
        response = self.client.post(self.path, {'manager': self.outsider.id})
        self.assertEqual(response.status_code, 403)
        self.assertFalse(Hierarchy.objects.exists())

    def test_requesting_needs_a_login(self):
        self.assertEqual(self.client.post(self.path, {'manager': self.manager.id}).status_code, 401)


class ChangeStatusTests(ViewTestCase):
    def setUp(self):
        super().setUp()
        # manager asked to manage sub, so only sub may approve
        self.relationship = Hierarchy.objects.create(
            manager=self.manager, subordinate=self.sub, requester=self.manager, status='sent'
        )

    def patch_as(self, user, other, status_value):
        self.login_as(user)
        return self.client.patch(f'/api/v1/request/{other.id}/', {'status': status_value})

    def test_the_other_side_can_approve_and_the_requester_is_emailed(self):
        response = self.patch_as(self.sub, self.manager, 'approved')
        self.relationship.refresh_from_db()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.relationship.status, 'approved')
        self.assertEqual([m.to for m in mail.outbox], [['manager@views.test']])

    def test_approval_by_the_manager_side_emails_the_subordinate(self):
        # sub asked to be managed, so the manager approves
        Hierarchy.objects.all().delete()
        Hierarchy.objects.create(
            manager=self.manager, subordinate=self.sub, requester=self.sub, status='sent'
        )
        response = self.patch_as(self.manager, self.sub, 'approved')
        self.assertEqual(response.status_code, 200)
        self.assertEqual([m.to for m in mail.outbox], [['sub@views.test']])

    def test_the_requester_cannot_approve_their_own_request(self):
        response = self.patch_as(self.manager, self.sub, 'approved')
        self.relationship.refresh_from_db()
        self.assertEqual(response.status_code, 403)
        self.assertEqual(self.relationship.status, 'sent')

    def test_either_side_can_reject(self):
        response = self.patch_as(self.sub, self.manager, 'rejected')
        self.relationship.refresh_from_db()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.relationship.status, 'rejected')
        self.assertEqual(mail.outbox, [])

    def test_any_status_other_than_approved_or_rejected_is_refused(self):
        response = self.patch_as(self.sub, self.manager, 'sent')
        self.relationship.refresh_from_db()
        self.assertEqual(response.status_code, 400)
        self.assertEqual(self.relationship.status, 'sent')

    def test_a_missing_relationship_is_a_validation_error(self):
        response = self.patch_as(self.plain, self.manager, 'approved')
        self.assertEqual(response.status_code, 400)

    def test_a_rejected_relationship_can_no_longer_be_changed(self):
        self.patch_as(self.sub, self.manager, 'rejected')
        response = self.patch_as(self.sub, self.manager, 'approved')
        self.assertEqual(response.status_code, 400)

    def test_two_open_requests_between_the_same_people_is_reported_as_an_integrity_error(self):
        Hierarchy.objects.create(
            manager=self.sub, subordinate=self.manager, requester=self.sub, status='sent'
        )
        response = self.patch_as(self.sub, self.manager, 'approved')
        self.assertEqual(response.status_code, 400)
        self.assertIn('integrity', str(response.data['detail']).lower())

    def test_changing_status_needs_a_login(self):
        response = self.client.patch(f'/api/v1/request/{self.manager.id}/', {'status': 'approved'})
        self.assertEqual(response.status_code, 401)


class ResendInviteTests(ViewTestCase):
    def setUp(self):
        super().setUp()
        Hierarchy.objects.create(
            manager=self.manager, subordinate=self.sub, requester=self.manager, status='sent'
        )

    def resend(self, user, other):
        self.login_as(user)
        return self.client.patch(f'/api/v1/resend_invite/{other.id}/')

    def test_manager_resending_emails_the_subordinate(self):
        response = self.resend(self.manager, self.sub)
        self.assertEqual(response.status_code, 200)
        self.assertEqual([m.to for m in mail.outbox], [['sub@views.test']])

    def test_subordinate_resending_emails_the_manager(self):
        response = self.resend(self.sub, self.manager)
        self.assertEqual(response.status_code, 200)
        self.assertEqual([m.to for m in mail.outbox], [['manager@views.test']])

    def test_resending_without_a_request_is_a_validation_error(self):
        response = self.resend(self.plain, self.manager)
        self.assertEqual(response.status_code, 400)
        self.assertEqual(mail.outbox, [])

    def test_a_rejected_request_cannot_be_resent(self):
        Hierarchy.objects.all().update(status='rejected')
        response = self.resend(self.manager, self.sub)
        self.assertEqual(response.status_code, 400)
        self.assertEqual(mail.outbox, [])

    def test_two_open_requests_between_the_same_people_is_reported_as_an_integrity_error(self):
        Hierarchy.objects.create(
            manager=self.sub, subordinate=self.manager, requester=self.sub, status='sent'
        )
        response = self.resend(self.manager, self.sub)
        self.assertEqual(response.status_code, 400)
        self.assertEqual(mail.outbox, [])

    def test_resending_needs_a_login(self):
        self.assertEqual(
            self.client.patch(f'/api/v1/resend_invite/{self.sub.id}/').status_code, 401
        )


class ProfileDetailTests(ViewTestCase):
    def test_user_with_no_relationships_gets_their_own_profile(self):
        self.login_as(self.plain)
        response = self.client.get('/api/v1/profile/')
        self.assertEqual(response.status_code, 200)
        self.assertEqual((response.data['manager'], response.data['subordinate']), ([], []))
        self.assertIn('profile', response.data)

    def test_user_with_a_relationship_still_gets_a_profile(self):
        Hierarchy.objects.create(
            manager=self.manager, subordinate=self.sub, requester=self.sub, status='approved'
        )
        self.login_as(self.sub)
        response = self.client.get('/api/v1/profile/')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data['manager']), 1)

    def test_profile_needs_a_login(self):
        self.assertEqual(self.client.get('/api/v1/profile/').status_code, 401)


class UserSearchEdgeTests(ViewTestCase):
    def test_user_without_a_company_finds_nobody(self):
        loner = self.make_user('loner@views.test', None)
        self.login_as(loner)
        response = self.client.post('/api/v1/search/user/', {'text': 'views'}, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertEqual((response.data['result_count'], response.data['results']), (0, []))


class CompanyBulkDeleteTests(ViewTestCase):
    path = '/api/v1/company/delete/'

    def test_admin_can_delete_the_companies_named_in_the_filter(self):
        self.login_as(self.admin)
        response = self.client.delete(f'{self.path}?uuid={self.other_company.uuid}')
        self.assertEqual(response.status_code, 204)
        self.assertFalse(Company.objects.filter(pk=self.other_company.pk).exists())
        self.assertTrue(Company.objects.filter(pk=self.company.pk).exists())

    def test_deleting_without_a_filter_is_refused_and_deletes_nothing(self):
        self.login_as(self.admin)
        response = self.client.delete(self.path)
        self.assertEqual(response.status_code, 400)
        self.assertEqual(
            Company.objects.filter(pk__in=[self.company.pk, self.other_company.pk]).count(), 2
        )

    def test_admin_cannot_delete_their_own_company(self):
        self.login_as(self.admin)
        response = self.client.delete(
            f'{self.path}?uuid={self.company.uuid},{self.other_company.uuid}'
        )
        self.assertEqual(response.status_code, 400)
        self.assertEqual(
            Company.objects.filter(pk__in=[self.company.pk, self.other_company.pk]).count(), 2
        )

    def test_a_user_with_no_role_cannot_delete_a_company(self):
        self.login_as(self.plain)
        response = self.client.delete(f'{self.path}?uuid={self.other_company.uuid}')
        self.assertEqual(response.status_code, 403)
        self.assertTrue(Company.objects.filter(pk=self.other_company.pk).exists())

    def test_deleting_without_a_filter_is_refused_before_any_permission_check(self):
        hr = self.make_user('hr2@views.test', self.company, 'hr_user')
        self.login_as(hr)
        self.assertEqual(self.client.delete(self.path).status_code, 400)

    def test_non_admin_cannot_delete_a_company(self):
        hr = self.make_user('hr@views.test', self.company, 'hr_user')
        self.login_as(hr)
        response = self.client.delete(f'{self.path}?uuid={self.other_company.uuid}')
        self.assertEqual(response.status_code, 403)
        self.assertTrue(Company.objects.filter(pk=self.other_company.pk).exists())


class CompanyUsersEdgeTests(ViewTestCase):
    def path(self):
        return f'/api/v1/company/{self.company.uuid}/users/'

    def test_admin_can_filter_users_by_activation_status(self):
        pending = self.make_user('pending@views.test', self.company)
        pending.is_activated = 'not_yet_active'
        pending.save()
        self.login_as(self.admin)
        response = self.client.get(self.path() + '?is_activated=not_yet_active')
        self.assertEqual(response.status_code, 200)
        self.assertEqual([u['email'] for u in response.data['results']], ['pending@views.test'])

    def test_bulk_delete_without_a_filter_is_refused_and_deletes_nobody(self):
        self.login_as(self.admin)
        before = get_user_model().objects.count()
        response = self.client.delete(self.path())
        self.assertEqual(get_user_model().objects.count(), before)
        self.assertEqual(response.status_code, 400)


class ReactivateEdgeTests(ViewTestCase):
    def test_reactivating_without_a_filter_is_refused(self):
        self.login_as(self.admin)
        response = self.client.get('/api/v1/reactivate_users/')
        self.assertEqual(response.status_code, 400)

    def test_reactivating_yourself_is_refused(self):
        self.login_as(self.admin)
        response = self.client.get(f'/api/v1/reactivate_users/?uuid={self.admin.uuid}')
        self.assertEqual(response.status_code, 400)


class SmallEndpointTests(ViewTestCase):
    def test_timezones_lists_each_zone_with_a_city_and_gmt_offset(self):
        self.plain.language = 'en'
        self.plain.save()
        self.login_as(self.plain)
        response = self.client.get('/api/v1/timezones/')
        self.assertEqual(response.status_code, 200)
        self.assertGreater(len(response.data), 10)
        self.assertEqual(set(response.data[0].keys()), {'timezone', 'closest_city', 'gmt'})
        self.assertNotIn('GMT', [row['closest_city'] for row in response.data])

    def test_timezones_need_a_login(self):
        self.assertEqual(self.client.get('/api/v1/timezones/').status_code, 401)

    def test_token_validate_reports_true_for_a_valid_token_and_works_without_a_login(self):
        payload = {'userid': str(self.plain.uuid), 'token': TokenGenerator().make_token(self.plain)}
        response = self.client.post('/api/v1/token/validate/', payload)
        self.assertEqual(response.status_code, 200)
        self.assertIs(response.data['is_valid'], True)

    def test_token_validate_reports_false_for_a_bad_token(self):
        payload = {'userid': str(self.plain.uuid), 'token': 'garbage'}
        response = self.client.post('/api/v1/token/validate/', payload)
        self.assertEqual(response.status_code, 200)
        self.assertIs(response.data['is_valid'], False)

    def test_ip_check_passes_when_the_company_has_no_ip_list(self):
        self.login_as(self.plain)
        self.assertEqual(self.client.post('/api/v1/ip_check/').status_code, 200)

    def test_ip_check_is_forbidden_from_an_address_not_on_the_list(self):
        self.login_as(self.plain)
        CompanyIpList.objects.create(company=self.company, ip_address='10.9.8.7')
        self.assertEqual(self.client.post('/api/v1/ip_check/').status_code, 403)

    def test_ip_check_needs_a_login(self):
        self.assertEqual(self.client.post('/api/v1/ip_check/').status_code, 401)


class AnonymousAccessTests(ViewTestCase):
    """Every endpoint that is not meant to be public answers 401 without a token, never 500."""

    def test_endpoints_refuse_anonymous_callers_with_401(self):
        calls = (
            ('post', '/api/v1/session/'),
            ('get', '/api/v1/session/'),
            ('get', f'/api/v1/graph/stats/{self.plain.uuid}/'),
            ('get', '/api/v1/graph/stats/'),
            ('post', '/api/v1/session_memo/'),
            ('get', f'/api/v1/session_memo/{uuid.uuid4()}/'),
            ('get', f'/api/v1/company/{self.company.uuid}/'),
            ('post', '/api/v1/request/'),
            ('patch', f'/api/v1/request/{self.manager.id}/'),
        )
        for method, path in calls:
            with self.subTest(method=method, path=path):
                self.assertEqual(
                    getattr(self.client, method)(path, {}, format='json').status_code, 401
                )


class CompanyIpDetailTests(ViewTestCase):
    def path(self, company):
        return f'/api/v1/company/{company.uuid}/ip/'

    def test_hr_can_list_the_ip_addresses_of_their_own_company(self):
        hr = self.make_user('hr@views.test', self.company, 'hr_user')
        CompanyIpList.objects.create(company=self.company, ip_address='127.0.0.1')
        self.login_as(hr)
        response = self.client.get(self.path(self.company))
        self.assertEqual(response.status_code, 200)
        self.assertEqual([row['ip_address'] for row in response.data['results']], ['127.0.0.1'])

    def test_hr_cannot_list_the_ip_addresses_of_another_company(self):
        hr = self.make_user('hr@views.test', self.company, 'hr_user')
        self.login_as(hr)
        self.assertEqual(self.client.get(self.path(self.other_company)).status_code, 403)

    def test_plain_user_cannot_list_ip_addresses(self):
        self.login_as(self.plain)
        self.assertEqual(self.client.get(self.path(self.company)).status_code, 403)

    def test_admin_can_list_ip_addresses_of_any_company(self):
        self.login_as(self.admin)
        self.assertEqual(self.client.get(self.path(self.other_company)).status_code, 200)


class MalformedInputTests(ViewTestCase):
    """Bad ids and bad filters are client errors, not crashes."""

    def test_bulk_deletes_and_reactivate_reject_a_malformed_uuid_filter(self):
        self.login_as(self.admin)
        for method, path in (
            ('delete', '/api/v1/company/delete/?uuid=nope'),
            ('delete', f'/api/v1/company/{self.company.uuid}/users/?uuid=nope'),
            ('delete', f'/api/v1/company/{self.company.uuid}/users/?uuid=,'),
            ('get', '/api/v1/reactivate_users/?uuid=nope'),
        ):
            with self.subTest(path=path):
                self.assertEqual(getattr(self.client, method)(path).status_code, 400)
        self.assertTrue(Company.objects.filter(pk=self.other_company.pk).exists())

    def test_request_to_an_unknown_user_is_a_404(self):
        self.login_as(self.plain)
        for field in ('manager', 'subordinate'):
            with self.subTest(field=field):
                response = self.client.post('/api/v1/request/', {field: 999999})
                self.assertEqual(response.status_code, 404)
        self.assertFalse(Hierarchy.objects.exists())

    def test_request_to_a_malformed_user_id_is_a_404(self):
        self.login_as(self.plain)
        self.assertEqual(self.client.post('/api/v1/request/', {'manager': 'abc'}).status_code, 404)

    def test_status_change_and_resend_for_an_unknown_user_are_404(self):
        self.login_as(self.plain)
        self.assertEqual(
            self.client.patch('/api/v1/request/999999/', {'status': 'approved'}).status_code, 404
        )
        self.assertEqual(self.client.patch('/api/v1/resend_invite/999999/').status_code, 404)
        self.assertEqual(mail.outbox, [])
