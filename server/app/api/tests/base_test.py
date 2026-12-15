from rest_framework.test import APITestCase
from django.core.management import call_command
from django.utils.translation import activate, get_language

from api.serializers import LowAuthUserSerializer
from users.models import AuthUser


class BaseTestCase(APITestCase):

    temp = {'password': 'test1234', 'department': 'Sales'}
    format = 'json'

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        call_command('seed_demo_roles', verbosity=0)

    def _pre_setup(self):
        super()._pre_setup()
        # Code under test may switch the active language; put it back after each test.
        # Django runs this hook before every test, even when a subclass overrides setUp
        # without calling super().setUp(), so the reset covers every subclass.
        self.addCleanup(activate, get_language())

    @classmethod
    def assign(cls, template, first_name, last_name):
        tmp = template.copy()
        tmp['first_name'] = first_name
        tmp['last_name'] = last_name
        tmp['username'] = F'{first_name.lower()}.{last_name.lower()}'
        tmp['email'] = F'{tmp["username"]}@example.test'
        return tmp

    @classmethod
    def create_user(cls, first_name, last_name, company):
        payload = cls.assign(cls.temp, first_name, last_name)
        user = AuthUser.objects.create_user(is_activated="active", **payload)
        user.company_id = company
        user.save()
        return user

    @classmethod
    def print_users(cls, users):
        for user in users:
            serr = LowAuthUserSerializer(user)
            print(serr.data)

    def login(self, email, password):
        path = '/api/v1/login/'
        payload = {'email': email, 'password': password}
        response = self.client.post(path, payload)
        token = response.data['access']
        self.client.credentials(HTTP_AUTHORIZATION='Bearer ' + token)
