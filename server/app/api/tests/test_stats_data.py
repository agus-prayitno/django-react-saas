import datetime
import datetime as dt
import uuid

import pytz
from dateutil.relativedelta import relativedelta
from django.contrib.auth.models import Group

from api.models import Company
from users.models import AuthUser, Hierarchy, Session

from .base_test import BaseTestCase


class DashboardTestCase(BaseTestCase):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        # given existing company and users
        from_date = datetime.date.today()
        to_date = from_date.replace(year=from_date.year + 1)
        payload = {
            'name': 'Demo Company Ltd',
            'from_date': from_date,
            'to_date': to_date,
            'volume': 100,
        }
        company = Company.objects.create(enable_login_uuid=False, **payload)
        cls.users.append(super().create_user('A', 'Test', company))
        cls.users.append(super().create_user('B', 'Test', company))
        cls.users.append(super().create_user('C', 'Test', company))
        cls.users.append(super().create_user('D', 'Test', company))
        cls.users.append(super().create_user('E', 'Test', company))
        cls.users.append(super().create_user('F', 'Test', company))
        cls.users.append(super().create_user('G', 'Test', company))
        cls.users.append(super().create_user('H', 'Test', company))

        dashboard_grp = Group.objects.get(name='dashboard_user')
        cls.users[0].groups.add(dashboard_grp)
        cls.users[0].save()

        cls.create_hieararchy(cls.users[0], cls.users[1])
        cls.create_hieararchy(cls.users[0], cls.users[2])
        cls.create_hieararchy(cls.users[1], cls.users[3])

    @classmethod
    def tearDownClass(cls):
        Hierarchy.objects.all().delete()
        AuthUser.objects.all().hard_delete()
        Company.objects.all().delete()
        super().tearDownClass()

    @classmethod
    def create_hieararchy(cls, manager, subordinate):
        Hierarchy.objects.create(manager=manager, subordinate=subordinate, status='approved')

    def createSession(self, manager, subordinate, date=None, rating=1):
        payload = {
            'subordinate_id': subordinate,
            'manager_id': manager,
            'length': 30,
            'date': date,
            'subordinate_rating': rating,
        }
        return Session.objects.create(**payload)

    def tearDown(self):
        Session.objects.all().delete()

    def _last_monthday(self, date):
        month = date.month + 1
        if month > 12:
            next_month_first_day = dt.date(date.year + 1, month - 12, 1)
        else:
            next_month_first_day = dt.date(date.year, month, 1)
        return next_month_first_day.fromordinal(next_month_first_day.toordinal() - 1)

    def _next_month_first_day(self, date):
        last_day = self._last_monthday(date)
        return dt.date.fromordinal(last_day.toordinal() + 1)

    def _first_weekday(self, date):
        delta = date.isoweekday() - 1
        if delta == 0:
            return date
        else:
            return date.fromordinal(date.toordinal() - delta)

    def _last_weekday(self, date):
        delta = 7 - date.isoweekday()
        if delta == 0:
            return date
        else:
            return date.fromordinal(date.toordinal() + delta)

    def _create_session_data_in_week(
        self, manager, subordinate, date, rating, increment_rating=False
    ):
        data = {}
        data['rating'] = rating if rating < 6 else 5
        data['date'] = self._first_weekday(date)
        self.createSession(manager, subordinate, **data)

        if increment_rating:
            data['rating'] = rating + 1 if rating + 1 < 6 else 5
        data['date'] = self._last_weekday(date)
        self.createSession(manager, subordinate, **data)

    def _create_session_data_in_month(
        self, manager, subordinate, date, rating, increment_rating=False
    ):
        data = {}
        data['rating'] = rating if rating < 6 else 5
        data['date'] = date.replace(day=1)
        self.createSession(manager, subordinate, **data)

        if increment_rating:
            data['rating'] = rating + 1 if rating + 1 < 6 else 5
        data['date'] = date.replace(day=15)
        self.createSession(manager, subordinate, **data)

        if increment_rating:
            data['rating'] = rating + 1 if rating + 1 < 6 else 5
        month = date.month + 1
        if month > 12:
            month = 1
            month_last_day = date.replace(day=1, month=month, year=date.year + 1)
        else:
            month_last_day = date.replace(day=1, month=month)
        month_last_day = dt.date.fromordinal(month_last_day.toordinal() - 1)
        data['date'] = month_last_day
        self.createSession(manager, subordinate, **data)


class StatsDataTestCase(DashboardTestCase):
    users = []
    path = '/api/v1/graph/stats/'

    @classmethod
    def setUpClass(cls):
        super().setUpClass()

    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()

    def tearDown(self):
        Session.objects.all().delete()

    def _create_session_data_since_6_month_ago(self):
        today = dt.datetime.fromordinal(dt.date.today().toordinal())
        date = pytz.utc.localize(today).replace(tzinfo=None)
        manager = self.users[0]
        subordinates = [self.users[1], self.users[2]]
        for i in range(0, 6):
            if i == 0:
                self._create_session_data_in_month(
                    manager, subordinates[i % 2], date, i + 1, increment_rating=True
                )
            else:
                self._create_session_data_in_month(manager, subordinates[i % 2], date, i + 1)
            month = date.month - 1
            month_dif = date.month - month
            date = date - relativedelta(months=month_dif)

    def _create_session_data_since_6_month_ago_exclude_current_month(self):
        today = dt.datetime.fromordinal(dt.date.today().toordinal())
        date = pytz.utc.localize(today).replace(tzinfo=None)
        manager = self.users[0]
        subordinates = [self.users[1], self.users[2]]
        month = date.month - 1
        month_dif = date.month - month
        date = date - relativedelta(months=month_dif)
        for i in range(0, 6):
            if i == 0:
                self._create_session_data_in_month(
                    manager, subordinates[i % 2], date, i + 1, increment_rating=True
                )
            else:
                self._create_session_data_in_month(manager, subordinates[i % 2], date, i + 1)
            month = date.month - 1
            month_dif = date.month - month
            date = date - relativedelta(months=month_dif)

    def _create_session_data_since_6_week_ago(self):
        today = dt.datetime.fromordinal(dt.date.today().toordinal())
        date = pytz.utc.localize(today).replace(tzinfo=None)
        manager = self.users[0]
        subordinates = [self.users[1], self.users[2]]
        for i in range(0, 6):
            if i == 0:
                self._create_session_data_in_week(manager, subordinates[0], date, 1)
                self._create_session_data_in_week(manager, subordinates[1], date, 2)
                self._create_session_data_in_week(
                    manager, subordinates[0], date, 2, increment_rating=True
                )
            else:
                self._create_session_data_in_week(manager, subordinates[i % 2], date, i + 1)
            date = dt.date.fromordinal(date.toordinal() - 7)

    def _create_session_data_since_6_week_ago_except_current_month(self):
        today = dt.datetime.fromordinal(dt.date.today().toordinal())
        date = pytz.utc.localize(today).replace(tzinfo=None)
        manager = self.users[0]
        subordinates = [self.users[1], self.users[2]]
        month = date.month - 1
        month_dif = date.month - month
        date = date - relativedelta(months=month_dif)
        for i in range(0, 6):
            if i == 0:
                self._create_session_data_in_week(manager, subordinates[0], date, 1)
                self._create_session_data_in_week(manager, subordinates[1], date, 2)
                self._create_session_data_in_week(
                    manager, subordinates[0], date, 2, increment_rating=True
                )
            else:
                self._create_session_data_in_week(manager, subordinates[i % 2], date, i + 1)
            date = dt.date.fromordinal(date.toordinal() - 7)

    def test_monthly_stats_data_in_company(self):
        # given login user who has default timezone (JST)
        super().login(self.users[0].email, 'test1234')
        # and test data
        self._create_session_data_since_6_month_ago()
        # when
        response = self.client.get(self.path + '?scale=monthly', None)
        # then
        self.assertEqual(
            200, response.status_code, 'Successful monthly stats data should give 200 Http status.'
        )
        self.assertEqual(
            6,
            len(response.data['data']),
            'Successful monthly stats data should give 6 months session data.',
        )
        self.assertEqual(
            2, response.data['data'][0]['count'], 'Stats data should give correct session count.'
        )
        self.assertEqual(
            5.0,
            response.data['data'][0]['rating'],
            'Stats data should give correct session rating average.',
        )
        self.assertEqual(
            2, response.data['data'][1]['count'], 'Stats data should give correct session count.'
        )
        self.assertEqual(
            5.0,
            response.data['data'][1]['rating'],
            'Stats data should give correct session rating average.',
        )
        self.assertEqual(
            2, response.data['data'][2]['count'], 'Stats data should give correct session count.'
        )
        self.assertEqual(
            4.0,
            response.data['data'][2]['rating'],
            'Stats data should give correct session rating average.',
        )
        self.assertEqual(
            2, response.data['data'][3]['count'], 'Stats data should give correct session count.'
        )
        self.assertEqual(
            3.0,
            response.data['data'][3]['rating'],
            'Stats data should give correct session rating average.',
        )
        self.assertEqual(
            2, response.data['data'][4]['count'], 'Stats data should give correct session count.'
        )
        self.assertEqual(
            2.0,
            response.data['data'][4]['rating'],
            'Stats data should give correct session rating average.',
        )
        self.assertEqual(
            3, response.data['data'][5]['count'], 'Stats data should give correct session count.'
        )
        # self.assertEqual(1.6666666667, response.data['data'][5]['rating'], 'Stats data should give correct session rating average.')
        self.assertEqual(
            1.7,
            response.data['data'][5]['rating'],
            'Stats data should give correct session rating average.',
        )
        self.assertEqual(
            None,
            response.data['source_name'],
            'Successful monthly whole company stats data should NOT give user name.',
        )
        self.assertEqual(
            None,
            response.data['next'],
            'Successful monthly stats data should NOT give next data for the latest session data query.',
        )
        self.assertEqual(
            None,
            response.data['prev'],
            'Successful monthly stats data should NOT give prev data when session data older than 6 months does not exist.',
        )

        offset = response.data['offset']
        self.assertTrue(
            int(dt.datetime.now().timestamp()) - offset < 5,
            'Successful monthly stats data should give correct offset data.',
        )

        ranges = []
        for range in response.data['range_name'].split('~'):
            ranges.append(range.split('/'))
        today = dt.date.today()
        self.assertEqual(
            today.month,
            int(ranges[1][0].strip()),
            'Successful monthly stats data should give correct end interval month.',
        )
        self.assertEqual(
            self._last_monthday(today).day,
            int(ranges[1][1].strip()),
            'Successful monthly stats data should give correct end interval day.',
        )
        self.assertEqual(
            today.year,
            int(ranges[1][2].strip()),
            'Successful monthly stats data should give correct end interval year.',
        )

        interval_start_day = self._next_month_first_day(today - relativedelta(months=6))
        self.assertEqual(
            interval_start_day.month,
            int(ranges[0][0].strip()),
            'Successful monthly stats data should give correct start interval month.',
        )
        self.assertEqual(
            interval_start_day.day,
            int(ranges[0][1].strip()),
            'Successful monthly stats data should give correct start interval day.',
        )
        self.assertEqual(
            interval_start_day.year,
            int(ranges[0][2].strip()),
            'Successful monthly stats data should give correct start interval year.',
        )

    def test_monthly_stats_data_in_company_by_non_dashboard_user(self):
        # given login user who has default timezone (JST)
        super().login(self.users[3].email, 'test1234')
        # and test data
        self._create_session_data_since_6_month_ago()
        # when
        response = self.client.get(self.path + '?scale=monthly', None)
        # then
        self.assertEqual(
            403,
            response.status_code,
            'Invalid monthly stats data request due to incorrect/insufficient group of requesting user should give 403 Http status.',
        )

    def test_monthly_stats_data_with_incorrect_manager(self):
        # given login user who has default timezone (JST)
        super().login(self.users[1].email, 'test1234')
        # and test data
        self._create_session_data_since_6_month_ago()
        # when subordinate tries to get his manager's data
        response = self.client.get(self.path + str(self.users[0].uuid) + '/?scale=monthly', None)
        # then
        self.assertEqual(
            403,
            response.status_code,
            'Invalid monthly stats data request due to incorrect relationship hierarchy should give 403 Http status.',
        )

    def test_monthly_stats_data_with_correct_manager(self):
        # given login user who has default timezone (JST)
        super().login(self.users[1].email, 'test1234')
        # and test data
        self._create_session_data_since_6_month_ago()
        # when manager tries to get his subordinate's data
        response = self.client.get(self.path + str(self.users[3].uuid) + '/?scale=monthly', None)
        # then
        self.assertEqual(
            200, response.status_code, 'Successful monthly stats data should give 200 Http status.'
        )
        self.assertEqual(
            6,
            len(response.data['data']),
            'Successful monthly stats data should give 6 months session data.',
        )
        self.assertEqual(
            0, response.data['data'][0]['count'], 'Stats data should give correct session count.'
        )
        self.assertEqual(
            0,
            response.data['data'][0]['rating'],
            'Stats data should give correct session rating average.',
        )
        self.assertEqual(
            0, response.data['data'][5]['count'], 'Stats data should give correct session count.'
        )
        self.assertEqual(
            0,
            response.data['data'][5]['rating'],
            'Stats data should give correct session rating average.',
        )
        self.assertEqual(
            self.users[3].last_name,
            response.data['source_name']['lastName'],
            'Successful monthly stats data should give subordinate name when specified.',
        )
        self.assertEqual(
            self.users[3].first_name,
            response.data['source_name']['firstName'],
            'Successful monthly stats data should give subordinate name when specified.',
        )

    def test_monthly_stats_data_by_dashboard_user(self):
        # given login user who has default timezone (JST)
        super().login(self.users[0].email, 'test1234')
        # and test data
        self._create_session_data_since_6_month_ago()
        # when dashboard user tries to get non subordinate's data
        response = self.client.get(self.path + str(self.users[3].uuid) + '/?scale=monthly', None)
        # then
        self.assertEqual(
            200, response.status_code, 'Successful monthly stats data should give 200 Http status.'
        )
        self.assertEqual(
            6,
            len(response.data['data']),
            'Successful monthly stats data should give 6 months session data.',
        )
        self.assertEqual(
            0, response.data['data'][0]['count'], 'Stats data should give correct session count.'
        )
        self.assertEqual(
            0,
            response.data['data'][0]['rating'],
            'Stats data should give correct session rating average.',
        )
        self.assertEqual(
            0, response.data['data'][5]['count'], 'Stats data should give correct session count.'
        )
        self.assertEqual(
            0,
            response.data['data'][5]['rating'],
            'Stats data should give correct session rating average.',
        )
        self.assertEqual(
            self.users[3].last_name,
            response.data['source_name']['lastName'],
            'Successful monthly stats data should give target user name when specified.',
        )
        self.assertEqual(
            self.users[3].first_name,
            response.data['source_name']['firstName'],
            'Successful monthly stats data should give target user name when specified.',
        )

    def test_monthly_stats_data_when_manager_get_his_own_data(self):
        # given login user who has default timezone (JST)
        super().login(self.users[0].email, 'test1234')
        # and test data
        self._create_session_data_since_6_month_ago()
        # when
        response = self.client.get(self.path + str(self.users[0].uuid) + '/?scale=monthly', None)
        # then
        self.assertEqual(
            200, response.status_code, 'Successful monthly stats data should give 200 Http status.'
        )
        self.assertEqual(
            6,
            len(response.data['data']),
            'Successful monthly stats data should give 6 months session data.',
        )
        self.assertEqual(
            2, response.data['data'][0]['count'], 'Stats data should give correct session count.'
        )
        self.assertEqual(
            5.0,
            response.data['data'][0]['rating'],
            'Stats data should give correct session rating average.',
        )
        self.assertEqual(
            3, response.data['data'][5]['count'], 'Stats data should give correct session count.'
        )
        # self.assertEqual(1.6666666667, response.data['data'][5]['rating'], 'Stats data should give correct session rating average.')
        self.assertEqual(
            1.7,
            response.data['data'][5]['rating'],
            'Stats data should give correct session rating average.',
        )
        self.assertEqual(
            self.users[0].last_name,
            response.data['source_name']['lastName'],
            'Successful monthly stats data should give manager name when specified.',
        )
        self.assertEqual(
            self.users[0].first_name,
            response.data['source_name']['firstName'],
            'Successful monthly stats data should give manager name when specified.',
        )

    def test_monthly_stats_data_with_specific_timestamp(self):
        # given login user who has default timezone (JST)
        super().login(self.users[0].email, 'test1234')
        # and test data
        self._create_session_data_since_6_month_ago()
        date = dt.date.today().replace(day=1)
        one_month_ago = dt.datetime.fromordinal(date.toordinal() - 1)
        one_month_ago = one_month_ago.replace(day=1)
        timestamp = int(one_month_ago.timestamp())
        # when
        response = self.client.get(self.path + '?scale=monthly&offset=' + str(timestamp), None)
        # then
        self.assertEqual(
            200, response.status_code, 'Successful monthly stats data should give 200 Http status.'
        )
        self.assertEqual(
            6,
            len(response.data['data']),
            'Successful monthly stats data should give 6 months session data.',
        )
        self.assertEqual(
            0, response.data['data'][0]['count'], 'Stats data should give correct session count.'
        )
        self.assertEqual(
            0,
            response.data['data'][0]['rating'],
            'Stats data should give correct session rating average.',
        )
        self.assertEqual(
            None,
            response.data['source_name'],
            'Successful monthly whole company stats data should NOT give user name.',
        )
        self.assertNotEqual(
            None,
            response.data['next'],
            'Successful monthly stats data should give next data when there is session data in the following month.',
        )
        self.assertEqual(
            None,
            response.data['prev'],
            'Successful monthly stats data should NOT give prev data when there is not session data before 6 months ago.',
        )

        offset = response.data['offset']
        self.assertTrue(
            int(dt.datetime.now().timestamp()) - offset > 2419200,
            'Successful monthly stats data should give correct offset data.',
        )

        ranges = []
        for range in response.data['range_name'].split('~'):
            ranges.append(range.split('/'))
        date = one_month_ago.date()
        self.assertEqual(
            date.month,
            int(ranges[1][0].strip()),
            'Successful monthly stats data should give correct end interval month.',
        )
        self.assertEqual(
            self._last_monthday(date).day,
            int(ranges[1][1].strip()),
            'Successful monthly stats data should give correct end interval day.',
        )
        self.assertEqual(
            date.year,
            int(ranges[1][2].strip()),
            'Successful monthly stats data should give correct end interval year.',
        )

        interval_start_day = self._next_month_first_day(date - relativedelta(months=6))
        self.assertEqual(
            interval_start_day.month,
            int(ranges[0][0].strip()),
            'Successful monthly stats data should give correct start interval month.',
        )
        self.assertEqual(
            interval_start_day.day,
            int(ranges[0][1].strip()),
            'Successful monthly stats data should give correct start interval day.',
        )
        self.assertEqual(
            interval_start_day.year,
            int(ranges[0][2].strip()),
            'Successful monthly stats data should give correct start interval year.',
        )

    def test_weekly_stats_data_in_company(self):
        # given login user who has default timezone (JST)
        super().login(self.users[0].email, 'test1234')
        # and test data
        self._create_session_data_since_6_week_ago()
        # when
        response = self.client.get(self.path + '?scale=weekly', None)
        # then
        self.assertEqual(
            200, response.status_code, 'Successful weekly stats data should give 200 Http status.'
        )
        self.assertEqual(
            6,
            len(response.data['data']),
            'Successful weekly stats data should give 6 weeks session data.',
        )
        self.assertEqual(
            1, response.data['data'][0]['count'], 'Stats data should give correct session count.'
        )
        self.assertEqual(
            5.0,
            response.data['data'][0]['rating'],
            'Stats data should give correct session rating average.',
        )
        self.assertEqual(
            1, response.data['data'][1]['count'], 'Stats data should give correct session count.'
        )
        self.assertEqual(
            5.0,
            response.data['data'][1]['rating'],
            'Stats data should give correct session rating average.',
        )
        self.assertEqual(
            1, response.data['data'][2]['count'], 'Stats data should give correct session count.'
        )
        self.assertEqual(
            4.0,
            response.data['data'][2]['rating'],
            'Stats data should give correct session rating average.',
        )
        self.assertEqual(
            1, response.data['data'][3]['count'], 'Stats data should give correct session count.'
        )
        self.assertEqual(
            3.0,
            response.data['data'][3]['rating'],
            'Stats data should give correct session rating average.',
        )
        self.assertEqual(
            1, response.data['data'][4]['count'], 'Stats data should give correct session count.'
        )
        self.assertEqual(
            2.0,
            response.data['data'][4]['rating'],
            'Stats data should give correct session rating average.',
        )
        self.assertEqual(
            6, response.data['data'][5]['count'], 'Stats data should give correct session count.'
        )
        # self.assertEqual(1.8333333333, response.data['data'][5]['rating'], 'Stats data should give correct session rating average.')
        self.assertEqual(
            1.8,
            response.data['data'][5]['rating'],
            'Stats data should give correct session rating average.',
        )
        self.assertEqual(
            None,
            response.data['source_name'],
            'Successful weekly whole company stats data should NOT give user name.',
        )
        self.assertEqual(
            None,
            response.data['next'],
            'Successful weekly stats data should NOT give next data for the latest session data query.',
        )
        self.assertEqual(
            None,
            response.data['prev'],
            'Successful weekly stats data should NOT give prev data when session data older than 6 weeks does not exist.',
        )

        offset = response.data['offset']
        self.assertTrue(
            int(dt.datetime.now().timestamp()) - offset < 10,
            'Successful weekly stats data should give correct offset data.',
        )

        ranges = []
        for range in response.data['range_name'].split('~'):
            ranges.append(range.split('/'))
        today = super()._first_weekday(dt.date.today())
        self.assertEqual(
            today.month,
            int(ranges[1][0].strip()),
            'Successful weekly stats data should give correct end interval week.',
        )
        self.assertEqual(
            self._first_weekday(today).day,
            int(ranges[1][1].strip()),
            'Successful weekly stats data should give correct end interval day.',
        )
        self.assertEqual(
            today.year,
            int(ranges[1][2][:4]),
            'Successful weekly stats data should give correct end interval year.',
        )

        interval_start_day = self._first_weekday(dt.date.fromordinal(today.toordinal() - 7 * 5))
        self.assertEqual(
            interval_start_day.month,
            int(ranges[0][0].strip()),
            'Successful weekly stats data should give correct start interval month.',
        )
        self.assertEqual(
            interval_start_day.day,
            int(ranges[0][1].strip()),
            'Successful weekly stats data should give correct start interval day.',
        )
        self.assertEqual(
            interval_start_day.year,
            int(ranges[0][2][:4]),
            'Successful weekly stats data should give correct start interval year.',
        )

    def test_weekly_stats_data_in_company_by_non_dashboard_user(self):
        # given login user who has default timezone (JST)
        super().login(self.users[4].email, 'test1234')
        # and test data
        self._create_session_data_since_6_week_ago()
        # when
        response = self.client.get(self.path + '?scale=weekly', None)
        # then
        self.assertEqual(
            403,
            response.status_code,
            'Invalid weekly stats data request due to incorrect/insufficient group of requesting user should give 403 Http status.',
        )

    def test_weekly_stats_data_with_specific_timestamp(self):
        # given login user who has default timezone (JST)
        super().login(self.users[0].email, 'test1234')
        # and test data
        self._create_session_data_since_6_week_ago()
        today = dt.date.today()
        one_week_ago = dt.datetime.fromordinal(today.toordinal() - 7)
        timestamp = int(one_week_ago.timestamp())
        # when
        response = self.client.get(self.path + '?scale=weekly&offset=' + str(timestamp), None)
        # then
        self.assertEqual(
            200, response.status_code, 'Successful weekly stats data should give 200 Http status.'
        )
        self.assertEqual(
            6,
            len(response.data['data']),
            'Successful weekly stats data should give 6 weeks session data.',
        )
        self.assertEqual(
            0, response.data['data'][0]['count'], 'Stats data should give correct session count.'
        )
        self.assertEqual(
            0,
            response.data['data'][0]['rating'],
            'Stats data should give correct session rating average.',
        )
        self.assertEqual(
            None,
            response.data['source_name'],
            'Successful weekly whole company stats data should NOT give user name.',
        )

        offset = response.data['offset']
        self.assertTrue(
            int(dt.datetime.now().timestamp()) - offset > 604800,
            'Successful weekly stats data should give correct offset data.',
        )
        self.assertNotEqual(
            None,
            response.data['next'],
            'Successful weekly stats data should give next data when there is session data in the following week.',
        )
        self.assertEqual(
            None,
            response.data['prev'],
            'Successful weekly stats data should NOT give prev data when there is not session data before 6 weeks ago.',
        )

        ranges = []
        for range in response.data['range_name'].split('~'):
            ranges.append(range.split('/'))
        first_week_day = super()._first_weekday(one_week_ago.date())
        self.assertEqual(
            first_week_day.month,
            int(ranges[1][0].strip()),
            'Successful weekly stats data should give correct end interval week.',
        )
        self.assertEqual(
            self._first_weekday(one_week_ago).day,
            int(ranges[1][1].strip()),
            'Successful weekly stats data should give correct end interval day.',
        )
        self.assertEqual(
            one_week_ago.year,
            int(ranges[1][2][:4]),
            'Successful weekly stats data should give correct end interval year.',
        )

        interval_start_day = self._first_weekday(
            dt.date.fromordinal(one_week_ago.toordinal() - 7 * 5)
        )
        self.assertEqual(
            interval_start_day.month,
            int(ranges[0][0].strip()),
            'Successful weekly stats data should give correct start interval month.',
        )
        self.assertEqual(
            interval_start_day.day,
            int(ranges[0][1].strip()),
            'Successful weekly stats data should give correct start interval day.',
        )
        self.assertEqual(
            interval_start_day.year,
            int(ranges[0][2][:4]),
            'Successful weekly stats data should give correct start interval year.',
        )

    def test_weekly_stats_data_with_correct_manager(self):
        # given login user who has default timezone (JST)
        super().login(self.users[1].email, 'test1234')
        # and test data
        self._create_session_data_since_6_week_ago()
        # when manager tries to get his subordinate's data
        response = self.client.get(self.path + str(self.users[3].uuid) + '/?scale=weekly', None)
        # then
        self.assertEqual(
            200, response.status_code, 'Successful weekly stats data should give 200 Http status.'
        )
        self.assertEqual(
            6,
            len(response.data['data']),
            'Successful weekly stats data should give 6 weeks session data.',
        )
        self.assertEqual(
            0, response.data['data'][0]['count'], 'Stats data should give correct session count.'
        )
        self.assertEqual(
            0,
            response.data['data'][0]['rating'],
            'Stats data should give correct session rating average.',
        )
        self.assertEqual(
            0, response.data['data'][5]['count'], 'Stats data should give correct session count.'
        )
        self.assertEqual(
            0,
            response.data['data'][5]['rating'],
            'Stats data should give correct session rating average.',
        )
        self.assertEqual(
            self.users[3].last_name,
            response.data['source_name']['lastName'],
            'Successful weekly stats data should give subordinate name when specified.',
        )
        self.assertEqual(
            self.users[3].first_name,
            response.data['source_name']['firstName'],
            'Successful weekly stats data should give subordinate name when specified.',
        )

    def test_weekly_stats_data_by_dashboard_user(self):
        # given login user who has default timezone (JST)
        super().login(self.users[0].email, 'test1234')
        # and test data
        self._create_session_data_since_6_week_ago()
        # when dashboard tries to get his subordinate's data
        response = self.client.get(self.path + str(self.users[3].uuid) + '/?scale=weekly', None)
        # then
        self.assertEqual(
            200, response.status_code, 'Successful weekly stats data should give 200 Http status.'
        )
        self.assertEqual(
            6,
            len(response.data['data']),
            'Successful weekly stats data should give 6 weeks session data.',
        )
        self.assertEqual(
            0, response.data['data'][0]['count'], 'Stats data should give correct session count.'
        )
        self.assertEqual(
            0,
            response.data['data'][0]['rating'],
            'Stats data should give correct session rating average.',
        )
        self.assertEqual(
            0, response.data['data'][5]['count'], 'Stats data should give correct session count.'
        )
        self.assertEqual(
            0,
            response.data['data'][5]['rating'],
            'Stats data should give correct session rating average.',
        )
        self.assertEqual(
            self.users[3].last_name,
            response.data['source_name']['lastName'],
            'Successful weekly stats data should give target user name when specified.',
        )
        self.assertEqual(
            self.users[3].first_name,
            response.data['source_name']['firstName'],
            'Successful weekly stats data should give target user name when specified.',
        )

    def test_weekly_stats_data_when_manager_get_his_own_data(self):
        # given login user who has default timezone (JST)
        super().login(self.users[0].email, 'test1234')
        # and test data
        self._create_session_data_since_6_week_ago()
        # when
        response = self.client.get(self.path + str(self.users[0].uuid) + '/?scale=weekly', None)
        # then
        self.assertEqual(
            200, response.status_code, 'Successful weekly stats data should give 200 Http status.'
        )
        self.assertEqual(
            6,
            len(response.data['data']),
            'Successful weekly stats data should give 6 weeks session data.',
        )
        self.assertEqual(
            1, response.data['data'][0]['count'], 'Stats data should give correct session count.'
        )
        self.assertEqual(
            5.0,
            response.data['data'][0]['rating'],
            'Stats data should give correct session rating average.',
        )
        self.assertEqual(
            6, response.data['data'][5]['count'], 'Stats data should give correct session count.'
        )
        # self.assertEqual(1.8333333333, response.data['data'][5]['rating'], 'Stats data should give correct session rating average.')
        self.assertEqual(
            1.8,
            response.data['data'][5]['rating'],
            'Stats data should give correct session rating average.',
        )
        self.assertEqual(
            self.users[0].last_name,
            response.data['source_name']['lastName'],
            'Successful weekly stats data should give manager name when specified.',
        )
        self.assertEqual(
            self.users[0].first_name,
            response.data['source_name']['firstName'],
            'Successful weekly stats data should give manager name when specified.',
        )

    def test_weekly_stats_data_with_incorrect_manager(self):
        # given login user who has default timezone (JST)
        super().login(self.users[2].email, 'test1234')
        # and test data
        self._create_session_data_since_6_week_ago()
        # when subordinate tries to get his manager's data
        response = self.client.get(self.path + str(self.users[0].uuid) + '/?scale=weekly', None)
        # then
        self.assertEqual(
            403,
            response.status_code,
            'Invalid weekly stats data request due to incorrect relationship hierarchy should give 403 Http status.',
        )

    def test_weekly_stats_data_with_nonexistence_subordinate(self):
        # given login user who has default timezone (JST)
        super().login(self.users[0].email, 'test1234')
        empty_dict = {
            'data': [],
            'next': '',
            'prev': '',
            'offset': '',
            'range_name': '',
            'source_name': '',
        }
        # and test data
        self._create_session_data_since_6_week_ago()
        # when manager tries to get data of non existing user
        uri = self.path + str(uuid.uuid4()) + '/?scale=weekly'
        response = self.client.get(uri, None)
        # then
        self.assertEqual(
            response.data,
            empty_dict,
            'Invalid weekly stats data request due to non existing user should return empty',
        )

    def test_monthly_stats_data_next_button_work(self):
        # given login user who has default timezone (JST)
        super().login(self.users[0].email, 'test1234')
        # and test data
        self._create_session_data_since_6_month_ago_exclude_current_month()
        date = dt.date.today().replace(day=1)
        one_month_ago = dt.datetime.fromordinal(date.toordinal() - 1)
        one_month_ago = one_month_ago.replace(day=1)
        timestamp = int(one_month_ago.timestamp())
        # when
        response = self.client.get(self.path + '?scale=monthly&offset=' + str(timestamp), None)
        self.assertNotEqual(
            None,
            response.data['next'],
            'Successful monthly stats data should give next data when there is no session data in the following month.',
        )
        response = self.client.get(
            self.path + '?scale=monthly&offset=' + str(response.data['next']), None
        )
        # then
        self.assertEqual(
            200, response.status_code, 'Successful monthly stats data should give 200 Http status.'
        )
        self.assertEqual(
            6,
            len(response.data['data']),
            'Successful monthly stats data should give 6 months session data.',
        )
        self.assertEqual(
            0, response.data['data'][0]['count'], 'Stats data should give correct session count.'
        )
        self.assertEqual(
            0,
            response.data['data'][0]['rating'],
            'Stats data should give correct session rating average.',
        )
        self.assertEqual(
            None,
            response.data['source_name'],
            'Successful monthly whole company stats data should NOT give user name.',
        )
        self.assertEqual(
            None,
            response.data['next'],
            'Successful monthly stats data should give next data when there is session data in the following month.',
        )
        self.assertNotEqual(
            None,
            response.data['prev'],
            'Successful monthly stats data should give prev data when there is  session data.',
        )

    def test_weekly_stats_data_next_button_work(self):
        # given login user who has default timezone (JST)
        super().login(self.users[0].email, 'test1234')
        # and test data
        self._create_session_data_since_6_week_ago_except_current_month()
        date = dt.date.today()
        one_week_ago = dt.datetime.fromordinal(date.toordinal() - 7)
        timestamp = int(one_week_ago.timestamp())
        # when
        response = self.client.get(self.path + '?scale=weekly&offset=' + str(timestamp), None)
        self.assertNotEqual(
            None,
            response.data['next'],
            'Successful weekly stats data should give next data when there is no session data in the following week.',
        )
        response = self.client.get(
            self.path + '?scale=weekly&offset=' + str(response.data['next']), None
        )

        self.assertEqual(
            200, response.status_code, 'Successful weekly stats data should give 200 Http status.'
        )
        self.assertEqual(
            6,
            len(response.data['data']),
            'Successful weekly stats data should give 6 weeks session data.',
        )
        self.assertEqual(
            0, response.data['data'][0]['count'], 'Stats data should give correct session count.'
        )
        self.assertEqual(
            0,
            response.data['data'][0]['rating'],
            'Stats data should give correct session rating average.',
        )
        self.assertEqual(
            0, response.data['data'][1]['count'], 'Stats data should give correct session count.'
        )
        self.assertEqual(
            0,
            response.data['data'][1]['rating'],
            'Stats data should give correct session rating average.',
        )
        self.assertEqual(
            0, response.data['data'][2]['count'], 'Stats data should give correct session count.'
        )
        self.assertEqual(
            0,
            response.data['data'][2]['rating'],
            'Stats data should give correct session rating average.',
        )
        self.assertEqual(
            0, response.data['data'][3]['count'], 'Stats data should give correct session count.'
        )
        self.assertEqual(
            0,
            response.data['data'][3]['rating'],
            'Stats data should give correct session rating average.',
        )
        self.assertEqual(
            0, response.data['data'][4]['count'], 'Stats data should give correct session count.'
        )
        self.assertEqual(
            0,
            response.data['data'][4]['rating'],
            'Stats data should give correct session rating average.',
        )
        self.assertEqual(
            0, response.data['data'][5]['count'], 'Stats data should give correct session count.'
        )
        self.assertEqual(
            0,
            response.data['data'][5]['rating'],
            'Stats data should give correct session rating average.',
        )
        self.assertEqual(
            None,
            response.data['source_name'],
            'Successful weekly whole company stats data should NOT give user name.',
        )
        self.assertEqual(
            None,
            response.data['next'],
            'Successful weekly stats data should NOT give next data for the latest session data query.',
        )
        self.assertNotEqual(
            None,
            response.data['prev'],
            'Successful weekly stats data should  give prev data when session data exist.',
        )
