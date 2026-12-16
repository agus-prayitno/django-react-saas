from django.contrib.auth.models import Group

from api.models import Company, CompanyIpList
from o3 import settings
from users.models import AuthUser

from .base_test import BaseTestCase


class IpBaseTestCase(BaseTestCase):
    company = None
    users = {}

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        # given existing company and users
        payload = {'name': 'Demo Company Ltd', 'from_date': '2019-01-01', 'volume': 100}
        cls.company = Company.objects.create(**payload)
        sec_payload = {
            'name': 'Demo Company B',
            'from_date': '2019-01-01',
            'volume': 10,
        }
        cls.second_company = Company.objects.create(**sec_payload)

        payload = {'email': 'test1@example.test', 'password': 'test1234'}
        user = AuthUser.objects.create_user(
            username='test1@example.test', is_activated='active', **payload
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
        normal_user = AuthUser.objects.create_user(
            username='user@example.test', is_activated='active', **payload
        )
        normal_user.company = cls.company
        normal_user.uuid = 'eebafa6bc0c544d8afa436a8a2252f05'
        normal_user.save()
        cls.users['user'] = normal_user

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
        Company.objects.all().delete()
        super().tearDownClass()

    # this should be a test, for testing Ip creation
    def createIp(self, ip):
        return CompanyIpList.objects.create(company=self.__class__.company, ip_address=ip)

    def tearDown(self):
        CompanyIpList.objects.all().delete()


class CompanyIpListTestCase(IpBaseTestCase):
    path = '/api/v1/company/'

    @classmethod
    def setUpClass(cls):
        super().setUpClass()

    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()

    def setUp(self):
        super().createIp('172.168.1.1')
        super().createIp('127.0.0.1')
        super().createIp('172.168.1.3')
        super().createIp('172.168.1.4')

    def test_company_ip_list(self):
        # given login user
        super().login(self.__class__.users['admin'].email, 'test1234')
        # when
        response = self.client.get(self.path + str(self.__class__.company.uuid) + '/ip/')
        # then
        self.assertEqual(
            200, response.status_code, 'Successful ip list should give 200 Http status.'
        )


class IpListTestCase(IpBaseTestCase):
    path = '/api/v1/ip/'

    @classmethod
    def setUpClass(cls):
        super().setUpClass()

    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()

    def test_create_ip_address_admin_user(self):
        # given login user
        super().login(self.__class__.users['admin'].email, 'test1234')

        # when
        payload = {'company': self.__class__.company.uuid, 'ip_address': '192.168.2.14'}
        response = self.client.post(self.path, payload)
        # then
        self.assertEqual(
            201, response.status_code, 'Successful ip create should give 201 Http status.'
        )
        self.assertEqual(
            payload['ip_address'],
            response.data['ip_address'],
            'Successful ip create should give correct ip data.',
        )

    def test_create_ipv6_address_admin_user(self):
        super().login(self.__class__.users['admin'].email, 'test1234')

        payload = {'company': self.__class__.company.uuid, 'ip_address': '2001:db8::1'}
        response = self.client.post(self.path, payload)

        self.assertEqual(201, response.status_code, response.data)
        self.assertEqual(payload['ip_address'], response.data['ip_address'])

    def test_create_ip_address_hr_user(self):
        # given login user
        super().login(self.__class__.users['hr'].email, 'test1234')

        # when
        payload = {'company': self.__class__.company.uuid, 'ip_address': '192.168.2.14'}
        response = self.client.post(self.path, payload)
        # then
        self.assertEqual(
            201, response.status_code, 'Successful ip create should give 201 Http status.'
        )
        self.assertEqual(
            payload['ip_address'],
            response.data['ip_address'],
            'Successful ip create should give correct ip data.',
        )

    def test_create_ip_address_user(self):
        # given login user
        super().login(self.__class__.users['user'].email, 'test1234')

        # when
        payload = {'company': self.__class__.company.uuid, 'ip_address': '192.168.2.14'}
        response = self.client.post(self.path, payload)
        # then
        self.assertEqual(
            403, response.status_code, 'User cant create ip should give 403 Http status.'
        )

    def test_hr_user_cant_create_ip_if_you_are_different_comp(self):
        user = self.users['hr']
        super().login(user.email, 'test1234')
        payload = {'company': self.__class__.second_company.uuid, 'ip_address': '192.168.2.14'}
        response = self.client.post(self.path, payload)
        self.assertEqual(
            403, response.status_code, "Hr user can't create ip if you are in a different company"
        )

    def test_ip_count_exceed(self):
        # given login user
        super().login(self.__class__.users['admin'].email, 'test1234')
        company_id = self.__class__.company.uuid
        ip_count = settings.IP_WHITELIST_COUNT + 1

        # when
        for x in range(ip_count):
            ip = '192.168.2.' + str(x)
            payload = {'company': company_id, 'ip_address': ip}
            response = self.client.post(self.path, payload)
            # then
            if x != settings.IP_WHITELIST_COUNT:
                self.assertEqual(
                    201, response.status_code, 'Successful ip create should give 201 Http status.'
                )
                self.assertEqual(
                    payload['ip_address'],
                    response.data['ip_address'],
                    'Successful ip create should give correct ip data.',
                )
            else:
                self.assertEqual(
                    400,
                    response.status_code,
                    'Count exceeded ip create should give 400 Http status.',
                )

    def test_create_invalid_ip_address(self):
        # given login user
        super().login(self.__class__.users['admin'].email, 'test1234')

        # when
        payload = {'company': self.__class__.company.uuid, 'ip_address': '192.168.2.14555'}
        response = self.client.post(self.path, payload)
        # then
        self.assertEqual(
            400, response.status_code, 'Invalid ip create should give 400 Http status.'
        )

    def test_update_existing_ip(self):
        # given existing ip
        super().createIp('127.0.0.1')
        ip = super().createIp('123.125.124.11')
        # and login user
        super().login(self.__class__.users['admin'].email, 'test1234')
        # when
        payload = {'company': self.__class__.company.uuid, 'ip_address': '111.124.22.223'}
        response = self.client.patch(self.path + str(ip.id) + '/', payload)
        # then
        self.assertEqual(
            200, response.status_code, 'Successful ip update should give 200 Http status.'
        )
        self.assertEqual(
            payload['ip_address'],
            response.data['ip_address'],
            'Successful Ip update should give correct Ip data.',
        )

    def test_delete_existing_ip_admin_user(self):
        # given existing ip
        super().createIp('127.0.0.1')
        ip = super().createIp('192.168.1.1')
        # and login user
        super().login(self.__class__.users['admin'].email, 'test1234')
        # when
        response = self.client.delete(self.path + str(ip.id) + '/')
        # then
        self.assertEqual(
            204, response.status_code, 'Successful Ip delete should give 204 Http status.'
        )
        qs = CompanyIpList.objects.filter(id=ip.id)
        self.assertFalse(
            qs.exists(), 'After successful Ip delete the corresponding data should no longer exist.'
        )

        # when trying to re-delete
        response = self.client.delete(self.path + str(ip.id) + '/')
        # then
        self.assertEqual(
            404,
            response.status_code,
            'Failed Ip delete (due to non existence) should give 404 Http status.',
        )

    def test_delete_ip_address_hr_user(self):
        # given login user
        super().createIp('127.0.0.1')
        ip = super().createIp('192.168.1.1')
        super().login(self.__class__.users['hr'].email, 'test1234')
        # when
        response = self.client.delete(self.path + str(ip.id) + '/')
        # then
        self.assertEqual(
            204, response.status_code, 'Successful Ip delete should give 204 Http status.'
        )
        qs = CompanyIpList.objects.filter(id=ip.id)
        self.assertFalse(
            qs.exists(), 'After successful Ip delete the corresponding data should no longer exist.'
        )

        # when trying to re-delete
        response = self.client.delete(self.path + str(ip.id) + '/')
        # then
        self.assertEqual(
            404,
            response.status_code,
            'Failed Ip delete (due to non existence) should give 404 Http status.',
        )

    def test_delete_ip_address_user(self):
        # given login user
        super().createIp('127.0.0.1')
        ip = super().createIp('192.168.1.1')
        super().login(self.__class__.users['user'].email, 'test1234')

        # when
        response = self.client.delete(self.path + str(ip.id) + '/')
        # then
        self.assertEqual(
            403, response.status_code, 'User cant delete ip should give 403 Http status.'
        )

    def test_hr_user_cant_delete_ip_if_you_are_different_comp(self):
        super().createIp('127.0.0.1')
        ip = super().createIp('192.168.1.1')
        # user = self.users["hr"]
        second_user = self.__class__.users['second_user']
        super().login(second_user.email, 'test1234')
        response = self.client.delete(self.path + str(ip.id) + '/')
        self.assertEqual(
            403, response.status_code, "Hr user can't delete ip if you are in a different company"
        )


class IpCheckTestCase(IpBaseTestCase):
    path = '/api/v1/ip_check/'

    def test_ip_check_api_empty_list(self):
        payload = {}
        super().login(self.__class__.users['admin'].email, 'test1234')
        # when
        response = self.client.post(self.path, payload)
        # then
        self.assertEqual(
            200, response.status_code, 'Successful Ip check should give 200 Http status.'
        )

    def test_invalid_ip_check(self):
        update_path = '/api/v1/ip/'
        # given existing ip
        ip = super().createIp('127.0.0.1')
        # and login user
        super().login(self.__class__.users['admin'].email, 'test1234')

        payload = {'company': self.__class__.company.uuid, 'ip_address': '111.124.22.223'}
        response = self.client.patch(update_path + str(ip.id) + '/', payload)
        # when
        payload = {}
        response = self.client.post(self.path, payload)
        # then
        self.assertEqual(403, response.status_code, 'Failed ip check should give 403 Http status.')

    def test_valid_ip_check_admin(self):
        payload = {}
        super().createIp('127.0.0.1')
        super().login(self.__class__.users['admin'].email, 'test1234')
        # when
        response = self.client.post(self.path, payload)
        # then
        self.assertEqual(
            200, response.status_code, 'Successful Ip check should give 200 Http status.'
        )

    def test_valid_ip_check_user(self):
        payload = {}
        super().createIp('127.0.0.1')
        super().login(self.__class__.users['user'].email, 'test1234')
        # when
        response = self.client.post(self.path, payload)
        # then
        self.assertEqual(
            200, response.status_code, 'Successful Ip check should give 200 Http status.'
        )
