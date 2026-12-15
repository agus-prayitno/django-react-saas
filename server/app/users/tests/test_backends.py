from django.conf import settings
from django.test import RequestFactory
from django.utils.translation import activate, get_language
from rest_framework_simplejwt.exceptions import InvalidToken
from rest_framework_simplejwt.tokens import AccessToken

from api.models import Company
from api.tests.base_test import BaseTestCase
from users.backends import CustomJWTAuthentication
from users.models import AuthUser

import datetime


class CustomJWTAuthenticationTests(BaseTestCase):
    @classmethod
    def setUpTestData(cls):
        company = Company.objects.create(name="Acme", from_date=datetime.date.today(), volume=10)
        payload = cls.assign(cls.temp, "Jin", "Token")
        cls.user = AuthUser.objects.create_user(is_activated="active", company=company, **payload)

    def request(self, header=None):
        extra = {"HTTP_AUTHORIZATION": header} if header else {}
        return RequestFactory().get("/", **extra)

    def bearer(self, user=None):
        return "Bearer " + str(AccessToken.for_user(user or self.user))

    def test_a_request_without_a_header_is_left_anonymous(self):
        self.assertIsNone(CustomJWTAuthentication().authenticate(self.request()))

    def test_a_header_of_another_type_is_ignored(self):
        self.assertIsNone(CustomJWTAuthentication().authenticate(self.request("Basic abc")))

    def test_a_bad_token_is_rejected(self):
        with self.assertRaises(InvalidToken):
            CustomJWTAuthentication().authenticate(self.request("Bearer not.a.token"))

    def test_a_valid_token_returns_the_user_and_records_the_login(self):
        self.assertIsNone(self.user.last_login)
        user, auth = CustomJWTAuthentication().authenticate(self.request(self.bearer()))
        self.assertEqual(user, self.user)
        self.assertIsNone(auth)
        self.user.refresh_from_db()
        self.assertIsNotNone(self.user.last_login)

    def test_a_valid_token_switches_to_the_language_of_the_user(self):
        language = settings.LANGUAGES[-1][0]
        self.user.language = language
        self.user.save()
        activate(settings.LANGUAGES[0][0])
        CustomJWTAuthentication().authenticate(self.request(self.bearer()))
        self.assertEqual(get_language(), language)

    def test_an_unknown_language_leaves_the_current_one_alone(self):
        self.user.language = "xx"
        activate(settings.LANGUAGES[0][0])
        CustomJWTAuthentication().set_user_language(self.user)
        self.assertEqual(get_language(), settings.LANGUAGES[0][0])

    def test_a_user_without_a_language_leaves_the_current_one_alone(self):
        self.user.language = ""
        activate(settings.LANGUAGES[0][0])
        CustomJWTAuthentication().set_user_language(self.user)
        self.assertEqual(get_language(), settings.LANGUAGES[0][0])
