import datetime

from django.contrib.auth.models import Group

from api.models import Company
from api.tests.base_test import BaseTestCase
from users import tasks
from users.models import AuthUser


class CeleryAsyncTestCase(BaseTestCase):
    def setUp(self):
        self.task = None
        self.today = datetime.date.today()
        self.today_time = datetime.datetime.today()
        payload = {'email': 'test@example.test', 'password': 'test1234'}
        self.user = AuthUser.objects.create_user(
            username='test@example.test', is_activated='active', **payload
        )
        demo_admins = Group.objects.get(name='demo_admin')
        self.user.groups.add(demo_admins)

    def tearDown(self):
        Company.objects.all().hard_delete()

    def check_month_value(self, month_value):
        if month_value != 12:
            month_value = month_value % 12
        if month_value == 0:
            month_value = 12
        return month_value

    def check_day_value(self, day_value):
        if day_value > 28 and day_value == 0:
            return 28
        else:
            return day_value

    def test_licence_stop_mail(self):
        last_2month = self.today - datetime.timedelta(days=60)
        last_month = self.today - datetime.timedelta(days=30)
        payload = {
            'name': 'Dummy Company',
            'from_date': last_2month,
            'to_date': last_month,
            'volume': 100,
        }
        self.login(self.user.email, 'test1234')
        path = '/api/v1/company/'
        response = self.client.post(path, payload)
        company = Company.objects.get(id=response.data['id'])
        payload = {
            'email': 'hr@example.test',
            'password': 'test1234',
            'username': 'hr@example.test',
        }
        normal_user = AuthUser.objects.create_user(
            company=company, is_activated='active', **payload
        )
        hr_user = Group.objects.get(name='hr_user')
        normal_user.groups.add(hr_user)
        self.task = tasks.execute_licence_notification_mail.apply_async([company.id])
        self.task.wait(timeout=1)
        self.assertEqual(self.task.result, 0, 'Licence stop email is sent')
        self.assertEqual(self.task.status, 'SUCCESS', 'Email sending task is success')

    def test_licence_change_mail_increase_volume(self):
        last_2month = self.today - datetime.timedelta(days=60)
        last_month = self.today - datetime.timedelta(days=30)
        next_month = self.today + datetime.timedelta(days=30)
        self.login(self.user.email, 'test1234')
        payload = {
            'name': 'Dummy Company',
            'from_date': last_2month,
            'to_date': self.today,
            'volume': 10,
        }
        path = '/api/v1/company/'
        response = self.client.post(path, payload)
        company = Company.objects.get(id=response.data['id'])
        payload = {
            'email': 'hr@example.test',
            'password': 'test1234',
            'username': 'hr@example.test',
        }
        normal_user = AuthUser.objects.create_user(
            company=company, is_activated='active', **payload
        )
        hr_user = Group.objects.get(name='hr_user')
        normal_user.groups.add(hr_user)

        company.from_date = last_month
        company.volume = 100
        company.save()

        company.from_date = self.today
        company.to_date = next_month
        company.volume = 500
        company.save()

        month = 90
        for history in company.history.order_by('history_date'):
            history.history_date = self.today - datetime.timedelta(days=month)
            month -= 30
            history.save()

        self.task = tasks.execute_licence_notification_mail.apply_async([company.id])
        self.task.wait(timeout=1)
        self.assertEqual(self.task.result, 2, 'Licence change email is sent')
        self.assertEqual(self.task.status, 'SUCCESS', 'Email sending task is success')

    def test_licence_change_mail_decrease_volume(self):
        last_2month = self.today - datetime.timedelta(days=60)
        last_month = self.today - datetime.timedelta(days=30)
        next_month = self.today + datetime.timedelta(days=30)
        self.login(self.user.email, 'test1234')
        payload = {
            'name': 'Dummy Company',
            'from_date': last_2month,
            'to_date': self.today,
            'volume': 500,
        }
        path = '/api/v1/company/'
        response = self.client.post(path, payload)
        company = Company.objects.get(id=response.data['id'])
        payload = {
            'email': 'hr@example.test',
            'password': 'test1234',
            'username': 'hr@example.test',
        }
        normal_user = AuthUser.objects.create_user(
            company=company, is_activated='active', **payload
        )
        hr_user = Group.objects.get(name='hr_user')
        normal_user.groups.add(hr_user)

        company.from_date = last_month
        company.volume = 100
        company.save()

        company.from_date = self.today
        company.to_date = next_month
        company.volume = 10
        company.save()

        month = 90
        for history in company.history.order_by('history_date'):
            history.history_date = self.today - datetime.timedelta(days=month)
            month -= 30
            history.save()

        self.task = tasks.execute_licence_notification_mail.apply_async([company.id])
        self.task.wait(timeout=1)
        self.assertEqual(self.task.result, 2, 'Licence change email is sent')
        self.assertEqual(self.task.status, 'SUCCESS', 'Email sending task is success')

    def test_licence_update_last_month_created(self):
        last_month = self.today - datetime.timedelta(days=30)
        self.login(self.user.email, 'test1234')
        payload = {
            'name': 'Dummy Company',
            'from_date': last_month,
            'to_date': self.today,
            'volume': 100,
        }
        path = '/api/v1/company/'
        response = self.client.post(path, payload)
        company = Company.objects.get(id=response.data['id'])
        payload = {
            'email': 'hr@example.test',
            'password': 'test1234',
            'username': 'hr@example.test',
        }
        normal_user = AuthUser.objects.create_user(
            company=company, is_activated='active', **payload
        )
        hr_user = Group.objects.get(name='hr_user')
        normal_user.groups.add(hr_user)
        company_history = company.history.order_by('history_date').last()
        company_history.history_date = company_history.history_date - datetime.timedelta(days=30)
        company_history.save()
        self.task = tasks.execute_licence_notification_mail.apply_async([company.id])
        self.task.wait(timeout=1)
        self.assertEqual(
            self.task.result, 1, 'Licence update email is sent for new registered company'
        )
        self.assertEqual(self.task.status, 'SUCCESS', 'Email sending task is success')

    def test_licence_update_no_end_date(self):
        sec_last_month = self.today - datetime.timedelta(days=60)
        self.login(self.user.email, 'test1234')
        payload = {
            'name': 'Dummy Company',
            'from_date': sec_last_month,
            'to_date': '',
            'volume': 100,
        }
        path = '/api/v1/company/'
        response = self.client.post(path, payload)
        company = Company.objects.get(id=response.data['id'])
        payload = {
            'email': 'hr@example.test',
            'password': 'test1234',
            'username': 'hr@example.test',
        }
        normal_user = AuthUser.objects.create_user(
            company=company, is_activated='active', **payload
        )
        hr_user = Group.objects.get(name='hr_user')
        normal_user.groups.add(hr_user)
        company_history = company.history.order_by('history_date').last()
        company_history.history_date = company_history.history_date.replace(
            month=sec_last_month.month
        )
        self.task = tasks.execute_licence_notification_mail.apply_async([company.id])
        self.task.wait(timeout=1)
        self.assertEqual(
            self.task.result,
            1,
            'Licence update email is sent for no licence change so far and licence expiration is not set',
        )
        self.assertEqual(self.task.status, 'SUCCESS', 'Email sending task is success')

    def test_licence_update_coming_end_date(self):
        sec_last_month = self.today - datetime.timedelta(days=60)
        coming_date = self.today + datetime.timedelta(days=30)
        if self.today.month == 12:
            coming_date = coming_date.replace(year=self.today.year + 1)
        self.login(self.user.email, 'test1234')
        payload = {
            'name': 'Dummy Company',
            'from_date': sec_last_month,
            'to_date': coming_date,
            'volume': 100,
        }
        path = '/api/v1/company/'
        response = self.client.post(path, payload)
        company = Company.objects.get(id=response.data['id'])
        payload = {
            'email': 'hr@example.test',
            'password': 'test1234',
            'username': 'hr@example.test',
        }
        normal_user = AuthUser.objects.create_user(
            company=company, is_activated='active', **payload
        )
        hr_user = Group.objects.get(name='hr_user')
        normal_user.groups.add(hr_user)
        self.task = tasks.execute_licence_notification_mail.apply_async([company.id])
        self.task.wait(timeout=1)
        self.assertEqual(
            self.task.result,
            1,
            'Licence update email is sent no licence change so far and licence is not expired yet',
        )
        self.assertEqual(self.task.status, 'SUCCESS', 'Email sending task is success')

    def test_licence_update_name_change(self):
        sec_last_month = self.today - datetime.timedelta(days=60)
        self.login(self.user.email, 'test1234')
        payload = {
            'name': 'Dummy Company',
            'from_date': sec_last_month,
            'to_date': '',
            'volume': 100,
        }
        path = '/api/v1/company/'
        response = self.client.post(path, payload)
        company = Company.objects.get(id=response.data['id'])
        payload = {
            'email': 'hr@example.test',
            'password': 'test1234',
            'username': 'hr@example.test',
        }
        normal_user = AuthUser.objects.create_user(
            company=company, is_activated='active', **payload
        )
        hr_user = Group.objects.get(name='hr_user')
        normal_user.groups.add(hr_user)

        last_month = sec_last_month - datetime.timedelta(days=30)
        company.name = 'Changed Name'
        company.from_date = last_month
        company.save()
        self.task = tasks.execute_licence_notification_mail.apply_async([company.id])
        self.task.wait(timeout=1)
        self.assertEqual(self.task.result, 1, 'Licence update email is sent for name change')
        self.assertEqual(self.task.status, 'SUCCESS', 'Email sending task is success')

    def test_changed_enddate_later_than_today(self):
        last_month = self.today - datetime.timedelta(days=30)
        coming_date = self.today + datetime.timedelta(days=30)
        if self.today.month == 12:
            coming_date = coming_date.replace(year=self.today.year + 1)
        self.login(self.user.email, 'test1234')
        payload = {
            'name': 'Dummy Company',
            'from_date': last_month,
            'to_date': self.today,
            'volume': 100,
        }
        path = '/api/v1/company/'
        response = self.client.post(path, payload)
        company = Company.objects.get(id=response.data['id'])
        payload = {
            'email': 'hr@example.test',
            'password': 'test1234',
            'username': 'hr@example.test',
        }
        normal_user = AuthUser.objects.create_user(
            company=company, is_activated='active', **payload
        )
        hr_user = Group.objects.get(name='hr_user')
        normal_user.groups.add(hr_user)

        company.to_date = coming_date
        company.save()
        self.task = tasks.execute_licence_notification_mail.apply_async([company.id])
        self.task.wait(timeout=1)
        self.assertEqual(
            self.task.result,
            1,
            'Licence update email is sent no licence change so far and licence is not expired yet',
        )
        self.assertEqual(self.task.status, 'SUCCESS', 'Email sending task is success')
