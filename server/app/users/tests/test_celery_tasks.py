import datetime
from unittest.mock import patch

from django.conf import settings
from django.contrib.auth.models import AnonymousUser, Group
from django.utils import timezone

from api.models import Company
from api.tests.base_test import BaseTestCase
from users.middleware import (
    ThreadUserMiddleware,
    _set_current_user,
    get_current_authenticated_user,
    get_current_user,
)
from users.models import USER_STATUS_ACTIVE, USER_STATUS_NOT_YET_ACTIVE, AuthUser, Session
from users.tasks import (
    activate_users,
    execute_session_closing_reminder_mail,
    execute_upcoming_session_reminder_mail,
    send_emails,
    send_hr_mail,
    send_hr_removed_mail,
    send_licence_change_mail,
    send_licence_notification_mail,
    send_licence_stop_mail,
    send_licence_update_mail,
    send_relationship_approval_mail,
    send_session_closing_reminder,
    send_session_comment_notification_mail,
    send_upcoming_session_reminder,
    within_last_month,
)


class CeleryTaskTestCase(BaseTestCase):
    def setUp(self):
        self.company = Company.objects.create(
            name='Demo Company Ltd.',
            from_date='2019-01-01',
            to_date='2019-12-01',
            volume=100,
        )
        self.user = self.create_user('A', 'Test', self.company)

    @patch('users.tasks.send_hr_mail')
    @patch('users.tasks.MailAdapter.send_mail')
    def test_non_hr_user_activation(self, send_mail, send_hr_mail):
        activation = {
            str(self.user.uuid): {
                'is_activated': USER_STATUS_ACTIVE,
                'previous_is_activated': USER_STATUS_NOT_YET_ACTIVE,
            }
        }

        result = send_emails.run(activation)

        self.assertEqual('Email were send', result)
        send_mail.assert_called_once()
        send_hr_mail.assert_not_called()

    @patch('users.tasks.send_hr_mail')
    @patch('users.tasks.MailAdapter.send_mail')
    def test_hr_user_activation_sends_hr_notice(self, send_mail, send_hr_mail):
        self.user.groups.add(Group.objects.get(name='hr_user'))
        activation = {
            str(self.user.uuid): {
                'is_activated': USER_STATUS_ACTIVE,
                'previous_is_activated': USER_STATUS_NOT_YET_ACTIVE,
            }
        }

        result = send_emails.run(activation)

        self.assertEqual('Email were send', result)
        send_mail.assert_called_once()
        send_hr_mail.assert_called_once_with(self.user.email)


class SendEmailsBranchTests(BaseTestCase):
    def setUp(self):
        self.company = Company.objects.create(
            name='Demo Company Ltd.', from_date='2019-01-01', to_date='2030-12-01', volume=100
        )
        self.user = self.create_user('B', 'Branch', self.company)

    def run_task(self, **change):
        return send_emails.run({str(self.user.uuid): change})

    @patch('users.tasks.MailAdapter.send_mail')
    def test_deactivation_sends_deactivation_email(self, send_mail):
        self.run_task(is_activated='deactivated', previous_is_activated='active')
        send_mail.assert_called_once()
        self.assertEqual(
            'emails/user_deactivation_email.html', send_mail.call_args.kwargs['template']
        )

    @patch('users.tasks.MailAdapter.send_mail')
    def test_reactivation_sends_reactivation_email(self, send_mail):
        self.run_task(is_activated='active', previous_is_activated='deactivated')
        send_mail.assert_called_once()
        self.assertEqual(
            'emails/user_reactivation_email.html', send_mail.call_args.kwargs['template']
        )

    @patch('users.tasks.MailAdapter.send_mail')
    def test_no_status_change_sends_nothing(self, send_mail):
        self.run_task(is_activated='active', previous_is_activated='active')
        send_mail.assert_not_called()

    @patch('users.tasks.MailAdapter.send_mail')
    def test_bulk_reactivate_only_mails_users_who_were_active(self, send_mail):
        self.run_task(reactivate=True, previous_is_activated='deactivated')
        send_mail.assert_not_called()
        self.run_task(reactivate=True, previous_is_activated='active')
        send_mail.assert_called_once()
        self.assertEqual(
            'emails/user_activation_email.html', send_mail.call_args.kwargs['template']
        )

    @patch('users.tasks.MailAdapter.send_mail')
    def test_activation_email_links_to_user_language(self, send_mail):
        self.user.language = 'en'
        self.user.save()
        self.run_task(is_activated='active', previous_is_activated='not_yet_active')
        url = send_mail.call_args.kwargs['context']['user_activation_url']
        self.assertTrue(url.endswith('?language=en'))


class ActivateUsersTaskTests(BaseTestCase):
    def test_updates_each_user(self):
        company = Company.objects.create(
            name='C', from_date='2019-01-01', to_date='2030-12-01', volume=5
        )
        user = self.create_user('C', 'Activate', company)
        user.is_activated = 'not_yet_active'
        user.save()

        result = activate_users.run({str(user.uuid): {'is_activated': 'active'}})

        user.refresh_from_db()
        self.assertEqual('active', user.is_activated)
        self.assertEqual('Users were altered', result)


class WithinLastMonthTests(BaseTestCase):
    def test_none_is_false(self):
        self.assertFalse(within_last_month(None))

    def test_previous_month_is_true(self):
        with patch('users.tasks.dt') as dt_mock:
            dt_mock.date.today.return_value = datetime.date(2026, 5, 10)
            self.assertTrue(within_last_month(datetime.date(2026, 4, 30)))
            self.assertFalse(within_last_month(datetime.date(2026, 5, 1)))
            self.assertFalse(within_last_month(datetime.date(2026, 3, 31)))

    def test_december_to_january_rollover(self):
        with patch('users.tasks.dt') as dt_mock:
            dt_mock.date.today.return_value = datetime.date(2026, 1, 5)
            self.assertTrue(within_last_month(datetime.date(2025, 12, 20)))
            self.assertFalse(within_last_month(datetime.date(2025, 11, 20)))


class SessionReminderTaskTests(BaseTestCase):
    def setUp(self):
        self.company = Company.objects.create(
            name='C', from_date='2019-01-01', to_date='2030-12-01', volume=5
        )
        self.manager = self.create_user('M', 'Manager', self.company)
        self.employee = self.create_user('E', 'Employee', self.company)

    def make_session(self, days_from_today, rating=None):
        midday = datetime.datetime.combine(
            datetime.date.today() + datetime.timedelta(days=days_from_today), datetime.time(12, 0)
        )
        aware = timezone.make_aware(midday)
        return Session.objects.create(
            manager_id=self.manager,
            subordinate_id=self.employee,
            date=aware,
            length=30,
            subordinate_rating=rating,
        )

    @patch('users.tasks.execute_upcoming_session_reminder_mail.apply_async')
    def test_upcoming_reminder_goes_to_both_people_for_tomorrow(self, apply_async):
        self.make_session(1)
        self.make_session(3)

        send_upcoming_session_reminder.run()

        recipients = {call.args[0][0] for call in apply_async.call_args_list}
        self.assertEqual(2, apply_async.call_count)
        self.assertEqual({self.manager.id, self.employee.id}, recipients)

    @patch('users.tasks.execute_session_closing_reminder_mail.apply_async')
    def test_closing_reminder_only_for_unrated_sessions_from_yesterday(self, apply_async):
        unrated = self.make_session(-1)
        self.make_session(-1, rating=4)
        self.make_session(0)

        send_session_closing_reminder.run()

        apply_async.assert_called_once_with(
            [self.employee.id, str(self.manager.uuid), str(unrated.uuid)]
        )

    @patch('users.tasks.MailAdapter.send_mail')
    def test_upcoming_mail_is_sent_to_the_user(self, send_mail):
        session = self.make_session(1)
        execute_upcoming_session_reminder_mail.run(
            self.employee.id, str(self.manager.uuid), str(session.uuid)
        )
        self.assertEqual(self.employee.email, send_mail.call_args.kwargs['email'])


class HrMailTests(BaseTestCase):
    def setUp(self):
        self.company = Company.objects.create(
            name='Demo Company Ltd.',
            from_date='2019-01-01',
            to_date='2030-12-01',
            volume=100,
            enable_login_uuid=False,
        )
        self.hr = self.create_user('H', 'Rhee', self.company)
        self.hr.groups.add(Group.objects.get(name='hr_user'))

    @patch('users.tasks.MailAdapter.send_mail')
    def test_hr_mail_links_to_plain_admin_url(self, send_mail):
        send_hr_mail(self.hr.email)
        context = send_mail.call_args.kwargs['context']
        self.assertEqual(settings.HR_ADMIN_URL, context['admin_url'])
        self.assertEqual(self.hr.email, send_mail.call_args.kwargs['email'])

    @patch('users.tasks.MailAdapter.send_mail')
    def test_hr_mail_links_to_company_login_when_enabled(self, send_mail):
        self.company.enable_login_uuid = True
        self.company.save()
        send_hr_mail(self.hr.email)
        context = send_mail.call_args.kwargs['context']
        self.assertEqual(
            f'{settings.HR_ADMIN_URL}/login/{self.company.uuid}/', context['admin_url']
        )

    @patch('users.tasks.MailAdapter.send_mail')
    def test_hr_removed_mail_goes_to_the_user(self, send_mail):
        send_hr_removed_mail(self.hr.email)
        kwargs = send_mail.call_args.kwargs
        self.assertEqual('emails/user_hr_removed_email.html', kwargs['template'])
        self.assertEqual(self.hr.email, kwargs['email'])
        self.assertEqual(settings.HR_ADMIN_URL, kwargs['context']['admin_url'])


class LicenceMailTests(BaseTestCase):
    def setUp(self):
        self.company = Company.objects.create(
            name='Demo Company Ltd.', from_date='2019-01-01', to_date='2030-12-01', volume=100
        )
        self.hr = self.create_user('H', 'Active', self.company)
        self.hr.groups.add(Group.objects.get(name='hr_user'))
        self.inactive_hr = self.create_user('I', 'Inactive', self.company)
        self.inactive_hr.is_activated = 'deactivated'
        self.inactive_hr.save()
        self.inactive_hr.groups.add(Group.objects.get(name='hr_user'))
        self.member = self.create_user('M', 'Member', self.company)

    @patch('users.tasks.MailAdapter.send_mail')
    def test_update_mail_only_goes_to_active_hr_users(self, send_mail):
        result = send_licence_update_mail.run(self.company.id)

        self.assertEqual(1, send_mail.call_count)
        self.assertEqual(self.hr.email, send_mail.call_args.kwargs['email'])
        self.assertIn('Completed', result)

    @patch('users.tasks.MailAdapter.send_mail')
    def test_update_mail_is_skipped_when_company_opts_out(self, send_mail):
        self.company.skip_update_mail = True
        self.company.save()

        result = send_licence_update_mail.run(self.company.id)

        send_mail.assert_not_called()
        self.assertIn('skipped', result)

    @patch('users.tasks.MailAdapter.send_mail')
    def test_stop_mail_only_goes_to_active_hr_users(self, send_mail):
        send_licence_stop_mail.run(self.company.id)
        self.assertEqual(1, send_mail.call_count)
        self.assertEqual(self.hr.email, send_mail.call_args.kwargs['email'])

    @patch('users.tasks.MailAdapter.send_mail', side_effect=OSError('smtp down'))
    def test_mail_failure_is_raised_not_swallowed(self, send_mail):
        with self.assertRaises(RuntimeError):
            send_licence_update_mail.run(self.company.id)

    @patch('users.tasks.execute_licence_notification_mail.apply_async')
    def test_monthly_notification_fans_out_one_task_per_company(self, apply_async):
        other = Company.objects.create(
            name='Other', from_date='2019-01-01', to_date='2030-12-01', volume=5
        )

        send_licence_notification_mail.run()

        queued = sorted(call.args[0][0] for call in apply_async.call_args_list)
        self.assertEqual(sorted([self.company.id, other.id]), queued)


class LicenceNotificationBranchTests(BaseTestCase):
    """Which licence mail `execute_licence_notification_mail` picks, one test per branch.

    `within_last_month` is patched with one answer per call: the first is for
    the company's `to_date`, the second (only reached when the licence has not
    just expired and a history row exists) is for the last history row.
    """

    def setUp(self):
        from users.tasks import execute_licence_notification_mail

        self.run_task = execute_licence_notification_mail.run
        self.company = Company.objects.create(
            name='Branch Co.', from_date='2019-01-01', to_date='2030-12-01', volume=100
        )

    def run_with(self, answers):
        with (
            patch('users.tasks.within_last_month', side_effect=answers),
            patch('users.tasks.send_licence_stop_mail.apply_async') as stop,
            patch('users.tasks.send_licence_update_mail.apply_async') as update,
            patch('users.tasks.send_licence_change_mail.apply_async') as change,
        ):
            flag = self.run_task(self.company.id)
        return flag, stop, update, change

    def test_licence_expired_last_month_sends_stop_mail(self):
        flag, stop, update, change = self.run_with([True])
        self.assertEqual(0, flag)
        stop.assert_called_once_with([self.company.id])
        update.assert_not_called()
        change.assert_not_called()

    def test_no_history_and_no_expiry_sends_update_mail(self):
        self.company.history.all().delete()
        Company.objects.filter(id=self.company.id).update(to_date=None)
        flag, stop, update, change = self.run_with([False])
        self.assertEqual(1, flag)
        update.assert_called_once_with([self.company.id])
        stop.assert_not_called()

    def test_no_history_and_future_expiry_sends_update_mail(self):
        self.company.history.all().delete()
        flag, _, update, _ = self.run_with([False])
        self.assertEqual(1, flag)
        update.assert_called_once()

    def test_no_history_and_past_expiry_sends_nothing(self):
        self.company.history.all().delete()
        Company.objects.filter(id=self.company.id).update(to_date='2019-12-01')
        flag, stop, update, change = self.run_with([False])
        self.assertEqual(-1, flag)
        for mail in (stop, update, change):
            mail.assert_not_called()

    def test_newly_registered_company_sends_update_mail(self):
        flag, _, update, _ = self.run_with([False, True])
        self.assertEqual(1, flag)
        update.assert_called_once()

    def test_unchanged_volume_within_last_month_sends_update_mail(self):
        self.company.name = 'Branch Co. renamed'
        self.company.save()
        flag, _, update, change = self.run_with([False, True])
        self.assertEqual(1, flag)
        update.assert_called_once()
        change.assert_not_called()

    def test_changed_volume_within_last_month_sends_change_mail(self):
        self.company.volume = 250
        self.company.save()
        flag, _, update, change = self.run_with([False, True])
        self.assertEqual(2, flag)
        change.assert_called_once_with([self.company.id])
        update.assert_not_called()

    def test_zero_volume_in_last_history_row_sends_nothing(self):
        self.company.volume = 0
        self.company.save()
        flag, stop, update, change = self.run_with([False, True])
        self.assertEqual(-1, flag)
        for mail in (stop, update, change):
            mail.assert_not_called()

    def test_old_history_and_no_expiry_sends_update_mail(self):
        Company.objects.filter(id=self.company.id).update(to_date=None)
        flag, _, update, _ = self.run_with([False, False])
        self.assertEqual(1, flag)
        update.assert_called_once()

    def test_old_history_and_future_expiry_sends_update_mail(self):
        flag, _, update, _ = self.run_with([False, False])
        self.assertEqual(1, flag)
        update.assert_called_once()

    def test_old_history_and_past_expiry_sends_nothing(self):
        Company.objects.filter(id=self.company.id).update(to_date='2019-12-01')
        flag, stop, update, change = self.run_with([False, False])
        self.assertEqual(-1, flag)
        for mail in (stop, update, change):
            mail.assert_not_called()

    def test_unknown_company_is_raised_as_runtime_error(self):
        with self.assertRaises(RuntimeError):
            self.run_task(0)


class LicenceChangeMailTests(BaseTestCase):
    def setUp(self):
        self.company = Company.objects.create(
            name='Change Co.', from_date='2019-01-01', to_date='2030-12-01', volume=100
        )
        self.hr = self.create_user('H', 'Active', self.company)
        self.hr.groups.add(Group.objects.get(name='hr_user'))
        self.member = self.create_user('M', 'Member', self.company)

    def change_volume(self, volume):
        self.company.volume = volume
        self.company.save()

    @patch('users.tasks.MailAdapter.send_mail')
    def test_change_mail_reports_old_and_new_volume(self, send_mail):
        self.change_volume(250)

        send_licence_change_mail.run(self.company.id)

        kwargs = send_mail.call_args.kwargs
        self.assertEqual(self.hr.email, kwargs['email'])
        self.assertEqual('emails/licence_change_email.html', kwargs['template'])
        self.assertEqual(250, kwargs['context']['licence_volumes'])
        self.assertEqual(100, kwargs['context']['prev_licence_volumes'])
        self.assertEqual(2, kwargs['context']['active_users'])

    @patch('users.tasks.MailAdapter.send_mail')
    def test_change_mail_warns_when_active_users_exceed_new_volume(self, send_mail):
        self.change_volume(1)

        send_licence_change_mail.run(self.company.id)

        self.assertEqual(
            'emails/licence_change_email_with_warning.html',
            send_mail.call_args.kwargs['template'],
        )

    @patch('users.tasks.MailAdapter.send_mail')
    def test_change_mail_with_a_single_history_row_uses_it_for_both_volumes(self, send_mail):
        self.assertEqual(1, self.company.history.count())

        send_licence_change_mail.run(self.company.id)

        context = send_mail.call_args.kwargs['context']
        self.assertEqual(context['licence_volumes'], context['prev_licence_volumes'])

    @patch('users.tasks.MailAdapter.send_mail', side_effect=OSError('smtp down'))
    def test_change_mail_failure_is_raised(self, send_mail):
        self.change_volume(250)
        with self.assertRaises(RuntimeError):
            send_licence_change_mail.run(self.company.id)


class PersonMailTaskTests(BaseTestCase):
    def setUp(self):
        self.company = Company.objects.create(
            name='Mail Co.', from_date='2019-01-01', to_date='2030-12-01', volume=100
        )
        self.manager = self.create_user('Man', 'Ager', self.company)
        self.employee = self.create_user('Emp', 'Loyee', self.company)
        self.session_uuid = '11111111-2222-3333-4444-555555555555'

    @patch('users.tasks.MailAdapter.send_mail')
    def test_relationship_approval_mail_goes_to_the_recipient(self, send_mail):
        send_relationship_approval_mail.run(self.manager.id, self.employee.id)

        kwargs = send_mail.call_args.kwargs
        self.assertEqual('emails/relationship_approval_email.html', kwargs['template'])
        self.assertEqual(self.employee.email, kwargs['email'])
        self.assertEqual(self.manager.first_name, kwargs['context']['first_name'])
        self.assertEqual(settings.FRONTEND_URL, kwargs['context']['url'])

    @patch('users.tasks.MailAdapter.send_mail', side_effect=OSError('smtp down'))
    def test_relationship_approval_failure_is_raised(self, send_mail):
        with self.assertRaises(RuntimeError):
            send_relationship_approval_mail.run(self.manager.id, self.employee.id)

    @patch('users.tasks.MailAdapter.send_mail')
    def test_comment_mail_links_to_the_session_and_carries_the_comment(self, send_mail):
        send_session_comment_notification_mail.run(
            self.manager.id, self.employee.id, self.session_uuid, 'Nice work'
        )

        kwargs = send_mail.call_args.kwargs
        self.assertEqual(self.employee.email, kwargs['email'])
        self.assertEqual('Nice work', kwargs['context']['comment'])
        self.assertTrue(kwargs['context']['url'].endswith(f'/view/{self.session_uuid}'))
        self.assertEqual(self.manager.last_name, kwargs['context']['last_name'])

    @patch('users.tasks.MailAdapter.send_mail', side_effect=OSError('smtp down'))
    def test_comment_mail_failure_is_raised(self, send_mail):
        with self.assertRaises(RuntimeError):
            send_session_comment_notification_mail.run(
                self.manager.id, self.employee.id, self.session_uuid, 'x'
            )

    @patch('users.tasks.MailAdapter.send_mail')
    def test_closing_reminder_mail_asks_the_user_to_rate_the_session(self, send_mail):
        result = execute_session_closing_reminder_mail.run(
            self.employee.id, str(self.manager.uuid), self.session_uuid
        )

        kwargs = send_mail.call_args.kwargs
        self.assertEqual('emails/session_closing_reminder_email.html', kwargs['template'])
        self.assertEqual(self.employee.email, kwargs['email'])
        self.assertEqual(self.manager.first_name, kwargs['context']['first_name'])
        self.assertIn(self.session_uuid, kwargs['context']['url'])
        self.assertIn(self.employee.email, result)

    @patch('users.tasks.MailAdapter.send_mail', side_effect=OSError('smtp down'))
    def test_closing_reminder_failure_is_raised(self, send_mail):
        with self.assertRaises(RuntimeError):
            execute_session_closing_reminder_mail.run(
                self.employee.id, str(self.manager.uuid), self.session_uuid
            )


class CurrentUserMiddlewareTests(BaseTestCase):
    def tearDown(self):
        _set_current_user(None)

    def test_middleware_exposes_the_request_user_while_handling(self):
        user = AnonymousUser()
        seen = {}

        def view(request):
            seen['user'] = get_current_user()
            return 'response'

        request = type('Request', (), {'user': user})()
        response = ThreadUserMiddleware(view)(request)

        self.assertEqual('response', response)
        self.assertIs(user, seen['user'])

    def test_authenticated_user_is_returned(self):
        company = Company.objects.create(
            name='Mw Co.', from_date='2019-01-01', to_date='2030-12-01', volume=5
        )
        user = self.create_user('U', 'One', company)
        _set_current_user(user)
        self.assertEqual(user, get_current_authenticated_user())

    def test_anonymous_user_is_not_authenticated(self):
        _set_current_user(AnonymousUser())
        self.assertIsNone(get_current_authenticated_user())

    def test_no_user_set_gives_none(self):
        _set_current_user(None)
        self.assertIsNone(get_current_user())
        self.assertIsNone(get_current_authenticated_user())


class SoftDeleteUserTests(BaseTestCase):
    def setUp(self):
        self.company = Company.objects.create(
            name='Soft Co.', from_date='2019-01-01', to_date='2030-12-01', volume=5
        )
        self.user = self.create_user('S', 'Soft', self.company)
        self.user_id = self.user.id

    def test_queryset_delete_hides_the_user_but_keeps_the_row(self):
        AuthUser.objects.filter(id=self.user_id).delete()

        self.assertFalse(AuthUser.objects.filter(id=self.user_id).exists())
        self.assertTrue(AuthUser.all_objects.filter(id=self.user_id, is_deleted=True).exists())

    def test_only_deleted_lists_just_the_deleted_users(self):
        other = self.create_user('O', 'Other', self.company)
        AuthUser.objects.filter(id=self.user_id).delete()

        deleted_ids = set(AuthUser.all_objects.only_deleted().values_list('id', flat=True))

        self.assertIn(self.user_id, deleted_ids)
        self.assertNotIn(other.id, deleted_ids)

    def test_only_deleted_is_refused_on_the_default_manager(self):
        with self.assertRaises(ValueError):
            AuthUser.objects.only_deleted()

    def test_undelete_brings_the_user_back(self):
        AuthUser.objects.filter(id=self.user_id).delete()

        AuthUser.all_objects.filter(id=self.user_id).undelete()

        self.assertTrue(AuthUser.objects.filter(id=self.user_id).exists())

    def test_delete_is_refused_after_values(self):
        with self.assertRaises(TypeError):
            AuthUser.objects.filter(id=self.user_id).values('id').delete()
