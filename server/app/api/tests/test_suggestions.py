import datetime

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group

from api.models import Company
from interaction.models import Suggestion

from .base_test import BaseTestCase


class CommentBaseTestCase(BaseTestCase):
    users = []
    path = '/api/v1/suggestion/'
    path_mull = '/api/v1/suggestions/'

    @classmethod
    def setUpClass(self):
        super().setUpClass()
        from_date = datetime.date.today()
        to_date = from_date.replace(year=from_date.year + 1)
        payload = {
            'name': 'Demo Company Ltd',
            'from_date': from_date,
            'to_date': to_date,
            'volume': 100,
        }
        self.company = Company.objects.create(enable_login_uuid=False, **payload)
        user = self.create_user('A', 'Test', self.company)
        demo_admin_group = Group.objects.get(name='demo_admin')
        user.groups.add(demo_admin_group)
        self.users.append(user)

    @classmethod
    def tearDownClass(self):
        Suggestion.objects.all().delete()
        Company.objects.all().delete()
        get_user_model().objects.all().delete()
        super().tearDownClass()

    def test_user_can_create_a_suggestion(self):
        self.login(self.users[0].email, 'test1234')
        response = self.client.post(
            self.path, data={'suggestion': 'Test Suggestion', 'language': 'en'}
        )
        self.assertEqual(201, response.status_code, 'User can create suggestions')

    def test_user_can_edit_a_suggestion(self):
        self.login(self.users[0].email, 'test1234')
        response = self.client.post(
            self.path, data={'suggestion': 'Test Suggestion', 'language': 'en'}
        )
        self.assertEqual(201, response.status_code, 'User can create suggestions')
        edit_response = self.client.patch(
            f'{self.path}{response.data["uuid"]}/', data={'suggestion': 'Test Suggestion'}
        )
        self.assertEqual(200, edit_response.status_code, 'User can edit suggestions')

    def test_user_can_delete_a_suggestion(self):
        self.login(self.users[0].email, 'test1234')
        response = self.client.post(
            self.path, data={'suggestion': 'Test Suggestion', 'language': 'en'}
        )
        self.assertEqual(201, response.status_code, 'User can create suggestions')
        edit_response = self.client.delete(
            f'{self.path}{response.data["uuid"]}/', data={'suggestion': 'Test Suggestion'}
        )
        self.assertEqual(204, edit_response.status_code, 'User can delete suggestions')

    def test_user_can_get_a_suggestion_by_id(self):
        self.login(self.users[0].email, 'test1234')
        response = self.client.post(
            self.path, data={'suggestion': 'Test Suggestion', 'language': 'en'}
        )
        self.assertEqual(201, response.status_code, 'User can create suggestions')
        edit_response = self.client.get(f'{self.path}{response.data["uuid"]}/')
        self.assertEqual(200, edit_response.status_code, 'User can get suggestions')

    def test_user_can_get_a_list_of_suggestions(self):
        self.login(self.users[0].email, 'test1234')
        for i in range(0, 10):
            response = self.client.post(
                self.path, data={'suggestion': f'Test Suggestion {i}', 'language': 'en'}
            )
            self.assertEqual(201, response.status_code, 'User can create suggestions')
        edit_response = self.client.get(f'{self.path_mull}en/')
        self.assertEqual(200, edit_response.status_code, 'User can get a list suggestions')
