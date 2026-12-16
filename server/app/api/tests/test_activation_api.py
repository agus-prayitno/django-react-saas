import datetime
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group

from api.models import Company
from api.tests.base_test import BaseTestCase


class ActivationTestCase(BaseTestCase):
    def setUp(self):
        today = datetime.date.today()
        base = {'from_date': today, 'to_date': today.replace(year=today.year + 1)}
        self.company = Company.objects.create(name='A', enable_login_uuid=False, volume=10, **base)
        self.other_company = Company.objects.create(
            name='B', enable_login_uuid=False, volume=3, **base
        )
        self.hr = self.make_user('hr@example.test', self.company, 'hr_user', 'active')
        self.dashboard = self.make_user(
            'dash@example.test', self.company, 'dashboard_user', 'active'
        )
        self.admin = self.make_user('admin@example.test', self.company, 'demo_admin', 'active')
        self.pending = self.make_user('pending@example.test', self.company, None, 'not_yet_active')
        self.pending2 = self.make_user(
            'pending2@example.test', self.company, None, 'not_yet_active'
        )
        self.outsider = self.make_user(
            'out@example.test', self.other_company, None, 'not_yet_active'
        )

    def make_user(self, email, company, group, status):
        user = get_user_model().objects.create_user(
            email=email, username=email, password='test1234', is_activated=status, company=company
        )
        if group:
            user.groups.add(Group.objects.get(name=group))
        return user

    def payload(self, users, status='active', company=None):
        company = company or self.company
        return {
            'company': str(company.uuid),
            'users': [{'uuid': str(u.uuid), 'is_activated': status} for u in users],
        }

    def activate(self, body):
        return self.client.patch('/api/v1/activate_users/', body, format='json')


class ActivateUsersTests(ActivationTestCase):
    @patch('users.tasks.MailAdapter.send_mail')
    def test_hr_activates_users_and_sends_welcome_mail(self, send_mail):
        self.login(self.hr.email, 'test1234')
        response = self.activate(self.payload([self.pending, self.pending2]))

        self.assertEqual(200, response.status_code, response.data)
        self.pending.refresh_from_db()
        self.pending2.refresh_from_db()
        self.assertEqual('active', self.pending.is_activated)
        self.assertEqual('active', self.pending2.is_activated)
        self.assertEqual(2, send_mail.call_count)
        templates = {c.kwargs['template'] for c in send_mail.call_args_list}
        self.assertEqual({'emails/user_activation_email.html'}, templates)

    @patch('users.tasks.MailAdapter.send_mail')
    def test_activation_over_licence_volume_is_refused(self, send_mail):
        # three users are already active, so a volume of 3 leaves no room
        self.company.volume = 3
        self.company.save()
        self.login(self.hr.email, 'test1234')
        response = self.activate(self.payload([self.pending]))

        self.assertEqual(400, response.status_code)
        self.pending.refresh_from_db()
        self.assertEqual('not_yet_active', self.pending.is_activated)
        send_mail.assert_not_called()

    @patch('users.tasks.MailAdapter.send_mail')
    def test_hr_cannot_activate_for_another_company(self, send_mail):
        self.login(self.hr.email, 'test1234')
        response = self.activate(self.payload([self.outsider], company=self.other_company))

        self.assertEqual(403, response.status_code)
        self.outsider.refresh_from_db()
        self.assertEqual('not_yet_active', self.outsider.is_activated)

    @patch('users.tasks.MailAdapter.send_mail')
    def test_hr_cannot_smuggle_another_companys_user_into_own_company_request(self, send_mail):
        self.login(self.hr.email, 'test1234')
        response = self.activate(self.payload([self.outsider]))

        self.assertEqual(400, response.status_code)
        self.outsider.refresh_from_db()
        self.assertEqual('not_yet_active', self.outsider.is_activated)
        send_mail.assert_not_called()

    @patch('users.tasks.MailAdapter.send_mail')
    def test_demo_admin_can_activate_any_company(self, send_mail):
        self.login(self.admin.email, 'test1234')
        response = self.activate(self.payload([self.outsider], company=self.other_company))

        self.assertEqual(200, response.status_code, response.data)
        self.outsider.refresh_from_db()
        self.assertEqual('active', self.outsider.is_activated)

    def test_dashboard_user_cannot_activate(self):
        self.login(self.dashboard.email, 'test1234')
        response = self.activate(self.payload([self.pending]))
        self.assertEqual(403, response.status_code)

    def test_anonymous_cannot_activate(self):
        response = self.activate(self.payload([self.pending]))
        self.assertEqual(401, response.status_code)

    @patch('users.tasks.MailAdapter.send_mail')
    def test_hr_cannot_deactivate_their_own_account(self, send_mail):
        # The view skips the caller's own entry, applies the rest and answers 403 with the caller's identity.
        self.login(self.hr.email, 'test1234')
        response = self.activate(self.payload([self.hr, self.dashboard], status='deactivated'))

        self.assertEqual(403, response.status_code, response.data)
        self.assertEqual(str(self.hr.uuid), response.data['uuid'])
        self.hr.refresh_from_db()
        self.dashboard.refresh_from_db()
        self.assertEqual('active', self.hr.is_activated)
        self.assertEqual('deactivated', self.dashboard.is_activated)

    @patch('users.tasks.MailAdapter.send_mail')
    def test_deactivation_sends_deactivation_mail(self, send_mail):
        self.login(self.hr.email, 'test1234')
        response = self.activate(self.payload([self.dashboard], status='deactivated'))

        self.assertEqual(200, response.status_code, response.data)
        self.dashboard.refresh_from_db()
        self.assertEqual('deactivated', self.dashboard.is_activated)
        self.assertEqual(
            'emails/user_deactivation_email.html', send_mail.call_args.kwargs['template']
        )

    def test_a_malformed_users_param_is_a_validation_error(self):
        self.login(self.hr.email, 'test1234')
        response = self.activate({'company': str(self.company.uuid), 'users': 'oops'})
        self.assertEqual(400, response.status_code)

    @patch('users.tasks.MailAdapter.send_mail')
    def test_a_real_error_keeps_its_own_message_when_the_caller_is_in_the_list(self, send_mail):
        # The caller's own entry is set aside, then the rest fails: that failure must not be reported
        # as a missing users param.
        self.login(self.hr.email, 'test1234')
        ghost = {'uuid': '00000000-0000-0000-0000-000000000000', 'is_activated': 'deactivated'}
        body = {
            'company': str(self.company.uuid),
            'users': [{'uuid': str(self.hr.uuid), 'is_activated': 'deactivated'}, ghost],
        }
        response = self.activate(body)

        self.assertEqual(400, response.status_code, response.data)
        self.assertIn('does not exist', str(response.data))
        self.assertNotIn('Users param is required', str(response.data))

    def test_missing_users_param_is_a_validation_error(self):
        self.login(self.hr.email, 'test1234')
        response = self.activate({'company': str(self.company.uuid)})
        self.assertEqual(400, response.status_code)


class ReactivateUsersTests(ActivationTestCase):
    def reactivate(self, *users):
        ids = ','.join(str(u.uuid) for u in users)
        return self.client.get(f'/api/v1/reactivate_users/?uuid={ids}')

    @patch('users.tasks.MailAdapter.send_mail')
    def test_hr_resends_activation_mail_to_active_users(self, send_mail):
        self.login(self.hr.email, 'test1234')
        response = self.reactivate(self.dashboard)

        self.assertEqual(200, response.status_code, response.data)
        send_mail.assert_called_once()
        self.assertEqual(self.dashboard.email, send_mail.call_args.kwargs['email'])

    @patch('users.tasks.MailAdapter.send_mail')
    def test_cannot_reactivate_yourself(self, send_mail):
        self.login(self.hr.email, 'test1234')
        response = self.reactivate(self.hr)
        self.assertEqual(400, response.status_code)
        send_mail.assert_not_called()

    @patch('users.tasks.MailAdapter.send_mail')
    def test_dashboard_user_cannot_reactivate_others(self, send_mail):
        self.login(self.dashboard.email, 'test1234')
        response = self.reactivate(self.hr)
        self.assertEqual(403, response.status_code)
        send_mail.assert_not_called()

    @patch('users.tasks.MailAdapter.send_mail')
    def test_hr_cannot_reactivate_users_of_another_company(self, send_mail):
        self.outsider.is_activated = 'active'
        self.outsider.save()
        self.login(self.hr.email, 'test1234')
        response = self.reactivate(self.outsider)
        self.assertIn(response.status_code, (403, 404))
        send_mail.assert_not_called()
