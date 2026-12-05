from unittest.mock import patch

from api.models import Company
from api.tests.base_test import BaseTestCase
from django.contrib.auth.models import Group
from users.models import USER_STATUS_ACTIVE, USER_STATUS_NOT_YET_ACTIVE
from users.tasks import send_emails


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
