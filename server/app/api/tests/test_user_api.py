import datetime as dt
from unittest.mock import patch

from django.conf import settings
from django.contrib.auth.models import Group
from django.test import SimpleTestCase
from django.utils import timezone
from rest_framework.test import APIClient

from api.models import Company
from api.utils import TokenGenerator
from users.models import AuthUser

from .base_test import BaseTestCase


class AuthUserTest(BaseTestCase):
    company = None
    users = {}

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        from_date = dt.date.today()
        to_date = from_date.replace(year=from_date.year + 1)
        payload = {
            'name': 'Demo Company',
            'from_date': from_date,
            'to_date': to_date,
            'volume': 10,
        }
        cls.company = Company.objects.create(enable_login_uuid=False, **payload)

        sec_payload = {
            'name': 'Demo Company B',
            'from_date': from_date,
            'to_date': to_date,
            'volume': 10,
        }
        cls.second_company = Company.objects.create(enable_login_uuid=False, **sec_payload)

        payload = {'email': 'test@example.test', 'password': 'test1234'}
        user = AuthUser.objects.create_user(
            username='test@example.test', is_activated='active', **payload
        )
        demo_admins = Group.objects.get(name='demo_admin')
        user.groups.add(demo_admins)
        user.company = cls.company
        user.save()
        cls.users['admin'] = user

        payload = {'email': 'hr@example.test', 'password': 'test1234'}
        user = AuthUser.objects.create_user(
            username='hr@example.test', is_activated='active', **payload
        )
        hr_users = Group.objects.get(name='hr_user')
        user.groups.add(hr_users)
        user.company = cls.company
        user.save()
        cls.users['hr'] = user

        payload = {'email': 'user@example.test', 'password': 'test1234'}
        user = AuthUser.objects.create_user(
            username='user@example.test', is_activated='active', **payload
        )
        user.company = cls.company
        user.uuid = 'eebafa6bc0c544d8afa436a8a2252f05'
        user.save()
        cls.users['user'] = user

        payload = {'email': 'second_user@example.test', 'password': 'test1234'}
        user = AuthUser.objects.create_user(
            username='second_user@example.test', is_activated='active', **payload
        )
        user.company = cls.second_company
        user.save()
        cls.users['second_user'] = user

    @classmethod
    def tearDownClass(cls):
        AuthUser.objects.all().hard_delete()
        super().tearDownClass()

    def test_user_login_for_account_locking(self):
        path = '/api/v1/login/'
        payload = {'email': self.users['user'], 'password': 'wrongpassword', 'isAdmin': 'False'}
        for _i in range(5):
            response = self.client.post(path, payload)
        self.assertEqual(401, response.status_code, 'User account locked for 5 false attempts')
        updated_user = AuthUser.objects.filter(email=self.users['user']).last()
        self.assertEqual('LOCKED', updated_user.lock_status, 'User Account status should be LOCKED')

    def test_password_reset_for_lock(self):
        path = '/api/v1/password/reset/'
        passwordObject = TokenGenerator()
        token = passwordObject.make_token(self.users['user'])
        payload = {
            'password': 'Test@1234',
            'password_confirm': 'Test@1234',
            'token': token,
            'userid': 'eebafa6bc0c544d8afa436a8a2252f05',
        }
        response = self.client.post(path, payload)
        self.assertEqual(200, response.status_code, 'User Password has been reset')
        updated_user = AuthUser.objects.filter(email=self.users['user']).last()
        self.assertEqual(
            'UNLOCKED', updated_user.lock_status, 'User Account status should be UNLOCKED'
        )
        self.assertEqual(0, updated_user.no_login_attempt, 'User Account status should be UNLOCKED')

    def test_login_also_updates_last_login(self):
        path = '/api/v1/profile/'
        user = self.users['user']
        self.login(user.email, 'test1234')
        response = self.client.get(path)
        self._assert_last_login_is_today(response.data['profile']['last_login'])

        hr_user = self.users['hr']
        self.login(hr_user.email, 'test1234')
        response = self.client.get(path)
        self._assert_last_login_is_today(response.data['profile']['last_login'])

        admin_user = self.users['admin']
        self.login(admin_user.email, 'test1234')
        response = self.client.get(path)
        self._assert_last_login_is_today(response.data['profile']['last_login'])

    def _assert_last_login_is_today(self, last_login):
        last_login_dt = dt.datetime.fromisoformat(last_login)
        self.assertEqual(timezone.localdate(last_login_dt), timezone.localdate())

    def test_get_user(self):
        super().login('test@example.test', 'test1234')
        user = AuthUser.objects.filter(email='test@example.test')
        uuid = user.get().uuid
        path = '/api/v1/auth_user/' + str(uuid) + '/'
        response = self.client.get(path)
        self.assertEqual(
            200, response.status_code, 'Successful user get should give 200 Http status.'
        )

    def test_create_user_by_admin(self):
        user = self.__class__.users['admin']
        super().login(user.email, 'test1234')
        path = '/api/v1/auth_user/'
        email = 'test1@example.test'
        payload = {'email': email, 'password': 'test1234', 'company': str(self.company.uuid)}
        response = self.client.post(path, payload)
        self._verify_created_user(response, email)

    def test_create_user_by_hr(self):
        user = self.__class__.users['hr']
        super().login(user.email, 'test1234')
        path = '/api/v1/auth_user/'
        email = 'test1@example.test'
        payload = {'email': email, 'password': 'test1234', 'company': str(self.company.uuid)}
        response = self.client.post(path, payload)
        self._verify_created_user(response, email)

    def _verify_created_user(self, response, email):
        self.assertEqual(
            201, response.status_code, 'Successful user create should give 201 Http status.'
        )
        new_user = AuthUser.objects.filter(email=email)
        self.assertTrue(new_user.exists(), 'Successfully created user should be retrieveable.')
        new_user = new_user.get()
        self.assertEqual(email, new_user.username, "User's username should be the same as email.")
        self.assertEqual(
            email, new_user.email, "User's email should be the same as original value."
        )
        self.assertEqual(
            True, new_user.is_active, 'Default user attribute should be correctly set.'
        )
        self.assertEqual(
            False, new_user.is_staff, 'Default user attribute should be correctly set.'
        )
        self.assertEqual(
            False, new_user.is_superuser, 'Default user attribute should be correctly set.'
        )
        self.assertIsNotNone(new_user.company, 'User data should contain company data.')
        return new_user

    def test_create_user_without_password_by_admin(self):
        user = self.__class__.users['admin']
        super().login(user.email, 'test1234')
        path = '/api/v1/auth_user/'
        email = 'test1@example.test'
        payload = {'email': email, 'company': str(self.company.uuid)}
        response = self.client.post(path, payload)
        self._verify_created_user_without_password(response, email)

    def _verify_created_user_without_password(self, response, email):
        new_user = self._verify_created_user(response, email)
        self.assertEqual(
            True, new_user.is_active, 'Default user attribute should be correctly set.'
        )
        self.assertEqual(
            False, new_user.is_staff, 'Default user attribute should be correctly set.'
        )
        self.assertEqual(
            False, new_user.is_superuser, 'Default user attribute should be correctly set.'
        )
        # self.assertFalse(new_user.has_usable_password(), "User's password should not be usable if registered without password.")

    def test_create_user_without_password_by_hr(self):
        user = self.__class__.users['hr']
        super().login(user.email, 'test1234')
        path = '/api/v1/auth_user/'
        email = 'test1@example.test'
        payload = {'email': email, 'company': str(self.company.uuid)}
        response = self.client.post(path, payload)
        self._verify_created_user_without_password(response, email)

    def test_update_user_by_admin(self):
        user = self.__class__.users['admin']
        super().login(user.email, 'test1234')
        user = self.__class__.users['user']
        path = '/api/v1/auth_user/' + str(user.uuid) + '/'
        new_email = 'test1@example.test'
        payload = {'email': new_email}
        response = self.client.patch(path, payload)
        self._verify_updated_user(response, user, new_email)

    def test_user_can_see_their_details(self):
        user = self.users['user']
        super().login(user.email, 'test1234')
        path = '/api/v1/auth_user/' + str(user.uuid) + '/'
        response = self.client.get(path)
        self.assertEqual(200, response.status_code, 'User can see their details')

    def test_other_user_cant_see_your_details(self):
        user = self.users['user']
        hr_user = self.users['hr']
        super().login(user.email, 'test1234')
        path = '/api/v1/auth_user/' + str(hr_user.uuid) + '/'
        response = self.client.get(path)
        self.assertEqual(
            403, response.status_code, 'User can see other profiles if he is not hr of that company'
        )

    def test_hr_user_can_see_your_details(self):
        user = self.users['hr']
        hr_user = self.users['user']
        super().login(user.email, 'test1234')
        path = '/api/v1/auth_user/' + str(hr_user.uuid) + '/'
        response = self.client.get(path)
        self.assertEqual(
            200, response.status_code, 'Hr user can see your details if you are in the same company'
        )

    def test_hr_user_cant_see_your_details_if_you_are_different_comp(self):
        user = self.users['hr']
        second_user = self.users['second_user']
        super().login(user.email, 'test1234')
        path = '/api/v1/auth_user/' + str(second_user.uuid) + '/'
        response = self.client.get(path)
        self.assertEqual(
            403,
            response.status_code,
            "Hr user can't see your details if you are in a different company",
        )

    def test_demo_admin_can_see_everyone(self):
        user = self.users['admin']
        hr_user = self.users['hr']
        second_user = self.users['second_user']
        super().login(user.email, 'test1234')
        path = '/api/v1/auth_user/' + str(second_user.uuid) + '/'
        response = self.client.get(path)
        self.assertEqual(200, response.status_code, 'Demo admin cant see everything')
        path = '/api/v1/auth_user/' + str(hr_user.uuid) + '/'
        response = self.client.get(path)
        self.assertEqual(200, response.status_code, 'Demo admin cant see everything')

    def test_update_user_by_hr(self):
        hr_user = self.__class__.users['hr']
        super().login(hr_user.email, 'test1234')
        user = self.__class__.users['user']
        path = '/api/v1/auth_user/' + str(user.uuid) + '/'
        new_email = 'test2@example.test'
        payload = {'email': new_email}
        response = self.client.patch(path, payload)
        self._verify_updated_user(response, user, new_email)

    def _verify_updated_user(self, response, user, new_email):
        self.assertEqual(
            200, response.status_code, 'Successful user update should give 200 Http status.'
        )
        # removed by calin response is not suppose to contain a password due to security concerns
        # self.assertEqual(user.password, response.data['password'], 'Password should be the same if it is not updated.')
        updated_user = AuthUser.objects.filter(email=new_email)
        self.assertTrue(updated_user.exists(), 'Successfully updated user should be retrieveable.')

    def test_put_user(self):
        user = self.__class__.users['admin']
        super().login(user.email, 'test1234')
        payload = {'email': 'put@example.test', 'password': 'test1234'}
        user = AuthUser.objects.create_user(
            username='put@example.test', is_activated='active', **payload
        )
        user.company = self.__class__.company
        user.save()
        user = AuthUser.objects.filter(email='put@example.test').get()
        path = '/api/v1/auth_user/' + str(user.uuid) + '/'
        email = 'put1@example.test'
        payload = {'email': email, 'password': 'test1234'}
        response = self.client.put(path, payload)
        self.assertEqual(
            200, response.status_code, 'Successful user put/update should give 200 Http status.'
        )
        # removed by calin response is not suppose to contain a password due to security concerns
        # self.assertNotEqual(user.password, response.data['password'], 'Update response should not contain raw password.')
        self.assertNotEqual(user.email, response.data['email'], 'Email should differ after update.')

    def test_normal_user_cant_create_user(self):
        user = self.users['user']
        super().login(user.email, 'test1234')
        path = '/api/v1/auth_user/'
        payload = {'email': 'reset1@example.test', 'hr_user': 'true'}
        response = self.client.post(path, payload)
        self.assertEqual(
            403, response.status_code, 'Users that are not Demo Admin or Hr cant create users'
        )

    def test_normal_user_cant_edit_groups(self):
        user = self.users['user']
        super().login(user.email, 'test1234')
        path = '/api/v1/auth_user/' + str(user.uuid) + '/'
        payload = {
            'email': 'user@example.test',
            'hr_user': 'true',
            'dashboard_user': 'true',
            'demo_admin': 'true',
        }
        response = self.client.patch(path, payload)
        self.assertFalse('hr_user' in response.data, 'User did not set hr role')
        self.assertFalse('demo_admin' in response.data, 'User did not set demo admin role')
        self.assertFalse('dashboard_user' in response.data, 'User did not set dashboard role')

    def test_normal_user_cant_edit_profile(self):
        user = self.users['user']
        super().login(user.email, 'test1234')
        path = '/api/v1/auth_user/' + str(user.uuid) + '/'
        payload = {
            'email': 'user@example.test',
            'hr_user': 'true',
            'dashboard_user': 'true',
            'demo_admin': 'true',
        }
        response = self.client.patch(path, payload)
        self.assertFalse('hr_user' in response.data, 'User did not set hr role')
        self.assertFalse('demo_admin' in response.data, 'User did not set demo admin role')
        self.assertFalse('dashboard_user' in response.data, 'User did not set dashboard role')

    def test_hr_cant_edit_user_with_company(self):
        user = self.users['hr']
        super().login(user.email, 'test1234')
        path = '/api/v1/auth_user/' + str(user.uuid) + '/'
        payload = {'email': 'hr@example.test', 'company': self.second_company.uuid}
        response = self.client.patch(path, payload)
        self.assertNotEqual(response.data['company'], self.second_company.uuid)

    def test_normal_user_cant_edit_user_with_company(self):
        user = self.users['user']
        super().login(user.email, 'test1234')
        path = '/api/v1/auth_user/' + str(user.uuid) + '/'
        payload = {'email': user.email, 'company': self.second_company.uuid}
        response = self.client.patch(path, payload)
        self.assertNotEqual(response.data['company'], self.second_company.uuid)

    def test_demo_admin_can_edit_user_with_company(self):
        user = self.users['admin']
        super().login(user.email, 'test1234')
        path = '/api/v1/auth_user/' + str(user.uuid) + '/'
        payload = {'email': user.email, 'company': self.second_company.uuid}
        response = self.client.patch(path, payload)
        self.assertEqual(response.data['company'], self.second_company.uuid)

    def test_create_relationship_between_same_company(self):
        hr_user = self.users['hr']
        user = self.users['user']
        self.login(hr_user.email, 'test1234')
        path = '/api/v1/request/'
        response = self.client.post(path, {'manager': user.id})
        self.assertEqual(201, response.status_code, 'Status code should be 201')
        self.assertEqual(user.id, response.data['manager'], 'Manager id should be the same')
        self.assertEqual(
            hr_user.id, response.data['subordinate'], 'Subordinate id should be the same '
        )

    def test_create_reverse_relationship_between_same_company(self):
        hr_user = self.users['hr']
        user = self.users['user']
        self.login(user.email, 'test1234')
        path = '/api/v1/request/'
        response = self.client.post(path, {'subordinate': hr_user.id})
        self.assertEqual(201, response.status_code, 'Status code should be 201')
        self.assertEqual(hr_user.id, response.data['subordinate'], 'Manager id should be the same')
        self.assertEqual(user.id, response.data['manager'], 'Subordinate id should be the same ')

    def test_cant_accept_relationship(self):
        hr_user = self.users['hr']
        user = self.users['user']
        self.login(user.email, 'test1234')
        path = '/api/v1/request/'
        response = self.client.post(path, {'subordinate': hr_user.id})
        self.assertEqual(201, response.status_code, 'Status code should be 201')
        payload = {'status': 'approved'}
        response = self.client.patch(path + str(hr_user.id) + '/', payload)
        self.assertEqual(
            403, response.status_code, 'Status code should be 403, you cant force relationship'
        )

    def test_create_relationship_between_diff_company(self):
        hr_user = self.users['hr']
        second_user = self.users['second_user']
        self.login(hr_user.email, 'test1234')
        path = '/api/v1/request/'
        response = self.client.post(path, {'manager': second_user.id})
        self.assertEqual(
            403, response.status_code, 'Status code should be 403 for user from a diff company'
        )

    def test_user_crud_without_token(self):
        client = APIClient()
        path = '/api/v1/auth_user/'
        response = client.get(path)
        self.assertEqual(
            401, response.status_code, 'User list get without token should give 401 Http status.'
        )

        payload = {'email': 'new@example.test', 'password': 'test1234'}
        response = client.post(path, payload)
        self.assertEqual(
            401, response.status_code, 'User create without token should give 401 Http status.'
        )

        user = AuthUser.objects.filter(email='test@example.test')
        user = user.get()
        path = '/api/v1/auth_user/' + str(user.uuid) + '/'
        response = client.delete(path)
        self.assertEqual(
            401, response.status_code, 'User delete without token should give 401 Http status.'
        )

        payload = {'email': 'new@example.test'}
        response = client.patch(path, payload)
        self.assertEqual(
            401, response.status_code, 'User update without token should give 401 Http status.'
        )

        payload['password'] = 'test1234'
        response = client.put(path, payload)
        self.assertEqual(
            401,
            response.status_code,
            'User put/overwrite without token should give 401 Http status.',
        )


class UserSearchBaseTestCase(BaseTestCase):
    temp = {'password': 'test1234', 'department': 'Sales'}
    format = 'json'

    def tearDown(self):
        AuthUser.objects.all().hard_delete()
        Company.objects.all().hard_delete()

    def assign(self, template, first_name, last_name):
        tmp = template.copy()
        tmp['first_name'] = first_name
        tmp['last_name'] = last_name
        tmp['username'] = f'{first_name.lower()}.{last_name.lower()}'
        tmp['email'] = f'{tmp["username"]}@example.test'
        return tmp

    def create_user(self, first_name, last_name, company):
        payload = self.assign(self.temp, first_name, last_name)
        user = AuthUser.objects.create_user(is_activated='active', **payload)
        user.company_id = company
        user.save()
        return user

    def print_users(self, users):
        from api.serializers import (
            AdminAuthUserSerializer,
            HrAuthUserSerializer,
            LowAuthUserSerializer,
        )

        for user in users:
            if user.groups.filter('demo_admin').exists():
                serr = AdminAuthUserSerializer(user)
            elif user.groups.filter('hr_user').exists():
                serr = HrAuthUserSerializer(user)
            else:
                serr = LowAuthUserSerializer(user)
            print(serr.data)


class UserSearchTestByLastName(UserSearchBaseTestCase):
    def setUp(self):
        from_date = dt.date.today()
        to_date = from_date.replace(year=from_date.year + 1)
        payload = {
            'name': 'Demo Company Ltd',
            'from_date': from_date,
            'to_date': to_date,
            'volume': 100,
        }
        company = Company.objects.create(enable_login_uuid=False, **payload)
        super().create_user('A', 'Test', company)
        super().login('a.test@example.test', 'test1234')

        super().create_user('B', 'Test', company)
        super().create_user('C', 'Test', company)
        super().create_user('D', 'Test', company)
        super().create_user('E', 'Test', company)
        super().create_user('F', 'Test', company)
        super().create_user('G', 'Test', company)
        super().create_user('H', 'Test', company)
        super().create_user('I', 'Test', company)
        super().create_user('J', 'Test', company)
        super().create_user('K', 'Test', company)
        super().create_user('A', 'User Test', company)

    def test_user_search_in_default_page(self):
        path = '/api/v1/search/user/?results_per_page=10'
        payload = {'text': 'test'}
        response = self.client.post(path, payload)
        self.assertEqual(
            200, response.status_code, 'Successful user search should give 200 Http status.'
        )
        self.assertEqual(
            11,
            response.data['result_count'],
            'Successful user search should give correct result total count.',
        )
        self.assertEqual(
            10,
            len(response.data['results']),
            'Successful user search should give correct result count per page.',
        )
        self.assertEqual(
            1,
            len(response.data['departments']),
            'Successful user search should give correct department total count.',
        )
        self.assertEqual(
            'Sales',
            response.data['departments'][0],
            'Successful user search should give correct department total count.',
        )

        users = response.data['results']
        self.assertEqual(
            'B', users[0]['first_name'], 'User search results should be ordered by user first name.'
        )
        self.assertEqual(
            'Test',
            users[0]['last_name'],
            'User search results should be ordered by user last name.',
        )
        self.assertEqual(
            'K', users[9]['first_name'], 'User search results should be ordered by user first name.'
        )

    def test_user_search_in_next_page(self):
        path = '/api/v1/search/user/?page_number=2&results_per_page=10'
        payload = {'text': 'Test'}
        response = self.client.post(path, payload)
        self.assertEqual(
            200, response.status_code, 'Successful user search should give 200 Http status.'
        )
        self.assertEqual(
            11,
            response.data['result_count'],
            'Successful user search should give correct result total count.',
        )
        self.assertEqual(
            1,
            len(response.data['results']),
            'Successful user search should give correct result count per page.',
        )
        self.assertEqual(
            1,
            len(response.data['departments']),
            'Successful user search should give correct department total count.',
        )
        self.assertEqual(
            'Sales',
            response.data['departments'][0],
            'Successful user search should give correct department total count.',
        )

        users = response.data['results']
        self.assertEqual(
            'A', users[0]['first_name'], 'User search results should be ordered by user first name.'
        )
        self.assertEqual(
            'User Test',
            users[0]['last_name'],
            'User search results should be ordered by user last name.',
        )

    def test_user_search_with_specified_result_number_per_page(self):
        path = '/api/v1/search/user/?results_per_page=20'
        payload = {'text': 'test'}
        response = self.client.post(path, payload)
        self.assertEqual(
            200, response.status_code, 'Successful user search should give 200 Http status.'
        )
        self.assertEqual(
            11,
            response.data['result_count'],
            'Successful user search should give correct result total count.',
        )
        self.assertEqual(
            11,
            len(response.data['results']),
            'Successful user search should give correct result count per page.',
        )
        self.assertEqual(
            1,
            len(response.data['departments']),
            'Successful user search should give correct department total count.',
        )
        self.assertEqual(
            'Sales',
            response.data['departments'][0],
            'Successful user search should give correct department total count.',
        )

    def test_user_search_with_empty_result(self):
        path = '/api/v1/search/user/'
        payload = {'text': 'tester'}
        response = self.client.post(path, payload)
        self.assertEqual(
            200, response.status_code, 'Successful user search should give 200 Http status.'
        )
        self.assertEqual(
            0,
            response.data['result_count'],
            'Successful user search should give correct result total count.',
        )
        self.assertEqual(
            0,
            len(response.data['results']),
            'Successful user search should give correct result count per page.',
        )
        self.assertEqual(
            0,
            len(response.data['departments']),
            'Successful user search should give correct department total count.',
        )


class UserSearchTestByFirstName(UserSearchBaseTestCase):
    def assign(self, template, first_name, last_name):
        tmp = template.copy()
        tmp['first_name'] = first_name
        tmp['last_name'] = last_name
        tmp['username'] = f'test.{last_name.lower()}'
        tmp['email'] = f'{tmp["username"]}@example.test'
        return tmp

    def setUp(self):
        from_date = dt.date.today()
        to_date = from_date.replace(year=from_date.year + 1)
        payload = {
            'name': 'Demo Company Ltd',
            'from_date': from_date,
            'to_date': to_date,
            'volume': 100,
        }
        company = Company.objects.create(enable_login_uuid=False, **payload)
        super().create_user('テスト', 'A', company)
        super().login('test.a@example.test', 'test1234')

        super().create_user('テスト', 'B', company)
        super().create_user('テスト', 'C', company)
        super().create_user('テスト', 'D', company)
        super().create_user('テスト', 'E', company)
        super().create_user('テスト', 'F', company)
        super().create_user('テスト', 'G', company)
        super().create_user('テスト', 'H', company)
        super().create_user('テスト', 'I', company)
        super().create_user('テスト', 'J', company)
        super().create_user('テスト', 'K', company)

        super().create_user('テスト1', 'B1', company)
        super().create_user('テスト2', 'C1', company)
        super().create_user('テスト3', 'D1', company)
        super().create_user('テスト4', 'E1', company)
        super().create_user('テスト5', 'F1', company)
        super().create_user('テスト6', 'G1', company)
        super().create_user('テスト7', 'H1', company)
        super().create_user('テスト8', 'I1', company)
        super().create_user('テスト9', 'J1', company)
        super().create_user('テスト10', 'K10', company)

        super().create_user('テスト11', 'B11', company)
        super().create_user('テスト12', 'C12', company)
        super().create_user('テスト13', 'D13', company)
        super().create_user('テスト14', 'E14', company)
        super().create_user('テスト15', 'F15', company)
        super().create_user('テスト16', 'G16', company)
        super().create_user('テスト17', 'H17', company)
        super().create_user('テスト18', 'I18', company)
        super().create_user('テスト19', 'J19', company)
        super().create_user('テスト20', 'K20', company)

        super().create_user('テスト21', 'K21', company)

    def test_user_search_in_default_page(self):
        path = '/api/v1/search/user/'
        payload = {'text': 'テスト'}
        response = self.client.post(path, payload)
        self.assertEqual(
            200, response.status_code, 'Successful user search should give 200 Http status.'
        )
        self.assertEqual(
            31,
            response.data['result_count'],
            'Successful user search should give correct result total count.',
        )
        self.assertEqual(
            30,
            len(response.data['results']),
            'Successful user search should give correct result count per page.',
        )
        self.assertEqual(
            1,
            len(response.data['departments']),
            'Successful user search should give correct department total count.',
        )
        self.assertEqual(
            'Sales',
            response.data['departments'][0],
            'Successful user search should give correct department total count.',
        )

        users = response.data['results']
        self.assertEqual(
            'B', users[0]['last_name'], 'User search results should be ordered by user last name.'
        )
        self.assertEqual(
            'テスト',
            users[0]['first_name'],
            'User search results should be ordered by user first name.',
        )
        self.assertEqual(
            'E', users[9]['last_name'], 'User search results should be ordered by user last name.'
        )

    def test_user_search_in_next_page(self):
        path = '/api/v1/search/user/?page_number=2'
        payload = {'text': 'テスト'}
        response = self.client.post(path, payload)
        self.assertEqual(
            200, response.status_code, 'Successful user search should give 200 Http status.'
        )
        self.assertEqual(
            31,
            response.data['result_count'],
            'Successful user search should give correct result total count.',
        )
        self.assertEqual(
            1,
            len(response.data['results']),
            'Successful user search should give correct result count per page.',
        )
        self.assertEqual(
            1,
            len(response.data['departments']),
            'Successful user search should give correct department total count.',
        )
        self.assertEqual(
            'Sales',
            response.data['departments'][0],
            'Successful user search should give correct department total count.',
        )

        users = response.data['results']
        self.assertEqual(
            'K21', users[0]['last_name'], 'User search results should be ordered by user last name.'
        )
        self.assertEqual(
            'テスト21',
            users[0]['first_name'],
            'User search results should be ordered by user first name.',
        )


class UserSearchTestByEmployeeId(UserSearchBaseTestCase):
    id = 0

    def set_employee_id(self, user):
        self.id += 1
        user.employee_id = 'IBD-' + str(self.id)
        user.save()

    def setUp(self):
        from_date = dt.date.today()
        to_date = from_date.replace(year=from_date.year + 1)
        payload = {
            'name': 'Demo Company Ltd',
            'from_date': from_date,
            'to_date': to_date,
            'volume': 100,
        }
        company = Company.objects.create(enable_login_uuid=False, **payload)
        self.set_employee_id(super().create_user('A', 'Test', company))
        super().login('a.test@example.test', 'test1234')

        self.set_employee_id(super().create_user('B', 'Test', company))
        self.set_employee_id(super().create_user('C', 'Test', company))
        self.set_employee_id(super().create_user('D', 'Test', company))
        self.set_employee_id(super().create_user('E', 'Test', company))
        self.set_employee_id(super().create_user('F', 'Test', company))
        self.set_employee_id(super().create_user('G', 'Test', company))
        self.set_employee_id(super().create_user('H', 'Test', company))
        self.set_employee_id(super().create_user('I', 'Test', company))
        self.set_employee_id(super().create_user('J', 'Test', company))
        self.set_employee_id(super().create_user('A', 'User Test', company))

        self.set_employee_id(super().create_user('J1', 'Test', company))
        self.set_employee_id(super().create_user('J2', 'Test', company))
        self.set_employee_id(super().create_user('J3', 'Test', company))
        self.set_employee_id(super().create_user('J4', 'Test', company))
        self.set_employee_id(super().create_user('J5', 'Test', company))
        self.set_employee_id(super().create_user('J6', 'Test', company))
        self.set_employee_id(super().create_user('J7', 'Test', company))
        self.set_employee_id(super().create_user('J8', 'Test', company))
        self.set_employee_id(super().create_user('J9', 'Test', company))
        self.set_employee_id(super().create_user('J0', 'Test', company))

        self.set_employee_id(super().create_user('J11', 'Test', company))
        self.set_employee_id(super().create_user('J12', 'Test', company))
        self.set_employee_id(super().create_user('J13', 'Test', company))
        self.set_employee_id(super().create_user('J14', 'Test', company))
        self.set_employee_id(super().create_user('J15', 'Test', company))
        self.set_employee_id(super().create_user('J16', 'Test', company))
        self.set_employee_id(super().create_user('J17', 'Test', company))
        self.set_employee_id(super().create_user('J18', 'Test', company))
        self.set_employee_id(super().create_user('J19', 'Test', company))
        self.set_employee_id(super().create_user('J20', 'Test', company))
        self.set_employee_id(super().create_user('J21', 'Test', company))

    def test_user_search_in_default_page(self):
        path = '/api/v1/search/user/'
        payload = {'text': 'IBD'}
        response = self.client.post(path, payload)
        self.assertEqual(
            200, response.status_code, 'Successful user search should give 200 Http status.'
        )
        self.assertEqual(
            31,
            response.data['result_count'],
            'Successful user search should give correct result total count.',
        )
        self.assertEqual(
            30,
            len(response.data['results']),
            'Successful user search should give correct result count per page.',
        )
        self.assertEqual(
            1,
            len(response.data['departments']),
            'Successful user search should give correct department total count.',
        )
        self.assertEqual(
            'Sales',
            response.data['departments'][0],
            'Successful user search should give correct department total count.',
        )

        users = response.data['results']
        self.assertEqual(
            'B', users[0]['first_name'], 'User search results should be ordered by user first name.'
        )
        self.assertEqual(
            'Test',
            users[0]['last_name'],
            'User search results should be ordered by user last name.',
        )
        self.assertEqual(
            'J0',
            users[9]['first_name'],
            'User search results should be ordered by user first name.',
        )

    def test_user_search_in_next_page(self):
        path = '/api/v1/search/user/?page_number=2'
        payload = {'text': 'ibd'}
        response = self.client.post(path, payload)
        self.assertEqual(
            200, response.status_code, 'Successful user search should give 200 Http status.'
        )
        self.assertEqual(
            31,
            response.data['result_count'],
            'Successful user search should give correct result total count.',
        )
        self.assertEqual(
            1,
            len(response.data['results']),
            'Successful user search should give correct result count per page.',
        )
        self.assertEqual(
            1,
            len(response.data['departments']),
            'Successful user search should give correct department total count.',
        )
        self.assertEqual(
            'Sales',
            response.data['departments'][0],
            'Successful user search should give correct department total count.',
        )

        users = response.data['results']
        self.assertEqual(
            'A', users[0]['first_name'], 'User search results should be ordered by user first name.'
        )
        self.assertEqual(
            'User Test',
            users[0]['last_name'],
            'User search results should be ordered by user last name.',
        )


class UserSearchTestByDepartment(UserSearchBaseTestCase):
    id = -1
    departments = ['Sales', 'IT', 'HR']

    def set_department(self, user):
        self.id += 1
        user.department = self.departments[self.id % 3]
        user.save()

    def setUp(self):
        from_date = dt.date.today()
        to_date = from_date.replace(year=from_date.year + 1)
        payload = {
            'name': 'Demo Company Ltd',
            'from_date': from_date,
            'to_date': to_date,
            'volume': 100,
        }
        company = Company.objects.create(enable_login_uuid=False, **payload)
        self.set_department(super().create_user('A', 'Test', company))
        super().login('a.test@example.test', 'test1234')

        self.set_department(super().create_user('B', 'Test', company))
        self.set_department(super().create_user('C', 'Test', company))
        self.set_department(super().create_user('D', 'Test', company))
        self.set_department(super().create_user('E', 'Test', company))
        self.set_department(super().create_user('F', 'Test', company))
        self.set_department(super().create_user('G', 'Test', company))
        self.set_department(super().create_user('H', 'Test', company))
        self.set_department(super().create_user('I', 'Test', company))
        self.set_department(super().create_user('J', 'Test', company))
        self.set_department(super().create_user('K', 'Test', company))
        self.set_department(super().create_user('A', 'User Test', company))

    def test_user_search_with_department_name(self):
        path = '/api/v1/search/user/'
        payload = {'text': 'hr'}
        response = self.client.post(path, payload)
        self.assertEqual(
            200, response.status_code, 'Successful user search should give 200 Http status.'
        )
        self.assertEqual(
            4,
            response.data['result_count'],
            'Successful user search should give correct result total count.',
        )
        self.assertEqual(
            4,
            len(response.data['results']),
            'Successful user search should give correct result count per page.',
        )
        self.assertEqual(
            1,
            len(response.data['departments']),
            'Successful user search should give correct department total count.',
        )
        self.assertEqual(
            'HR',
            response.data['departments'][0],
            'Successful user search should give correct department total count.',
        )

        users = response.data['results']
        self.assertEqual(
            'C', users[0]['first_name'], 'User search results should be ordered by user first name.'
        )
        self.assertEqual(
            'Test',
            users[0]['last_name'],
            'User search results should be ordered by user last name.',
        )
        self.assertEqual(
            'HR',
            users[0]['department'],
            'User search results should give correct department value.',
        )
        self.assertEqual(
            'I', users[2]['first_name'], 'User search results should be ordered by user first name.'
        )

    def test_user_search_from_multiple_departments(self):
        path = '/api/v1/search/user/'
        payload = {'text': 'Test'}
        response = self.client.post(path, payload)
        self.assertEqual(
            200, response.status_code, 'Successful user search should give 200 Http status.'
        )
        self.assertEqual(
            11,
            response.data['result_count'],
            'Successful user search should give correct result total count.',
        )
        self.assertEqual(
            11,
            len(response.data['results']),
            'Successful user search should give correct result count per page.',
        )
        self.assertEqual(
            3,
            len(response.data['departments']),
            'Successful user search should give correct department total count.',
        )
        self.assertTrue(
            'HR' in response.data['departments'],
            'Successful user search should give correct department list.',
        )
        self.assertTrue(
            'IT' in response.data['departments'],
            'Successful user search should give correct department list.',
        )
        self.assertTrue(
            'Sales' in response.data['departments'],
            'Successful user search should give correct department list.',
        )

        users = response.data['results']
        self.assertEqual(
            'B', users[0]['first_name'], 'User search results should be ordered by user first name.'
        )
        self.assertEqual(
            'Test',
            users[0]['last_name'],
            'User search results should be ordered by user last name.',
        )
        self.assertEqual(
            'K', users[9]['first_name'], 'User search results should be ordered by user first name.'
        )

    def test_user_search_with_text_and_department_as_input(self):
        path = '/api/v1/search/user/'
        payload = {'text': 'Test', 'department': 'HR'}
        response = self.client.post(path, payload)
        self.assertEqual(
            200, response.status_code, 'Successful user search should give 200 Http status.'
        )
        self.assertEqual(
            4,
            response.data['result_count'],
            'Successful user search should give correct result total count.',
        )
        self.assertEqual(
            4,
            len(response.data['results']),
            'Successful user search should give correct result count per page.',
        )
        self.assertEqual(
            3,
            len(response.data['departments']),
            'Successful user search should give correct department total count.',
        )
        self.assertTrue(
            'HR' in response.data['departments'],
            'Successful user search should give correct department list.',
        )
        self.assertTrue(
            'IT' in response.data['departments'],
            'Successful user search should give correct department list.',
        )
        self.assertTrue(
            'Sales' in response.data['departments'],
            'Successful user search should give correct department list.',
        )

        users = response.data['results']
        self.assertEqual(
            'C', users[0]['first_name'], 'User search results should be ordered by user first name.'
        )
        self.assertEqual(
            'Test',
            users[0]['last_name'],
            'User search results should be ordered by user last name.',
        )
        self.assertEqual(
            'HR',
            users[0]['department'],
            'User search results should give correct department value.',
        )
        self.assertEqual(
            'I', users[2]['first_name'], 'User search results should be ordered by user first name.'
        )


class PasswordResetTokenTimeoutTest(SimpleTestCase):
    def test_password_reset_token_expires_after_configured_timeout(self):
        user = AuthUser(pk=1, password='encoded-password', email='test@example.test')
        token_generator = TokenGenerator()
        created_at = dt.datetime(2026, 1, 1)

        with patch.object(token_generator, '_now', return_value=created_at):
            token = token_generator.make_token(user)

        timeout = 14 * 24 * 60 * 60
        self.assertEqual(settings.PASSWORD_RESET_TIMEOUT, timeout)
        with patch.object(
            token_generator,
            '_now',
            return_value=created_at + dt.timedelta(seconds=timeout),
        ):
            self.assertTrue(token_generator.check_token(user, token))

        with patch.object(
            token_generator,
            '_now',
            return_value=created_at + dt.timedelta(seconds=timeout + 1),
        ):
            self.assertFalse(token_generator.check_token(user, token))
