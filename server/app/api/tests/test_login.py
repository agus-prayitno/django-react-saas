from django.test import TestCase
from rest_framework.test import APIRequestFactory

from api.models import Company
from users.models import AuthUser

from ..views import Login, LoginWithEmployeeId


class LoginTests(TestCase):
    def setUp(self):
        self.factory = APIRequestFactory()
        self.format = 'json'
        self.end_point = '/api/v1/login/'
        self.view = Login.as_view()
        payload = {'email': 'test@example.test', 'password': 'test1234'}
        self.company = Company.objects.create(
            uuid='553cbe2b-14a9-44c6-9d22-b38125b29dc0',
            name='Demo Company 123',
            from_date='2019-01-01',
            volume=100,
            order_id='1234',
            is_deleted=False,
            skip_update_mail=False,
            enable_login_uuid=False,
        )
        self.user = AuthUser.objects.create_user(
            username='test', is_activated='active', company=self.company, **payload
        )

    def tearDown(self):
        AuthUser.objects.all().hard_delete()

    def test_successful_login(self):
        payload = {'email': 'test@example.test', 'password': 'test1234', 'isAdmin': 'False'}
        response = self.client.post(self.end_point, payload)
        self.assertEqual(200, response.status_code, 'Succesful login should give 200 Http status.')
        self.assertTrue(
            'access' in response.data, 'Successful login should return access JWT token.'
        )
        self.assertTrue(
            'refresh' in response.data, 'Successful login should return refresh JWT token.'
        )

    def test_failed_login_with_incorrect_password(self):
        payload = {'email': 'test@example.test', 'password': 'test12345', 'isAdmin': 'False'}
        response = self.client.post(self.end_point, payload)
        self.assertEqual(
            401, response.status_code, 'Login with incorrect password should give 401 Http status.'
        )
        self.assertFalse(
            'access' in response.data, 'Failed login should NOT return access JWT token.'
        )
        self.assertFalse(
            'refresh' in response.data, 'Failed login should NOT return refresh JWT token.'
        )

    def test_failed_login_with_incorrect_email(self):
        payload = {'email': 'test1@example.test', 'password': 'test1234', 'isAdmin': 'False'}
        response = self.client.post(self.end_point, payload)
        self.assertEqual(
            401, response.status_code, 'Login with incorrect email should give 401 Http status.'
        )
        self.assertFalse(
            'access' in response.data, 'Failed login should NOT return access JWT token.'
        )
        self.assertFalse(
            'refresh' in response.data, 'Failed login should NOT return refresh JWT token.'
        )

    def test_failed_login_enable_login_uuid(self):
        self.company.enable_login_uuid = True
        self.company.save()
        payload = {'email': 'test@example.test', 'password': 'test1234', 'isAdmin': 'False'}
        response = self.client.post(self.end_point, payload)
        self.assertEqual(
            401,
            response.status_code,
            'Login with employee id enabled should return 401 Http status.',
        )
        self.assertFalse(
            'access' in response.data, 'Failed login should NOT return access JWT token.'
        )
        self.assertFalse(
            'refresh' in response.data, 'Failed login should NOT return refresh JWT token.'
        )

    def test_failed_login_enable_login_uuid_without_account_lock(self):
        self.company.enable_login_uuid = True
        self.company.save()
        payload = {'email': 'test@example.test', 'password': 'test1234', 'isAdmin': 'False'}
        for _i in range(5):
            response = self.client.post(self.end_point, payload)
        self.assertEqual(
            401,
            response.status_code,
            'Login with employee id enabled should return 401 Http status.',
        )
        self.assertEqual(
            'UNLOCKED',
            self.user.lock_status,
            'Login failure due to enable_login_uuid field should not lock account.',
        )
        self.assertFalse(
            'access' in response.data, 'Failed login should NOT return access JWT token.'
        )
        self.assertFalse(
            'refresh' in response.data, 'Failed login should NOT return refresh JWT token.'
        )


class LoginWithEmpIdTests(TestCase):
    def setUp(self):
        self.factory = APIRequestFactory()
        self.view = LoginWithEmployeeId.as_view()
        self.company = Company.objects.create(
            uuid='553cbe2b-14a9-44c6-9d22-b38125b29dc0',
            name='Demo Company 123',
            from_date='2019-01-01',
            volume=100,
            order_id='1234',
            is_deleted=False,
            skip_update_mail=False,
            enable_login_uuid=True,
        )
        self.user = AuthUser.objects.create_user(
            email='test@example.test',
            password='test1234',
            username='test',
            is_activated='active',
            employee_id='1234567890123456789012345',
            company=self.company,
        )
        self.end_point = '/api/v1/login/' + str(self.company.uuid) + '/'

    def tearDown(self):
        AuthUser.objects.all().hard_delete()

    def test_successful_login(self):
        payload = {
            'employee_id': '1234567890123456789012345',
            'password': 'test1234',
            'isAdmin': 'False',
        }
        response = self.client.post(self.end_point, payload)
        self.assertEqual(200, response.status_code, 'Succesful login should give 200 Http status.')
        self.assertTrue(
            'access' in response.data, 'Successful login should return access JWT token.'
        )
        self.assertTrue(
            'refresh' in response.data, 'Successful login should return refresh JWT token.'
        )

    def test_failed_login_with_incorrect_password(self):
        payload = {
            'employee_id': '1234567890123456789012345',
            'password': 'test12345',
            'isAdmin': 'False',
        }
        response = self.client.post(self.end_point, payload)
        self.assertEqual(
            401, response.status_code, 'Login with incorrect password should give 401 Http status.'
        )
        self.assertFalse(
            'access' in response.data, 'Failed login should NOT return access JWT token.'
        )
        self.assertFalse(
            'refresh' in response.data, 'Failed login should NOT return refresh JWT token.'
        )

    def test_failed_login_with_incorrect_employeeid(self):
        payload = {
            'employee_id': '123456789012345678900000',
            'password': 'test1234',
            'isAdmin': 'False',
        }
        response = self.client.post(self.end_point, payload)
        self.assertEqual(
            401, response.status_code, 'Login with incorrect email should give 401 Http status.'
        )
        self.assertFalse(
            'access' in response.data, 'Failed login should NOT return access JWT token.'
        )
        self.assertFalse(
            'refresh' in response.data, 'Failed login should NOT return refresh JWT token.'
        )

    def test_failed_login_disabled_login_uuid(self):
        self.company.enable_login_uuid = False
        self.company.save()
        payload = {
            'employee_id': '1234567890123456789012345',
            'password': 'test1234',
            'isAdmin': 'False',
        }
        response = self.client.post(self.end_point, payload)
        self.assertEqual(
            401,
            response.status_code,
            'Login with employee id disabled should return 401 Http status.',
        )
        self.assertFalse(
            'access' in response.data, 'Failed login should NOT return access JWT token.'
        )
        self.assertFalse(
            'refresh' in response.data, 'Failed login should NOT return refresh JWT token.'
        )

    def test_failed_login_disabled_login_uuid_without_account_lock(self):
        self.company.enable_login_uuid = False
        self.company.save()
        payload = {
            'employee_id': '1234567890123456789012345',
            'password': 'test1234',
            'isAdmin': 'False',
        }
        for _i in range(5):
            response = self.client.post(self.end_point, payload)
        self.assertEqual(
            401,
            response.status_code,
            'Login with employee id disabled should return 401 Http status.',
        )
        self.assertEqual(
            'UNLOCKED',
            self.user.lock_status,
            'Login failure due to enable_login_uuid field should not lock account.',
        )
        self.assertFalse(
            'access' in response.data, 'Failed login should NOT return access JWT token.'
        )
        self.assertFalse(
            'refresh' in response.data, 'Failed login should NOT return refresh JWT token.'
        )
