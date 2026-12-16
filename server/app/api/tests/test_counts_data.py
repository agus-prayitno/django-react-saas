import datetime as dt

from dateutil.relativedelta import relativedelta

from users.models import Session

from .test_stats_data import DashboardTestCase


class CountsDataTestCase(DashboardTestCase):
    users = []
    path = '/api/v1/graph/counts/'

    @classmethod
    def setUpClass(cls):
        super().setUpClass()

    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()

    def tearDown(self):
        Session.objects.all().delete()

    def _create_session_data_in_month(self, manager, subordinate, date, rating, count=3):
        data = {}
        data['rating'] = rating if rating < 6 else 5
        data['date'] = date.replace(day=1)
        while count > 0:
            if data['date'].day == 1:
                self.createSession(manager, subordinate, **data)
                data['date'] = date.replace(day=15)
            elif data['date'].day == 15:
                self.createSession(manager, subordinate, **data)
                month = date.month + 1
                if month > 12:
                    month = 1
                    month_last_day = date.replace(day=1, month=month, year=date.year + 1)
                else:
                    month_last_day = date.replace(day=1, month=month)
                month_last_day = dt.date.fromordinal(month_last_day.toordinal() - 1)
                data['date'] = month_last_day
            else:
                self.createSession(manager, subordinate, **data)
                data['date'] = date.replace(day=1)
            count -= 1

    def _create_session_data_since_3_month_ago(self):
        today = dt.date.today()
        date = today
        manager = self.users[0]
        subordinates = [
            self.users[1],
            self.users[2],
            self.users[3],
            self.users[4],
            self.users[5],
            self.users[6],
        ]
        for i in range(0, 3):
            for j in range(0, len(subordinates)):
                self._create_session_data_in_month(
                    manager, subordinates[j], date, (i + j) % 6, count=j + 1
                )
            month = date.month - 1
            month_dif = date.month - month
            date = date - relativedelta(months=month_dif)

    def test_weekly_counts_data_in_company(self):
        # given login user
        super().login(self.users[0].email, 'test1234')
        # and test data
        self._create_session_data_since_3_month_ago()
        # when
        response = self.client.get(self.path + '?scale=weekly', None)
        # then
        self.assertEqual(
            400,
            response.status_code,
            'Weekly counts data should give 400 Http status because unsupported parameter.',
        )

    def test_monthly_counts_data_in_company(self):
        # given login user
        super().login(self.users[0].email, 'test1234')
        # and test data
        self._create_session_data_since_3_month_ago()
        # when
        response = self.client.get(self.path + '?scale=monthly', None)
        # then
        self.assertEqual(
            200, response.status_code, 'Successful monthly counts data should give 200 Http status.'
        )
        self.assertEqual(
            6,
            len(response.data['data']),
            'Successful monthly counts data should give 6 categories of count data.',
        )
        self.assertEqual(
            None,
            response.data['source_name'],
            'Successful monthly counts data should NOT give user name.',
        )
        self.assertEqual(
            dt.date.today().strftime(format='%B %Y'),
            response.data['range_name'],
            'Successful monthly counts data should give correct range name.',
        )
        self.assertEqual(
            None,
            response.data['next'],
            'Successful monthly counts data should NOT give next data for the latest session data query.',
        )
        self.assertNotEqual(
            None,
            response.data['prev'],
            'Successful monthly counts data should give prev data when session data in the previous month exists.',
        )

        offset = response.data['offset']
        self.assertTrue(
            int(dt.datetime.now().timestamp()) - offset < 5,
            'Successful monthly counts data should give correct offset data.',
        )

        self.assertEqual(
            2,
            response.data['data'][0]['count'],
            'Counts data should give correct employee number for each session counts.',
        )
        self.assertEqual(
            '0',
            response.data['data'][0]['label'][0],
            'Counts data should give correct label for each session counts.',
        )
        self.assertEqual(
            1,
            response.data['data'][1]['count'],
            'Counts data should give correct employee number for each session counts.',
        )
        self.assertEqual(
            '1',
            response.data['data'][1]['label'][0],
            'Counts data should give correct label for each session counts.',
        )
        self.assertEqual(
            1,
            response.data['data'][2]['count'],
            'Counts data should give correct employee number for each session counts.',
        )
        self.assertEqual(
            '2',
            response.data['data'][2]['label'][0],
            'Counts data should give correct label for each session counts.',
        )
        self.assertEqual(
            1,
            response.data['data'][3]['count'],
            'Counts data should give correct employee number for each session counts.',
        )
        self.assertEqual(
            '3',
            response.data['data'][3]['label'][0],
            'Counts data should give correct label for each session counts.',
        )
        self.assertEqual(
            1,
            response.data['data'][4]['count'],
            'Counts data should give correct employee number for each session counts.',
        )
        self.assertEqual(
            '4',
            response.data['data'][4]['label'][0],
            'Counts data should give correct label for each session counts.',
        )
        self.assertEqual(
            2,
            response.data['data'][5]['count'],
            'Counts data should give correct employee number for each session counts.',
        )
        self.assertEqual(
            '5',
            response.data['data'][5]['label'][0],
            'Counts data should give correct label for each session counts.',
        )

    def test_monthly_counts_data_with_specific_timestamp(self):
        # given login user
        super().login(self.users[0].email, 'test1234')
        # and test data
        self._create_session_data_since_3_month_ago()
        date = dt.date.today().replace(day=1)
        one_month_ago = dt.datetime.fromordinal(date.toordinal() - 1)
        one_month_ago = one_month_ago.replace(day=1)
        timestamp = int(one_month_ago.timestamp())
        # when
        response = self.client.get(self.path + '?scale=monthly&offset=' + str(timestamp), None)
        # then
        self.assertEqual(
            200, response.status_code, 'Successful monthly counts data should give 200 Http status.'
        )
        self.assertEqual(
            6,
            len(response.data['data']),
            'Successful monthly counts data should give 6 categories of count data.',
        )
        self.assertEqual(
            None,
            response.data['source_name'],
            'Successful monthly counts data should NOT give user name.',
        )
        self.assertEqual(
            one_month_ago.strftime(format='%B %Y'),
            response.data['range_name'],
            'Successful monthly counts data should give correct range name.',
        )
        self.assertNotEqual(
            None,
            response.data['next'],
            'Successful monthly counts data should give prev data when session data in the previous month exists.',
        )
        self.assertNotEqual(
            None,
            response.data['prev'],
            'Successful monthly counts data should give prev data when session data in the previous month exists.',
        )

        offset = response.data['offset']
        self.assertTrue(
            int(dt.datetime.now().timestamp()) - offset > 2419200,
            'Successful monthly counts data should give correct offset data.',
        )

    def test_monthly_counts_data_with_another_specific_timestamp(self):
        # given login user
        super().login(self.users[0].email, 'test1234')
        # and test data
        self._create_session_data_since_3_month_ago()
        date = dt.date.today().replace(day=1)
        one_month_ago = dt.datetime.fromordinal(date.toordinal() - 1)
        one_month_ago = one_month_ago.replace(day=1)
        two_month_ago = dt.datetime.fromordinal(one_month_ago.toordinal() - 1)
        timestamp = int(two_month_ago.timestamp())
        # when
        response = self.client.get(self.path + '?scale=monthly&offset=' + str(timestamp), None)
        # then
        self.assertEqual(
            200, response.status_code, 'Successful monthly counts data should give 200 Http status.'
        )
        self.assertEqual(
            6,
            len(response.data['data']),
            'Successful monthly counts data should give 6 categories of count data.',
        )
        self.assertEqual(
            None,
            response.data['source_name'],
            'Successful monthly counts data should NOT give user name.',
        )
        self.assertEqual(
            two_month_ago.strftime(format='%B %Y'),
            response.data['range_name'],
            'Successful monthly counts data should give correct range name.',
        )
        self.assertNotEqual(
            None,
            response.data['next'],
            'Successful monthly counts data should give prev data when session data in the previous month exists.',
        )
        self.assertEqual(
            None,
            response.data['prev'],
            'Successful monthly counts data should NOT give prev data when session data in the previous month does not exist.',
        )

    def test_monthly_counts_data_in_company_by_non_dashboard_user(self):
        # given login user
        super().login(self.users[2].email, 'test1234')
        # and test data
        self._create_session_data_since_3_month_ago()
        # when
        response = self.client.get(self.path + '?scale=monthly', None)
        # then
        self.assertEqual(
            403,
            response.status_code,
            'Invalid monthly counts data request due to incorrect/insufficient group of requesting user should give 403 Http status.',
        )
