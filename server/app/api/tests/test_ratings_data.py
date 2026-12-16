import datetime as dt

from dateutil.relativedelta import relativedelta

from users.models import Session

from .test_stats_data import DashboardTestCase


class RatingsDataTestCase(DashboardTestCase):
    users = []
    path = '/api/v1/graph/ratings/'

    @classmethod
    def setUpClass(cls):
        super().setUpClass()

    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()

    def tearDown(self):
        Session.objects.all().delete()

    def _create_session_data_since_6_month_ago(self):
        today = dt.date.today()
        date = today
        manager = self.users[0]
        subordinates = [self.users[1], self.users[2], self.users[3], self.users[4]]
        for i in range(0, 6):
            if i == 0:
                self._create_session_data_in_month(manager, subordinates[0], date, 1)
                self._create_session_data_in_month(manager, subordinates[1], date, 2)
                self._create_session_data_in_month(manager, subordinates[2], date, 4)
                self._create_session_data_in_month(manager, subordinates[3], date, 5)
            elif i == 1:
                self._create_session_data_in_month(manager, subordinates[0], date, 1)
                self._create_session_data_in_month(manager, subordinates[1], date, 2)
                self._create_session_data_in_month(manager, subordinates[2], date, 3)
            else:
                self._create_session_data_in_month(manager, subordinates[i % 4], date, i + 1)
                self._create_session_data_in_month(manager, subordinates[(i + 1) % 4], date, 6 - i)
            month = date.month - 1
            month_dif = date.month - month
            date = date - relativedelta(months=month_dif)

    def _create_session_data_since_6_month_ago_except_current_month(self):
        today = dt.date.today()
        date = today
        manager = self.users[0]
        subordinates = [self.users[1], self.users[2], self.users[3], self.users[4]]
        month = date.month - 1
        month_dif = date.month - month
        date = date - relativedelta(months=month_dif)

        for i in range(0, 6):
            if i == 0:
                self._create_session_data_in_month(manager, subordinates[0], date, 1)
                self._create_session_data_in_month(manager, subordinates[1], date, 2)
                self._create_session_data_in_month(manager, subordinates[2], date, 4)
                self._create_session_data_in_month(manager, subordinates[3], date, 5)
            elif i == 1:
                self._create_session_data_in_month(manager, subordinates[0], date, 1)
                self._create_session_data_in_month(manager, subordinates[1], date, 2)
                self._create_session_data_in_month(manager, subordinates[2], date, 3)
            else:
                self._create_session_data_in_month(manager, subordinates[i % 4], date, i + 1)
                self._create_session_data_in_month(manager, subordinates[(i + 1) % 4], date, 6 - i)
            month = date.month - 1
            month_dif = date.month - month
            date = date - relativedelta(months=month_dif)

    def _create_session_data_since_6_week_ago(self):
        today = dt.date.today()
        date = today
        manager = self.users[0]
        subordinates = [self.users[1], self.users[2], self.users[3], self.users[4]]
        for i in range(0, 6):
            if i == 0:
                self._create_session_data_in_week(manager, subordinates[0], date, 1)
                self._create_session_data_in_week(manager, subordinates[1], date, 2)
                self._create_session_data_in_week(manager, subordinates[2], date, 4)
                self._create_session_data_in_week(manager, subordinates[3], date, 5)
            elif i == 1:
                self._create_session_data_in_week(manager, subordinates[0], date, 1)
                self._create_session_data_in_week(manager, subordinates[1], date, 2)
                self._create_session_data_in_week(manager, subordinates[2], date, 3)
            else:
                self._create_session_data_in_week(manager, subordinates[i % 4], date, i + 1)
                self._create_session_data_in_week(manager, subordinates[(i + 1) % 4], date, 6 - 1)
            date = dt.date.fromordinal(date.toordinal() - 7)

    def _create_session_data_since_6_week_ago_except_current_month(self):
        today = dt.date.today()
        date = today
        manager = self.users[0]
        subordinates = [self.users[1], self.users[2], self.users[3], self.users[4]]
        month = date.month - 1
        month_dif = date.month - month
        date = date - relativedelta(months=month_dif)
        for i in range(0, 6):
            if i == 0:
                self._create_session_data_in_week(manager, subordinates[0], date, 1)
                self._create_session_data_in_week(manager, subordinates[1], date, 2)
                self._create_session_data_in_week(manager, subordinates[2], date, 4)
                self._create_session_data_in_week(manager, subordinates[3], date, 5)
            elif i == 1:
                self._create_session_data_in_week(manager, subordinates[0], date, 1)
                self._create_session_data_in_week(manager, subordinates[1], date, 2)
                self._create_session_data_in_week(manager, subordinates[2], date, 3)
            else:
                self._create_session_data_in_week(manager, subordinates[i % 4], date, i + 1)
                self._create_session_data_in_week(manager, subordinates[(i + 1) % 4], date, 6 - 1)
            date = dt.date.fromordinal(date.toordinal() - 7)

    def test_monthly_ratings_data_in_company(self):
        # given login user
        super().login(self.users[0].email, 'test1234')
        # and test data
        self._create_session_data_since_6_month_ago()
        # when
        response = self.client.get(self.path + '?scale=monthly', None)
        # then
        self.assertEqual(
            200,
            response.status_code,
            'Successful monthly ratings data should give 200 Http status.',
        )
        self.assertEqual(
            6,
            len(response.data['data']),
            'Successful monthly ratings data should give 6 months session data.',
        )
        self.assertEqual(
            None,
            response.data['source_name'],
            'Successful monthly ratings data should NOT give user name.',
        )
        self.assertEqual(
            None,
            response.data['next'],
            'Successful monthly ratings data should NOT give next data for the latest session data query.',
        )
        self.assertEqual(
            None,
            response.data['prev'],
            'Successful monthly ratings data should NOT give prev data when session data older than 6 months does not exist.',
        )

        offset = response.data['offset']
        self.assertTrue(
            int(dt.datetime.now().timestamp()) - offset < 5,
            'Successful monthly ratings data should give correct offset data.',
        )

        ranges = []
        for range in response.data['range_name'].split('~'):
            ranges.append(range.split('/'))
        today = dt.date.today()
        self.assertEqual(
            today.month,
            int(ranges[1][0].strip()),
            'Successful monthly ratings data should give correct end interval month.',
        )
        self.assertEqual(
            self._last_monthday(today).day,
            int(ranges[1][1].strip()),
            'Successful monthly ratings data should give correct end interval day.',
        )
        self.assertEqual(
            today.year,
            int(ranges[1][2].strip()),
            'Successful monthly ratings data should give correct end interval year.',
        )

        interval_start_day = self._next_month_first_day(today - relativedelta(months=6))
        self.assertEqual(
            interval_start_day.month,
            int(ranges[0][0].strip()),
            'Successful monthly ratings data should give correct start interval month.',
        )
        self.assertEqual(
            interval_start_day.day,
            int(ranges[0][1].strip()),
            'Successful monthly ratings data should give correct start interval day.',
        )
        self.assertEqual(
            interval_start_day.year,
            int(ranges[0][2].strip()),
            'Successful monthly ratings data should give correct start interval year.',
        )

        self.assertEqual(
            [25.0, 25.0, 0.0, 25.0, 25.0],
            response.data['data'][5]['ratings'],
            'Ratings data should give correct session ratings ratio.',
        )
        # self.assertEqual([0.0, 0.0, 33.3333333333, 33.3333333333, 33.3333333333], response.data['data'][4]['ratings'], 'Ratings data should give correct session ratings ratio.')
        self.assertEqual(
            [0.0, 0.0, 33.3, 33.3, 33.3],
            response.data['data'][4]['ratings'],
            'Ratings data should give correct session ratings ratio.',
        )
        self.assertEqual(
            [50.0, 0.0, 0.0, 0.0, 50.0],
            response.data['data'][0]['ratings'],
            'Ratings data should give correct session ratings ratio.',
        )
        self.assertEqual(
            today.strftime(format='%B'),
            response.data['data'][5]['label'],
            'Ratings data should give correct label data.',
        )
        self.assertEqual(
            interval_start_day.strftime(format='%B'),
            response.data['data'][0]['label'],
            'Ratings data should give correct label data.',
        )

    def test_monthly_ratings_data_with_specific_timestamp(self):
        # given login user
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
            200,
            response.status_code,
            'Successful monthly ratings data should give 200 Http status.',
        )
        self.assertEqual(
            6,
            len(response.data['data']),
            'Successful monthly ratings data should give 6 months session data.',
        )
        self.assertEqual(
            None,
            response.data['source_name'],
            'Successful monthly ratings data should NOT give user name.',
        )
        self.assertNotEqual(
            None,
            response.data['next'],
            'Successful monthly ratings data should give next data when session data in the following month exists.',
        )
        self.assertEqual(
            None,
            response.data['prev'],
            'Successful monthly ratings data should NOT give prev data when session data older than 6 months does not exist.',
        )

        offset = response.data['offset']
        self.assertTrue(
            int(dt.datetime.now().timestamp()) - offset > 2419200,
            'Successful monthly ratings data should give correct offset data.',
        )

        ranges = []
        for range in response.data['range_name'].split('~'):
            ranges.append(range.split('/'))
        date = one_month_ago.date()
        self.assertEqual(
            date.month,
            int(ranges[1][0].strip()),
            'Successful monthly ratings data should give correct end interval month.',
        )
        self.assertEqual(
            self._last_monthday(date).day,
            int(ranges[1][1].strip()),
            'Successful monthly ratings data should give correct end interval day.',
        )
        self.assertEqual(
            date.year,
            int(ranges[1][2].strip()),
            'Successful monthly ratings data should give correct end interval year.',
        )

        interval_start_day = self._next_month_first_day(one_month_ago - relativedelta(months=6))
        self.assertEqual(
            interval_start_day.month,
            int(ranges[0][0].strip()),
            'Successful monthly ratings data should give correct start interval month.',
        )
        self.assertEqual(
            interval_start_day.day,
            int(ranges[0][1].strip()),
            'Successful monthly ratings data should give correct start interval day.',
        )
        self.assertEqual(
            interval_start_day.year,
            int(ranges[0][2].strip()),
            'Successful monthly ratings data should give correct start interval year.',
        )

        self.assertEqual(
            [0.0, 0.0, 0.0, 0.0, 0.0],
            response.data['data'][0]['ratings'],
            'Ratings data should give correct session ratings ratio.',
        )
        self.assertEqual(
            one_month_ago.strftime(format='%B'),
            response.data['data'][5]['label'],
            'Ratings data should give correct label data.',
        )
        self.assertEqual(
            interval_start_day.strftime(format='%B'),
            response.data['data'][0]['label'],
            'Ratings data should give correct label data.',
        )

    def test_weekly_ratings_data_in_company(self):
        # given login user
        super().login(self.users[0].email, 'test1234')
        # and test data
        self._create_session_data_since_6_week_ago()
        # when
        response = self.client.get(self.path + '?scale=weekly', None)
        # then
        self.assertEqual(
            200, response.status_code, 'Successful weekly ratings data should give 200 Http status.'
        )
        self.assertEqual(
            6,
            len(response.data['data']),
            'Successful weekly ratings data should give 6 months session data.',
        )
        self.assertEqual(
            None,
            response.data['source_name'],
            'Successful weekly ratings data should NOT give user name.',
        )
        self.assertEqual(
            None,
            response.data['next'],
            'Successful weekly ratings data should NOT give next data for the latest session data query.',
        )
        self.assertEqual(
            None,
            response.data['prev'],
            'Successful weekly ratings data should NOT give prev data when session data older than 6 weeks does not exist.',
        )

        offset = response.data['offset']
        self.assertTrue(
            int(dt.datetime.now().timestamp()) - offset < 5,
            'Successful monthly ratings data should give correct offset data.',
        )

        ranges = []
        for range in response.data['range_name'].split('~'):
            ranges.append(range.split('/'))
        today = super()._first_weekday(dt.date.today())
        self.assertEqual(
            today.month,
            int(ranges[1][0].strip()),
            'Successful weekly ratings data should give correct end interval week.',
        )
        self.assertEqual(
            self._first_weekday(today).day,
            int(ranges[1][1].strip()),
            'Successful weekly ratings data should give correct end interval day.',
        )
        self.assertEqual(
            today.year,
            int(ranges[1][2][:4]),
            'Successful weekly ratings data should give correct end interval year.',
        )

        interval_start_day = self._first_weekday(dt.date.fromordinal(today.toordinal() - 7 * 5))
        self.assertEqual(
            interval_start_day.month,
            int(ranges[0][0].strip()),
            'Successful weekly ratings data should give correct start interval month.',
        )
        self.assertEqual(
            interval_start_day.day,
            int(ranges[0][1].strip()),
            'Successful weekly ratings data should give correct start interval day.',
        )
        self.assertEqual(
            interval_start_day.year,
            int(ranges[0][2][:4]),
            'Successful weekly ratings data should give correct start interval year.',
        )

        self.assertEqual(
            [25.0, 25.0, 0.0, 25.0, 25.0],
            response.data['data'][5]['ratings'],
            'Ratings data should give correct session ratings ratio.',
        )
        # self.assertEqual([0.0, 0.0, 33.3333333333, 33.3333333333, 33.3333333333], response.data['data'][4]['ratings'], 'Ratings data should give correct session ratings ratio.')
        self.assertEqual(
            [0.0, 0.0, 33.3, 33.3, 33.3],
            response.data['data'][4]['ratings'],
            'Ratings data should give correct session ratings ratio.',
        )
        first_weekday = self._first_weekday(today)
        self.assertEqual(
            first_weekday.strftime(format='%-m/%d') + '~',
            response.data['data'][5]['label'],
            'Ratings data should give correct label data.',
        )
        self.assertEqual(
            interval_start_day.strftime(format='%-m/%d') + '~',
            response.data['data'][0]['label'],
            'Ratings data should give correct label data.',
        )

    def test_weekly_ratings_data_with_specific_timestamp(self):
        # given login user
        super().login(self.users[0].email, 'test1234')
        # and test data
        self._create_session_data_since_6_week_ago()
        date = dt.date.today()
        one_week_ago = dt.datetime.fromordinal(date.toordinal() - 7)
        timestamp = int(one_week_ago.timestamp())
        # when
        response = self.client.get(self.path + '?scale=weekly&offset=' + str(timestamp), None)
        # then
        self.assertEqual(
            200, response.status_code, 'Successful weekly ratings data should give 200 Http status.'
        )
        self.assertEqual(
            6,
            len(response.data['data']),
            'Successful weekly ratings data should give 6 weeks session data.',
        )
        self.assertEqual(
            None,
            response.data['source_name'],
            'Successful weekly ratings data should NOT give user name.',
        )

        offset = response.data['offset']
        self.assertTrue(
            int(dt.datetime.now().timestamp()) - offset > 604800,
            'Successful weekly ratings data should give correct offset data.',
        )
        self.assertNotEqual(
            None,
            response.data['next'],
            'Successful weekly ratings data should give next data when there is session data in the following week.',
        )
        self.assertEqual(
            None,
            response.data['prev'],
            'Successful weekly ratings data should NOT give prev data when there is not session data before 6 weeks ago.',
        )

        ranges = []
        for range in response.data['range_name'].split('~'):
            ranges.append(range.split('/'))
        first_week_day = super()._first_weekday(one_week_ago.date())
        self.assertEqual(
            first_week_day.month,
            int(ranges[1][0].strip()),
            'Successful weekly ratings data should give correct end interval week.',
        )
        self.assertEqual(
            self._first_weekday(one_week_ago).day,
            int(ranges[1][1].strip()),
            'Successful weekly ratings data should give correct end interval day.',
        )
        self.assertEqual(
            one_week_ago.year,
            int(ranges[1][2][:4]),
            'Successful weekly ratings data should give correct end interval year.',
        )

        interval_start_day = self._first_weekday(
            dt.date.fromordinal(one_week_ago.toordinal() - 7 * 5)
        )
        self.assertEqual(
            interval_start_day.month,
            int(ranges[0][0].strip()),
            'Successful weekly ratings data should give correct start interval month.',
        )
        self.assertEqual(
            interval_start_day.day,
            int(ranges[0][1].strip()),
            'Successful weekly ratings data should give correct start interval day.',
        )
        self.assertEqual(
            interval_start_day.year,
            int(ranges[0][2][:4]),
            'Successful weekly ratings data should give correct start interval year.',
        )

        # self.assertEqual([0.0, 0.0, 33.3333333333, 33.3333333333, 33.3333333333], response.data['data'][5]['ratings'],'Ratings data should give correct session ratings ratio.')
        self.assertEqual(
            [0.0, 0.0, 33.3, 33.3, 33.3],
            response.data['data'][5]['ratings'],
            'Ratings data should give correct session ratings ratio.',
        )
        self.assertEqual(
            [0.0, 0.0, 0.0, 0.0, 0.0],
            response.data['data'][0]['ratings'],
            'Ratings data should give correct session ratings ratio.',
        )
        first_weekday = self._first_weekday(one_week_ago)
        self.assertEqual(
            first_weekday.strftime(format='%-m/%d') + '~',
            response.data['data'][5]['label'],
            'Ratings data should give correct label data.',
        )
        self.assertEqual(
            interval_start_day.strftime(format='%-m/%d') + '~',
            response.data['data'][0]['label'],
            'Ratings data should give correct label data.',
        )

    def test_monthly_ratings_data_in_company_by_non_dashboard_user(self):
        # given login user
        super().login(self.users[1].email, 'test1234')
        # and test data
        self._create_session_data_since_6_month_ago()
        # when
        response = self.client.get(self.path + '?scale=monthly', None)
        # then
        self.assertEqual(
            403,
            response.status_code,
            'Invalid monthly ratings data request due to incorrect/insufficient group of requesting user should give 403 Http status.',
        )

    def test_monthly_ratings_data_with_specific_timestamp_next_button_work(self):
        # given login user
        super().login(self.users[0].email, 'test1234')
        # and test data
        self._create_session_data_since_6_month_ago_except_current_month()
        date = dt.date.today().replace(day=1)
        one_month_ago = dt.datetime.fromordinal(date.toordinal() - 1)
        one_month_ago = one_month_ago.replace(day=1)
        timestamp = int(one_month_ago.timestamp())
        # when
        response = self.client.get(self.path + '?scale=monthly&offset=' + str(timestamp), None)
        # then
        self.assertNotEqual(
            None,
            response.data['next'],
            'Successful monthly ratings data should give next data when session data in the following month exists.',
        )
        response = self.client.get(
            self.path + '?scale=monthly&offset=' + str(response.data['next']), None
        )
        self.assertEqual(
            200,
            response.status_code,
            'Successful monthly ratings data should give 200 Http status.',
        )
        self.assertEqual(
            6,
            len(response.data['data']),
            'Successful monthly ratings data should give 6 months session data.',
        )
        self.assertEqual(
            None,
            response.data['source_name'],
            'Successful monthly ratings data should NOT give user name.',
        )
        self.assertEqual(
            None,
            response.data['next'],
            'Successful monthly ratings data should give next data when session data in the following month exists.',
        )
        self.assertNotEqual(
            None,
            response.data['prev'],
            'Successful monthly ratings data should NOT give prev data when session data older than 6 months does not exist.',
        )

    def test_weekly_ratings_data_with_specific_timestamp_next_button_work(self):
        # given login user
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
            'Successful weekly ratings data should give next data when there is session data in the following week.',
        )
        response = self.client.get(
            self.path + '?scale=weekly&offset=' + str(response.data['next']), None
        )
        # then
        self.assertEqual(
            200, response.status_code, 'Successful weekly ratings data should give 200 Http status.'
        )
        self.assertEqual(
            6,
            len(response.data['data']),
            'Successful weekly ratings data should give 6 weeks session data.',
        )
        self.assertEqual(
            None,
            response.data['source_name'],
            'Successful weekly ratings data should NOT give user name.',
        )

        self.assertEqual(
            None,
            response.data['next'],
            'Successful weekly ratings data should give none when there is no session data in the following week.',
        )
        self.assertNotEqual(
            None,
            response.data['prev'],
            'Successful weekly ratings data should give prev data when there is  session data.',
        )
