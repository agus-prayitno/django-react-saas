import datetime

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group

from api.models import Company

from .base_test import BaseTestCase
from .support.assertions import assert_valid_schema


class CompanyUsers(BaseTestCase):
    def setUp(self):
        from_date = datetime.date.today()
        to_date = from_date.replace(year=from_date.year + 1)
        payload = {'password': 'test1234'}
        company_A_payload = {
            'name': 'Demo Company',
            'from_date': from_date,
            'to_date': to_date,
            'volume': 10,
        }
        company_B_payload = {
            'name': 'Demo Company B',
            'from_date': from_date,
            'to_date': to_date,
            'volume': 10,
        }
        self.companyA = Company.objects.create(enable_login_uuid=False, **company_A_payload)
        self.companyB = Company.objects.create(enable_login_uuid=False, **company_B_payload)

        self.dashboard_user = get_user_model().objects.create_user(
            email='dash@example.test',
            username='dash@example.test',
            is_activated='active',
            company=self.companyA,
            **payload,
        )
        self.hr_user = get_user_model().objects.create_user(
            email='hr@example.test',
            company=self.companyA,
            username='hr@example.test',
            is_activated='active',
            **payload,
        )
        self.demo_admin = get_user_model().objects.create_user(
            email='admin@example.test',
            company=self.companyA,
            username='admin@example.test',
            is_activated='active',
            **payload,
        )
        self.companyB_hr = get_user_model().objects.create_user(
            email='companyBHR@company.com',
            company=self.companyB,
            username='companyBHR@company.com',
            is_activated='active',
            **payload,
        )

        demo_admins = Group.objects.get(name='demo_admin')
        dashboard_users = Group.objects.get(name='dashboard_user')
        hr_users = Group.objects.get(name='hr_user')

        self.dashboard_user.groups.add(dashboard_users)
        self.hr_user.groups.add(hr_users)
        self.demo_admin.groups.add(demo_admins)
        self.companyB_hr.groups.add(hr_users)

    def tearDown(self):
        get_user_model().objects.all().hard_delete()
        Company.objects.all().hard_delete()

    def test_json_schema(self):
        company_uuid = self.companyA.uuid
        path = f'/api/v1/company/{company_uuid}/users/'
        self.login('hr@example.test', 'test1234')
        response = self.client.get(path)
        assert_valid_schema(response.data, 'company_users.json')

    def test_dashboard_user_cant_view(self):
        company_uuid = self.companyA.uuid
        path = f'/api/v1/company/{company_uuid}/users/'
        self.login('dash@example.test', 'test1234')
        response = self.client.get(path)
        self.assertEqual(403, response.status_code, 'Dashboard user should give 403 HTTP status.')

    def test_hr_user_can_view_company_users(self):
        company_uuid = self.companyA.uuid
        path = f'/api/v1/company/{company_uuid}/users/'
        self.login('hr@example.test', 'test1234')
        response = self.client.get(path)
        self.assertEqual(200, response.status_code, 'Hr user should give 200 HTTP status.')
        self.assertEqual(3, response.data['count'], '3 Users should be displayed for hr user')

    def test_demo_admin_can_view_all_users(self):
        companyA_uuid = self.companyA.uuid
        companyB_uuid = self.companyB.uuid
        path = f'/api/v1/company/{companyA_uuid}/users/'
        self.login('admin@example.test', 'test1234')
        response = self.client.get(path)
        self.assertEqual(200, response.status_code, 'demo admin should get 200 HTTP status.')
        self.assertEqual(
            3, response.data['count'], '3 Users should be displayed for demo admin user'
        )
        path = f'/api/v1/company/{companyB_uuid}/users/'
        response = self.client.get(path)
        self.assertEqual(200, response.status_code, 'demo admin should give 200 HTTP status.')
        self.assertEqual(
            1, response.data['count'], '1 Users should be displayed for demo admin user'
        )

    def test_hr_user_cant_see_other_company(self):
        companyB_uuid = self.companyB.uuid
        path = f'/api/v1/company/{companyB_uuid}/users/'
        self.login('hr@example.test', 'test1234')
        response = self.client.get(path)
        self.assertEqual(
            403, response.status_code, 'Hr user from company A should not see company B'
        )

    def test_cant_delete_logged_in_user(self):
        companyB_uuid = self.companyB.uuid
        companyB_user_uuid = self.companyB_hr.uuid
        self.login('companyBHR@company.com', 'test1234')
        path = f'/api/v1/company/{companyB_uuid}/users/?uuid={companyB_user_uuid}'
        response = self.client.delete(path)
        self.assertEqual(403, response.status_code, 'Cant Delete Own User')

    def test_dashboard_cant_delete_users(self):
        companyA_uuid = self.companyA.uuid
        self.login('dash@example.test', 'test1234')
        path = f'/api/v1/company/{companyA_uuid}/users/?uuid={self.hr_user.uuid}'
        response = self.client.delete(path)
        self.assertEqual(403, response.status_code, 'Dashboard cant delete users')

    def test_hr_can_delete_users(self):
        companyA_uuid = self.companyA.uuid
        self.login('hr@example.test', 'test1234')
        path = f'/api/v1/company/{companyA_uuid}/users/?uuid={self.dashboard_user.uuid}'
        response = self.client.delete(path)
        self.assertEqual(204, response.status_code, 'Hr can delete users')

    def test_demo_admin_can_delete_multiple_users(self):
        companyA_uuid = self.companyA.uuid
        self.login('admin@example.test', 'test1234')
        path = f'/api/v1/company/{companyA_uuid}/users/?uuid={self.dashboard_user.uuid},{self.hr_user.uuid}'
        response = self.client.delete(path)
        self.assertEqual(204, response.status_code, 'Demo admin can delete multiple users')

    def test_hr_can_get_history_own_company(self):
        company_uuid = self.companyA.uuid
        path = f'/api/v1/company/{company_uuid}/history/'
        hr_user = self.hr_user
        self.login(hr_user.email, 'test1234')
        response = self.client.get(path)
        self.assertEqual(200, response.status_code, 'Hr users should have access to history')

    def test_other_person_cant_get_history_own_company(self):
        company_uuid = self.companyB.uuid
        path = f'/api/v1/company/{company_uuid}/history/'
        dashboard_user = self.dashboard_user
        self.login(dashboard_user.email, 'test1234')
        response = self.client.get(path)
        self.assertEqual(
            403, response.status_code, 'Users outside company should not have access to history'
        )
