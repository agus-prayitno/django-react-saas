import datetime
from unittest.mock import patch

from django.conf import settings
from django.utils import timezone

from api.models import Company
from api.tests.base_test import BaseTestCase
from django.contrib.auth.models import Group
from users.models import USER_STATUS_ACTIVE, USER_STATUS_NOT_YET_ACTIVE
from users.models import Session
from users.tasks import (
    activate_users,
    execute_upcoming_session_reminder_mail,
    send_emails,
    send_hr_mail,
    send_hr_removed_mail,
    send_licence_notification_mail,
    send_licence_stop_mail,
    send_licence_update_mail,
    send_session_closing_reminder,
    send_upcoming_session_reminder,
    within_last_month,
)


class CeleryTaskTestCase(BaseTestCase):
    def setUp(self):
        self.company = Company.objects.create(
            name="Demo Company Ltd.",
            from_date="2019-01-01",
            to_date="2019-12-01",
            volume=100,
        )
        self.user = self.create_user("A", "Test", self.company)

    @patch("users.tasks.send_hr_mail")
    @patch("users.tasks.MailAdapter.send_mail")
    def test_non_hr_user_activation(self, send_mail, send_hr_mail):
        activation = {
            str(self.user.uuid): {
                "is_activated": USER_STATUS_ACTIVE,
                "previous_is_activated": USER_STATUS_NOT_YET_ACTIVE,
            }
        }

        result = send_emails.run(activation)

        self.assertEqual("Email were send", result)
        send_mail.assert_called_once()
        send_hr_mail.assert_not_called()

    @patch("users.tasks.send_hr_mail")
    @patch("users.tasks.MailAdapter.send_mail")
    def test_hr_user_activation_sends_hr_notice(self, send_mail, send_hr_mail):
        self.user.groups.add(Group.objects.get(name="hr_user"))
        activation = {
            str(self.user.uuid): {
                "is_activated": USER_STATUS_ACTIVE,
                "previous_is_activated": USER_STATUS_NOT_YET_ACTIVE,
            }
        }

        result = send_emails.run(activation)

        self.assertEqual("Email were send", result)
        send_mail.assert_called_once()
        send_hr_mail.assert_called_once_with(self.user.email)


class SendEmailsBranchTests(BaseTestCase):
    def setUp(self):
        self.company = Company.objects.create(
            name="Demo Company Ltd.", from_date="2019-01-01", to_date="2030-12-01", volume=100)
        self.user = self.create_user("B", "Branch", self.company)

    def run_task(self, **change):
        return send_emails.run({str(self.user.uuid): change})

    @patch("users.tasks.MailAdapter.send_mail")
    def test_deactivation_sends_deactivation_email(self, send_mail):
        self.run_task(is_activated="deactivated", previous_is_activated="active")
        send_mail.assert_called_once()
        self.assertEqual("emails/user_deactivation_email.html", send_mail.call_args.kwargs["template"])

    @patch("users.tasks.MailAdapter.send_mail")
    def test_reactivation_sends_reactivation_email(self, send_mail):
        self.run_task(is_activated="active", previous_is_activated="deactivated")
        send_mail.assert_called_once()
        self.assertEqual("emails/user_reactivation_email.html", send_mail.call_args.kwargs["template"])

    @patch("users.tasks.MailAdapter.send_mail")
    def test_no_status_change_sends_nothing(self, send_mail):
        self.run_task(is_activated="active", previous_is_activated="active")
        send_mail.assert_not_called()

    @patch("users.tasks.MailAdapter.send_mail")
    def test_bulk_reactivate_only_mails_users_who_were_active(self, send_mail):
        self.run_task(reactivate=True, previous_is_activated="deactivated")
        send_mail.assert_not_called()
        self.run_task(reactivate=True, previous_is_activated="active")
        send_mail.assert_called_once()
        self.assertEqual("emails/user_activation_email.html", send_mail.call_args.kwargs["template"])

    @patch("users.tasks.MailAdapter.send_mail")
    def test_activation_email_links_to_user_language(self, send_mail):
        self.user.language = "en"
        self.user.save()
        self.run_task(is_activated="active", previous_is_activated="not_yet_active")
        url = send_mail.call_args.kwargs["context"]["user_activation_url"]
        self.assertTrue(url.endswith("?language=en"))


class ActivateUsersTaskTests(BaseTestCase):
    def test_updates_each_user(self):
        company = Company.objects.create(name="C", from_date="2019-01-01", to_date="2030-12-01", volume=5)
        user = self.create_user("C", "Activate", company)
        user.is_activated = "not_yet_active"
        user.save()

        result = activate_users.run({str(user.uuid): {"is_activated": "active"}})

        user.refresh_from_db()
        self.assertEqual("active", user.is_activated)
        self.assertEqual("Users were altered", result)


class WithinLastMonthTests(BaseTestCase):
    def test_none_is_false(self):
        self.assertFalse(within_last_month(None))

    def test_previous_month_is_true(self):
        with patch("users.tasks.dt") as dt_mock:
            dt_mock.date.today.return_value = datetime.date(2026, 5, 10)
            self.assertTrue(within_last_month(datetime.date(2026, 4, 30)))
            self.assertFalse(within_last_month(datetime.date(2026, 5, 1)))
            self.assertFalse(within_last_month(datetime.date(2026, 3, 31)))

    def test_december_to_january_rollover(self):
        with patch("users.tasks.dt") as dt_mock:
            dt_mock.date.today.return_value = datetime.date(2026, 1, 5)
            self.assertTrue(within_last_month(datetime.date(2025, 12, 20)))
            self.assertFalse(within_last_month(datetime.date(2025, 11, 20)))


class SessionReminderTaskTests(BaseTestCase):
    def setUp(self):
        self.company = Company.objects.create(
            name="C", from_date="2019-01-01", to_date="2030-12-01", volume=5)
        self.manager = self.create_user("M", "Manager", self.company)
        self.employee = self.create_user("E", "Employee", self.company)

    def make_session(self, days_from_today, rating=None):
        midday = datetime.datetime.combine(
            datetime.date.today() + datetime.timedelta(days=days_from_today), datetime.time(12, 0))
        aware = timezone.make_aware(midday)
        return Session.objects.create(
            manager_id=self.manager, subordinate_id=self.employee, date=aware, length=30,
            subordinate_rating=rating)

    @patch("users.tasks.execute_upcoming_session_reminder_mail.apply_async")
    def test_upcoming_reminder_goes_to_both_people_for_tomorrow(self, apply_async):
        self.make_session(1)
        self.make_session(3)

        send_upcoming_session_reminder.run()

        recipients = {call.args[0][0] for call in apply_async.call_args_list}
        self.assertEqual(2, apply_async.call_count)
        self.assertEqual({self.manager.id, self.employee.id}, recipients)

    @patch("users.tasks.execute_session_closing_reminder_mail.apply_async")
    def test_closing_reminder_only_for_unrated_sessions_from_yesterday(self, apply_async):
        unrated = self.make_session(-1)
        self.make_session(-1, rating=4)
        self.make_session(0)

        send_session_closing_reminder.run()

        apply_async.assert_called_once_with(
            [self.employee.id, str(self.manager.uuid), str(unrated.uuid)])

    @patch("users.tasks.MailAdapter.send_mail")
    def test_upcoming_mail_is_sent_to_the_user(self, send_mail):
        session = self.make_session(1)
        execute_upcoming_session_reminder_mail.run(
            self.employee.id, str(self.manager.uuid), str(session.uuid))
        self.assertEqual(self.employee.email, send_mail.call_args.kwargs["email"])


class HrMailTests(BaseTestCase):
    def setUp(self):
        self.company = Company.objects.create(
            name="Demo Company Ltd.", from_date="2019-01-01", to_date="2030-12-01", volume=100,
            enable_login_uuid=False)
        self.hr = self.create_user("H", "Rhee", self.company)
        self.hr.groups.add(Group.objects.get(name="hr_user"))

    @patch("users.tasks.MailAdapter.send_mail")
    def test_hr_mail_links_to_plain_admin_url(self, send_mail):
        send_hr_mail(self.hr.email)
        context = send_mail.call_args.kwargs["context"]
        self.assertEqual(settings.HR_ADMIN_URL, context["admin_url"])
        self.assertEqual(self.hr.email, send_mail.call_args.kwargs["email"])

    @patch("users.tasks.MailAdapter.send_mail")
    def test_hr_mail_links_to_company_login_when_enabled(self, send_mail):
        self.company.enable_login_uuid = True
        self.company.save()
        send_hr_mail(self.hr.email)
        context = send_mail.call_args.kwargs["context"]
        self.assertEqual(
            f"{settings.HR_ADMIN_URL}/login/{self.company.uuid}/", context["admin_url"])

    @patch("users.tasks.MailAdapter.send_mail")
    def test_hr_removed_mail_goes_to_the_user(self, send_mail):
        send_hr_removed_mail(self.hr.email)
        kwargs = send_mail.call_args.kwargs
        self.assertEqual("emails/user_hr_removed_email.html", kwargs["template"])
        self.assertEqual(self.hr.email, kwargs["email"])
        self.assertEqual(settings.HR_ADMIN_URL, kwargs["context"]["admin_url"])


class LicenceMailTests(BaseTestCase):
    def setUp(self):
        self.company = Company.objects.create(
            name="Demo Company Ltd.", from_date="2019-01-01", to_date="2030-12-01", volume=100)
        self.hr = self.create_user("H", "Active", self.company)
        self.hr.groups.add(Group.objects.get(name="hr_user"))
        self.inactive_hr = self.create_user("I", "Inactive", self.company)
        self.inactive_hr.is_activated = "deactivated"
        self.inactive_hr.save()
        self.inactive_hr.groups.add(Group.objects.get(name="hr_user"))
        self.member = self.create_user("M", "Member", self.company)

    @patch("users.tasks.MailAdapter.send_mail")
    def test_update_mail_only_goes_to_active_hr_users(self, send_mail):
        result = send_licence_update_mail.run(self.company.id)

        self.assertEqual(1, send_mail.call_count)
        self.assertEqual(self.hr.email, send_mail.call_args.kwargs["email"])
        self.assertIn("Completed", result)

    @patch("users.tasks.MailAdapter.send_mail")
    def test_update_mail_is_skipped_when_company_opts_out(self, send_mail):
        self.company.skip_update_mail = True
        self.company.save()

        result = send_licence_update_mail.run(self.company.id)

        send_mail.assert_not_called()
        self.assertIn("skipped", result)

    @patch("users.tasks.MailAdapter.send_mail")
    def test_stop_mail_only_goes_to_active_hr_users(self, send_mail):
        send_licence_stop_mail.run(self.company.id)
        self.assertEqual(1, send_mail.call_count)
        self.assertEqual(self.hr.email, send_mail.call_args.kwargs["email"])

    @patch("users.tasks.MailAdapter.send_mail", side_effect=OSError("smtp down"))
    def test_mail_failure_is_raised_not_swallowed(self, send_mail):
        with self.assertRaises(RuntimeError):
            send_licence_update_mail.run(self.company.id)

    @patch("users.tasks.execute_licence_notification_mail.apply_async")
    def test_monthly_notification_fans_out_one_task_per_company(self, apply_async):
        other = Company.objects.create(
            name="Other", from_date="2019-01-01", to_date="2030-12-01", volume=5)

        send_licence_notification_mail.run()

        queued = sorted(call.args[0][0] for call in apply_async.call_args_list)
        self.assertEqual(sorted([self.company.id, other.id]), queued)
