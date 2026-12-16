import datetime

from django.contrib.auth.models import Group
from rest_framework.test import APIClient

from users.models import AuthUser

from ..models import Company
from .base_test import BaseTestCase


class CompanyTest(BaseTestCase):
    def setUp(self):
        payload = {'email': 'test@example.test', 'password': 'test1234'}
        company = Company.objects.create(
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
            username='test@example.test', is_activated='active', company=company, **payload
        )
        demo_admins = Group.objects.get(name='demo_admin')
        self.user.groups.add(demo_admins)

        hr_payload = {'email': 'hr@example.test', 'password': 'test1234'}
        self.hr_user = AuthUser.objects.create_user(
            username='hr@example.test', is_activated='active', company=company, **hr_payload
        )
        hr_user_group = Group.objects.get(name='hr_user')
        self.hr_user.groups.add(hr_user_group)

        self.normal_user = AuthUser.objects.create_user(
            username='normal@example.test',
            is_activated='active',
            email='normal@example.test',
            password='test1234',
            company=company,
        )

        self.login('test@example.test', 'test1234')

    def tearDown(self):
        Company.objects.all().hard_delete()

    def _create_one_company(self, name):
        from_date = datetime.date.today()
        to_date = from_date.replace(year=from_date.year + 1)
        payload = {
            'name': name,
            'from_date': from_date,
            'to_date': to_date,
            'volume': 10,
        }
        object = Company.objects.create(enable_login_uuid=False, **payload)
        return object

    def test_get_company_list_as_admin(self):
        self._create_one_company('Demo Company Ltd.')
        path = '/api/v1/company/'
        response = self.client.get(path)
        self.assertEqual(
            200, response.status_code, 'Successful company list get should give 200 Http status.'
        )
        self.assertEqual(
            2, len(response.data), 'Company list get should return correct number of companies.'
        )

        self._create_one_company('IBD')
        response = self.client.get(path)
        self.assertEqual(
            200, response.status_code, 'Successful company list get should give 200 Http status.'
        )
        self.assertEqual(
            3, len(response.data), 'Company list get should return correct number of companies.'
        )

    def test_get_company_list_as_hr(self):
        self._create_one_company('Demo Company Ltd.')
        self.login('hr@example.test', 'test1234')
        path = '/api/v1/company/'
        response = self.client.get(path)
        self.assertEqual(403, response.status_code, 'Hr can not see company list')

    def test_get_company(self):
        self._create_one_company('Demo Company Ltd.')
        company = Company.objects.filter(name='Demo Company Ltd.')
        company = company.get()
        path = '/api/v1/company/' + str(company.uuid) + '/'
        response = self.client.get(path)
        self.assertEqual(
            200, response.status_code, 'Successful company get should give 200 Http status.'
        )
        self.assertEqual(
            company.pk, response.data['id'], 'Successful company get should give expected data.'
        )
        self.assertEqual(
            'Demo Company Ltd.',
            response.data['name'],
            'Successful company get should give expected data.',
        )

    def test_get_company_as_hr_from_different_company(self):
        company = self._create_one_company('Demo Company Ltd.')
        second_company = self._create_one_company('Demo Company B Ltd.')
        path = '/api/v1/company/' + str(second_company.uuid) + '/'
        hr_user = self.hr_user
        hr_user.company = company
        hr_user.save()
        self.login(self.hr_user.email, 'test1234')
        response = self.client.get(path)
        self.assertEqual(
            403, response.status_code, 'Hr Users from other companies cant create view users.'
        )

    def test_get_company_as_hr(self):
        company = self._create_one_company('Demo Company Ltd.')
        path = '/api/v1/company/' + str(company.uuid) + '/'
        hr_user = self.hr_user
        hr_user.company = company
        hr_user.save()
        self.login(self.hr_user.email, 'test1234')
        response = self.client.get(path)
        self.assertEqual(
            200, response.status_code, 'Successful company get should give 200 Http status.'
        )
        self.assertEqual(
            company.pk, response.data['id'], 'Successful company get should give expected data.'
        )
        self.assertEqual(
            'Demo Company Ltd.',
            response.data['name'],
            'Successful company get should give expected data.',
        )

    def test_update_company(self):
        self._create_one_company('Demo Company Ltd.')
        company = Company.objects.filter(name='Demo Company Ltd.')
        company = company.get()
        path = '/api/v1/company/' + str(company.uuid) + '/'
        payload = {'volume': 99}
        response = self.client.patch(path, payload)
        self.assertEqual(
            200, response.status_code, 'Successful company update should give 200 Http status.'
        )

        new_company = Company.objects.filter(name='Demo Company Ltd.')
        new_company = new_company.get()
        self.assertNotEqual(
            company.volume,
            new_company.volume,
            'Updated company data should differ than original data.',
        )
        self.assertEqual(99, new_company.volume, 'Updated company data should be as expected.')

    def test_update_company_as_hr(self):
        company = self._create_one_company('Demo Company Ltd.')
        payload = {'volume': 99}
        hr_user = self.hr_user
        hr_user.company = company
        hr_user.save()
        path = '/api/v1/company/' + str(company.uuid) + '/'

        self.login(self.hr_user.email, 'test1234')
        response = self.client.patch(path, payload)
        self.assertEqual(
            403, response.status_code, 'Companies not allowed to update details about company.'
        )

    def test_update_company_as_hr_different_company(self):
        company = self._create_one_company('Demo Company Ltd.')
        second_company = self._create_one_company('Demo Company B Ltd.')
        payload = {'volume': 99}
        hr_user = self.hr_user
        hr_user.company = company
        hr_user.save()
        path = '/api/v1/company/' + str(second_company.uuid) + '/'

        self.login(hr_user.email, 'test1234')
        response = self.client.patch(path, payload)
        self.assertEqual(403, response.status_code, 'Cand update different company.')

    def test_update_company_as_normal_user(self):
        company = self._create_one_company('Demo Company Ltd.')
        payload = {'volume': 99}
        user = self.normal_user
        user.company = company
        user.save()
        path = '/api/v1/company/' + str(company.uuid) + '/'

        self.login(user.email, 'test1234')
        response = self.client.patch(path, payload)
        self.assertEqual(403, response.status_code, 'Normal users cant update company')

    def test_put_company(self):
        self._create_one_company('Demo Company Ltd.')
        company = Company.objects.filter(name='Demo Company Ltd.')
        company = company.get()
        path = '/api/v1/company/' + str(company.uuid) + '/'
        from_date = datetime.date.today().replace(year=datetime.datetime.today().year - 1)
        to_date = from_date.replace(year=from_date.year + 1)
        payload = {
            'name': 'IBD',
            'from_date': from_date,
            'to_date': to_date,
            'volume': 99,
        }
        response = self.client.put(path, payload)
        self.assertEqual(
            200,
            response.status_code,
            'Successful company put/overwrite should give 200 Http status.',
        )

        new_company = Company.objects.filter(name='IBD', enable_login_uuid=False)
        new_company = new_company.get()
        self.assertNotEqual(
            company.name,
            new_company.name,
            'Overwritten company data should differ than original data.',
        )
        self.assertNotEqual(
            company.volume,
            new_company.volume,
            'Overwritten company data should differ than original data.',
        )
        self.assertNotEqual(
            company.from_date,
            new_company.from_date,
            'Overwritten company data should differ than original data.',
        )
        self.assertNotEqual(
            company.to_date,
            new_company.to_date,
            'Overwritten company data should differ than original data.',
        )

    def test_delete_company_as_hr(self):
        company = self._create_one_company('Demo Company Ltd.')
        path = '/api/v1/company/' + str(company.uuid) + '/'
        self.login('hr@example.test', 'test1234')
        response = self.client.delete(path)
        self.assertEqual(403, response.status_code, 'Hr should not be able to delete company')

    def test_delete_company_as_admin(self):
        company = self._create_one_company('Demo Company Ltd.')
        path = '/api/v1/company/' + str(company.uuid) + '/'
        response = self.client.delete(path)
        self.assertEqual(
            204, response.status_code, 'Successful company delete should give 204 Http status.'
        )
        self.assertFalse(
            bool(company.refresh_from_db()), 'Deleted company should not exist anymore.'
        )

    def test_create_company_as_admin(self):
        path = '/api/v1/company/'
        from_date = datetime.date.today()
        to_date = from_date.replace(year=from_date.year + 1)
        payload = {
            'name': 'IBD',
            'from_date': from_date,
            'to_date': to_date,
            'volume': 99,
        }

        response = self.client.post(path, payload)
        self.assertEqual(201, response.status_code, 'Admin should not be able to create company.')

    def test_create_company_as_hr(self):
        path = '/api/v1/company/'
        from_date = datetime.date.today()
        to_date = from_date.replace(year=from_date.year + 1)
        payload = {
            'name': 'IBD',
            'from_date': from_date,
            'to_date': to_date,
            'volume': 99,
        }
        self.login('hr@example.test', 'test1234')
        response = self.client.post(path, payload)
        self.assertEqual(403, response.status_code, 'Hr should not be able to create company.')

    def test_user_crud_without_token(self):
        self._create_one_company('Demo Company Ltd.')
        client = APIClient()
        path = '/api/v1/company/'
        response = client.get(path)
        self.assertEqual(
            401, response.status_code, 'User list get without token should give 403 Http status.'
        )
        from_date = datetime.date.today()
        to_date = from_date.replace(year=from_date.year + 1)
        payload = {
            'name': 'IBD',
            'from_date': from_date,
            'to_date': to_date,
            'volume': 99,
        }
        response = client.post(path, payload)
        self.assertEqual(
            401, response.status_code, 'User create without token should give 401 Http status.'
        )

        company = Company.objects.filter(name='Demo Company Ltd.')
        company = company.get()
        path = '/api/v1/company/' + str(company.uuid) + '/'
        response = client.get(path)
        self.assertEqual(
            401, response.status_code, 'User get without token should give 403 Http status.'
        )

        response = client.delete(path)
        self.assertEqual(
            401, response.status_code, 'User delete without token should give 403 Http status.'
        )

        response = client.put(path)
        self.assertEqual(
            401,
            response.status_code,
            'User put/overwrite without token should give 403 Http status.',
        )

    def test_company_history(self):
        self.user.first_name = 'demo admin'
        self.user.last_name = 'test'
        self.user.save()
        self.login('test@example.test', 'test1234')
        user = AuthUser.objects.get(username='test@example.test')
        name_of_user = user.last_name + ' ' + user.first_name
        self._create_one_company('Demo Company Ltd.')
        company = Company.objects.get(name='Demo Company Ltd.')
        path = '/api/v1/company/' + str(company.uuid) + '/'
        payload = {'volume': 99}
        response = self.client.patch(path, payload)
        if response.status_code == 200:
            path = '/api/v1/company/' + str(company.uuid) + '/history/'
        response = self.client.get(path)
        self.assertEqual(200, response.status_code, 'Company License History')
        self.assertEqual(2, len(response.data), 'Number of history updation')
        self.assertEqual(
            datetime.date.today(),
            datetime.date.fromisoformat(response.data[0]['history_date'][:10]),
            'History date is same as the current date',
        )
        self.assertTrue(
            datetime.datetime.fromisoformat(response.data[0]['history_date'])
            > datetime.datetime.fromisoformat(response.data[1]['history_date'])
        )
        self.assertEqual(
            response.data[0]['updated_by'],
            name_of_user,
            'Name of the updated user is same as login one',
        )

    def test_company_history_user(self):
        self.login('test@example.test', 'test1234')
        from_date = datetime.date.today()
        to_date = from_date.replace(year=from_date.month + 1)
        payload = {
            'from_date': from_date,
            'name': 'Historical Company',
            'order_id': '1',
            'skip_update_mail': False,
            'to_date': to_date,
            'volume': 1,
        }
        create_response = self.client.post('/api/v1/company/', payload)
        if create_response.status_code == 201:
            user = AuthUser.objects.create_user(
                username='test_history@example.test',
                is_activated='active',
                email='test_history@example.test',
                password='test1234',
            )
            demo_admins = Group.objects.get(name='demo_admin')
            user.groups.add(demo_admins)
            self.login('test_history@example.test', 'test1234')
            company = Company.objects.get(name='Historical Company')
            path = '/api/v1/company/' + str(company.uuid) + '/'
            payload = {'volume': 99}
            response = self.client.patch(path, payload)
            if response.status_code == 200:
                path = '/api/v1/company/' + str(company.uuid) + '/history/'
                response = self.client.get(path)
        self.assertEqual(len(response.data), 2, ' Two history of company')
        self.assertEqual(
            response.data[0]['history_user_id'], user.id, 'Last update is done by logged in user'
        )
        self.assertNotEqual(
            response.data[0]['history_user_id'],
            response.data[1]['history_user_id'],
            'Creation and updation done by different users',
        )
