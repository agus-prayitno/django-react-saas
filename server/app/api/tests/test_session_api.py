import datetime

from api.models import Company
from users.models import AuthUser, Hierarchy, Session

from .base_test import BaseTestCase


class SessionBaseTestCase(BaseTestCase):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        # given existing company and users
        from_date = datetime.date.today()
        to_date = from_date.replace(year=from_date.year + 1)
        payload = {
            'name': 'Demo Company',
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

    @classmethod
    def tearDownClass(cls):
        AuthUser.objects.all().hard_delete()
        Company.objects.all().delete()
        super().tearDownClass()

    # this should be a test, for testing session creation
    def createSession(self, manager, subordinate):

        if not Hierarchy.objects.filter(
            manager=manager, subordinate=subordinate, status='approved'
        ):
            Hierarchy.objects.create(manager=manager, subordinate=subordinate, status='approved')

        payload = {'subordinate_id': subordinate, 'manager_id': manager, 'date': '2019-03-03 12:00'}
        return Session.objects.create(**payload)

    def tearDown(self):
        Session.objects.all().delete()


class SessionListTestCase(SessionBaseTestCase):
    users = []
    path = '/api/v1/session/'

    @classmethod
    def setUpClass(cls):
        super().setUpClass()

    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()

    def setUp(self):
        # given existing sessions
        super().createSession(self.users[1], self.users[0])
        super().createSession(self.users[1], self.users[0])
        super().createSession(self.users[0], self.users[3])
        super().createSession(self.users[0], self.users[4])

    def test_list_empty_self_session_when_other_sessions_exist(self):
        # given login user
        super().login(self.users[1].email, 'test1234')
        # when
        response = self.client.get(self.path)
        # then
        self.assertEqual(
            403, response.status_code, 'Successful session list should give 200 Http status.'
        )

    def test_list_one_session_with_another_user_as_subordinate(self):
        # given login user
        super().login(self.users[0].email, 'test1234')
        # when
        payload = {'subordinate_id__uuid': self.users[3].uuid}
        response = self.client.get(self.path, payload)
        # then
        self.assertEqual(
            200, response.status_code, 'Successful session list should give 200 Http status.'
        )
        self.assertEqual(
            1,
            len(response.data['sessions']),
            'Successful session list should give correct session list.',
        )
        self.assertEqual(
            self.users[3].id,
            response.data['sessions'][0]['subordinate_id'],
            'Successful session list should give correct session data.',
        )

    def test_list_multiple_sessions_with_another_user_as_manager(self):
        # given login user
        super().login(self.users[0].email, 'test1234')
        # when
        payload = {'manager_id__uuid': self.users[1].uuid}
        response = self.client.get(self.path, payload)
        # then
        self.assertEqual(
            200, response.status_code, 'Successful session list should give 200 Http status.'
        )
        self.assertEqual(
            2,
            len(response.data['sessions']),
            'Successful session list should give correct session list.',
        )
        self.assertEqual(
            self.users[1].id,
            response.data['sessions'][0]['manager_id'],
            'Successful session list should give correct session data.',
        )
        self.assertEqual(
            self.users[1].id,
            response.data['sessions'][1]['manager_id'],
            'Successful session list should give correct session data.',
        )

    def test_list_multiple_sessions_in_different_dates(self):
        # given another session in different date
        payload = {
            'subordinate_id': self.users[0],
            'manager_id': self.users[1],
            'date': '2019-04-04 12:00',
        }
        Session.objects.create(**payload)
        # and login user
        super().login(self.users[0].email, 'test1234')
        # when
        payload = {'manager_id__uuid': self.users[1].uuid}
        response = self.client.get(self.path, payload)
        # then
        self.assertEqual(
            200, response.status_code, 'Successful session list should give 200 Http status.'
        )
        self.assertEqual(
            3,
            len(response.data['sessions']),
            'Successful session list should give correct session list.',
        )
        self.assertEqual(
            '2019-04-04T12:00:00+09:00',
            response.data['sessions'][0]['date'],
            'Successful session list should give correct session data in correct order.',
        )
        self.assertEqual(
            '2019-03-03T12:00:00+09:00',
            response.data['sessions'][1]['date'],
            'Successful session list should give correct session data in correct order.',
        )


class SessionTestCase(SessionBaseTestCase):
    path = '/api/v1/session/'
    users = []

    @classmethod
    def setUpClass(cls):
        super().setUpClass()

    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()

    def test_create_session_as_manager(self):
        # given login user
        super().login(self.users[0].email, 'test1234')

        # given approved relationship
        Hierarchy.objects.create(
            manager=self.users[0], subordinate=self.users[1], status='approved'
        )

        # when
        payload = {'subordinate_id': self.users[1].id, 'date': '2019-03-03 12:00'}
        response = self.client.post(self.path, payload)
        # then
        self.assertEqual(
            201, response.status_code, 'Successful session create should give 201 Http status.'
        )
        self.assertEqual(
            self.users[0].id,
            response.data['manager_id'],
            'Successful session create should give correct session data.',
        )
        self.assertEqual(
            self.users[1].id,
            response.data['subordinate_id'],
            'Successful session create should give correct session data.',
        )

    def test_create_session_as_subordinate(self):
        # given login user
        self.login(self.users[0].email, 'test1234')

        # given approved relationship
        Hierarchy.objects.create(
            manager=self.users[2], subordinate=self.users[0], status='approved'
        )

        # when
        payload = {'manager_id': self.users[2].id, 'date': '2019-03-03 12:00'}
        response = self.client.post(self.path, payload)
        # then
        self.assertEqual(
            201, response.status_code, 'Successful session create should give 201 Http status.'
        )
        self.assertEqual(
            self.users[2].id,
            response.data['manager_id'],
            'Successful session create should give correct session data.',
        )
        self.assertEqual(
            self.users[0].id,
            response.data['subordinate_id'],
            'Successful session create should give correct session data.',
        )

    def test_succesfully_update_existing_session_as_subordinate(self):
        # given existing session
        session = super().createSession(self.users[0], self.users[1])
        # and login user
        super().login(self.users[1].email, 'test1234')
        # when
        payload = {
            'date': '2019-04-04 12:00',
            'length': 30,
            'subordinate_rating': 5,
            'subordinate_id': self.users[1].id,
            'manager_id': self.users[0].id,
            'uuid': session.uuid,
        }
        response = self.client.patch(self.path + str(session.uuid) + '/', payload)
        # then
        self.assertEqual(
            200, response.status_code, 'Successful session update should give 200 Http status.'
        )
        self.assertEqual(
            self.users[0].id,
            response.data['manager_id'],
            'Successful session update should give correct session data.',
        )
        self.assertEqual(
            self.users[1].id,
            response.data['subordinate_id'],
            'Successful session update should give correct session data.',
        )
        self.assertEqual(
            '2019-04-04T12:00:00+09:00',
            response.data['date'],
            'Successful session update should give correct session data.',
        )
        self.assertEqual(
            30,
            response.data['length'],
            'Successful session update should give correct session data.',
        )
        self.assertEqual(
            5,
            response.data['subordinate_rating'],
            'Successful session update should give correct session data.',
        )

    def test_update_existing_session_with_incorrect_rating(self):
        # given existing session
        session = super().createSession(self.users[0], self.users[1])
        # and login user
        super().login(self.users[1].email, 'test1234')
        # when
        payload = {'length': 30, 'subordinate_rating': 6}
        response = self.client.patch(self.path + str(session.uuid) + '/', payload)
        # then
        self.assertEqual(
            400,
            response.status_code,
            'Failed session update (using rating more than 5) should give 400 Http status.',
        )

        # when
        payload = {'length': 30, 'subordinate_rating': 0}
        response = self.client.patch(self.path + str(session.uuid) + '/', payload)
        # then
        self.assertEqual(
            400,
            response.status_code,
            'Failed session update (using rating less than 1) should give 400 Http status.',
        )

    def test_update_existing_session_subordinate_to_another_user(self):
        # given session
        session = super().createSession(self.users[0], self.users[1])
        # and login user
        super().login(self.users[0].email, 'test1234')
        # when
        payload = {
            'manager_id': self.users[0].id,
            'subordinate_id': self.users[2].id,
            'length': 30,
            'date': '2019-04-04 12:00',
        }
        self.client.patch(self.path + str(session.uuid) + '/', payload)
        self.assertNotEqual(session.subordinate_id.id, payload['subordinate_id'])

    def test_update_existing_session_manager_to_another_user(self):
        # given session
        session = super().createSession(self.users[0], self.users[1])
        # and login user
        super().login(self.users[1].email, 'test1234')
        # when
        payload = {
            'manager_id': self.users[2].id,
            'subordinate_id': self.users[1].id,
            'length': 30,
            'subordinate_rating': 5,
            'date': '2019-04-04 12:00',
        }
        self.client.patch(self.path + str(session.uuid) + '/', payload)
        self.assertNotEqual(session.manager_id.id, payload['manager_id'])

    def test_update_existing_session_rating_as_manager(self):
        # given existing session
        session = super().createSession(self.users[0], self.users[1])
        # and login user
        super().login(self.users[0].email, 'test1234')
        # when
        payload = {'length': 30, 'subordinate_rating': 5}
        response = self.client.patch(self.path + str(session.uuid) + '/', payload)
        # then
        self.assertEqual(
            403,
            response.status_code,
            'Failed session overwrite (as manager modifies rating) should give 403 Http status.',
        )

    def test_update_existing_session_date_and_length_as_manager(self):
        # given existing session
        session = super().createSession(self.users[0], self.users[1])
        # and login user
        super().login(self.users[0].email, 'test1234')
        # when
        payload = {
            'length': 30,
            'date': '2019-04-04 12:00',
            'manager_id': self.users[0].id,
            'subordinate_id': self.users[1].id,
            'uuid': session.uuid,
        }
        response = self.client.patch(self.path + str(session.uuid) + '/', payload)
        # then
        self.assertEqual(
            200, response.status_code, 'Successful session update should give 200 Http status.'
        )
        self.assertEqual(
            30,
            response.data['length'],
            'Successful session update should give correct session data.',
        )
        self.assertEqual(
            '2019-04-04T12:00:00+09:00',
            response.data['date'],
            'Successful session update should give correct session data.',
        )

    def test_succesfully_get_existing_session(self):
        # given existing sessions
        session = super().createSession(self.users[0], self.users[1])
        super().createSession(self.users[0], self.users[2])
        # and login user
        super().login(self.users[0].email, 'test1234')
        # when
        response = self.client.get(self.path + str(session.uuid) + '/')
        # then
        self.assertEqual(
            200, response.status_code, 'Successful session get should give 200 Http status.'
        )
        self.assertEqual(
            self.users[0].id,
            response.data['manager_id'],
            'Successful session get should give correct session data.',
        )
        self.assertEqual(
            self.users[1].id,
            response.data['subordinate_id'],
            'Successful session get should give correct session data.',
        )

    def test_get_session_of_other_users(self):
        # given existing sessions
        session = super().createSession(self.users[1], self.users[2])
        super().createSession(self.users[2], self.users[3])
        # and login user
        super().login(self.users[0].email, 'test1234')
        # when
        response = self.client.get(self.path + str(session.uuid) + '/')
        # then
        self.assertEqual(
            403,
            response.status_code,
            'Failed session get (belongs to other users) should give 403 Http status.',
        )

    def test_succesfully_delete_existing_session(self):
        # given existing sessions
        session = super().createSession(self.users[0], self.users[1])
        super().createSession(self.users[3], self.users[2])
        # and login user
        super().login(self.users[0].email, 'test1234')
        # when
        response = self.client.delete(self.path + str(session.uuid) + '/')
        # then
        self.assertEqual(
            204, response.status_code, 'Successful session delete should give 204 Http status.'
        )
        qs = Session.objects.filter(id=session.id)
        self.assertFalse(
            qs.exists(),
            'After successful session delete the corresponding data should no longer exist.',
        )

        # when trying to re-delete
        response = self.client.delete(self.path + str(session.uuid) + '/')
        # then
        self.assertEqual(
            404,
            response.status_code,
            'Failed session delete (due to non existence) should give 404 Http status.',
        )

    def test_delete_existing_session_of_other_users(self):
        # given existing sessions
        session = super().createSession(self.users[0], self.users[1])
        super().createSession(self.users[1], self.users[2])
        # and login user
        super().login(self.users[3].email, 'test1234')
        # when
        response = self.client.delete(self.path + str(session.uuid) + '/')
        # then
        self.assertEqual(
            403,
            response.status_code,
            'Failed session delete (belongs to other users) should give 403 Http status.',
        )

    def test_succesfully_overwrite_existing_session_as_subordinate(self):
        # given existing session
        session = super().createSession(self.users[0], self.users[1])
        # and login user
        super().login(self.users[1].email, 'test1234')
        # when
        payload = {
            'manager_id': self.users[0].id,
            'subordinate_id': self.users[1].id,
            'date': '2019-04-01 12:00',
            'length': 15,
            'subordinate_rating': 1,
        }
        response = self.client.put(self.path + str(session.uuid) + '/', payload)
        # then
        self.assertEqual(
            200, response.status_code, 'Successful session overwrite should give 200 Http status.'
        )
        self.assertEqual(
            self.users[0].id,
            response.data['manager_id'],
            'Successful session overwrite should give correct session data.',
        )
        self.assertEqual(
            self.users[1].id,
            response.data['subordinate_id'],
            'Successful session overwrite should give correct session data.',
        )
        self.assertEqual(
            '2019-04-01T12:00:00+09:00',
            response.data['date'],
            'Successful session overwrite should give correct session data.',
        )
        self.assertEqual(
            15,
            response.data['length'],
            'Successful session overwrite should give correct session data.',
        )
        self.assertEqual(
            1,
            response.data['subordinate_rating'],
            'Successful overwrite update should give correct session data.',
        )

    def test_overwrite_existing_session_with_other_users_as_manager_and_subordinate(self):
        # given existing session
        session = super().createSession(self.users[2], self.users[3])
        # and login user
        super().login(self.users[2].email, 'test1234')
        # when
        payload = {
            'manager_id': self.users[0].id,
            'subordinate_id': self.users[1].id,
            'date': '2019-04-01 12:00',
            'length': 15,
            'subordinate_rating': 1,
        }
        self.client.put(self.path + str(session.uuid) + '/', payload)
        self.assertNotEqual(session.subordinate_id.id, payload['subordinate_id'])
        self.assertNotEqual(session.manager_id.id, payload['manager_id'])

    def test_overwrite_existing_session_rating_as_manager(self):
        # given existing session
        session = self.createSession(self.users[0], self.users[1])
        # and login user
        self.login(self.users[0].email, 'test1234')
        # when
        payload = {
            'manager_id': self.users[0].id,
            'subordinate_id': self.users[2].id,
            'date': '2019-04-01 12:00',
            'length': 15,
            'subordinate_rating': 5,
        }
        response = self.client.put(self.path + str(session.uuid) + '/', payload)
        # then
        self.assertEqual(
            403,
            response.status_code,
            'Failed session overwrite (as manager modifies rating) should give 403 Http status.',
        )

    def test_overwrite_existing_session_date_and_length_as_manager(self):
        # given existing session
        session = self.createSession(self.users[0], self.users[1])
        # and login user
        self.login(self.users[0].email, 'test1234')
        # when
        payload = {
            'manager_id': self.users[0].id,
            'subordinate_id': self.users[1].id,
            'date': '2019-04-01 12:00',
            'length': 15,
        }
        response = self.client.put(self.path + str(session.uuid) + '/', payload)
        # then
        self.assertEqual(
            200, response.status_code, 'Successful session overwrite should give 200 Http status.'
        )
        self.assertEqual(
            self.users[0].id,
            response.data['manager_id'],
            'Successful session overwrite should give correct session data.',
        )
        self.assertEqual(
            self.users[1].id,
            response.data['subordinate_id'],
            'Successful session overwrite should give correct session data.',
        )
        self.assertEqual(
            '2019-04-01T12:00:00+09:00',
            response.data['date'],
            'Successful session overwrite should give correct session data.',
        )
        self.assertEqual(
            15,
            response.data['length'],
            'Successful session overwrite should give correct session data.',
        )

    def test_manager_cant_create_a_session_with_rating(self):
        self.login(self.users[1].email, 'test1234')
        self.createSession(self.users[1], self.users[0])

        payload = {
            'subordinate_id': self.users[0].id,
            'date': '2019-03-03 12:00',
            'subordinate_rating': 4,
        }

        response = self.client.post(self.path, payload)
        self.assertEqual(403, response.status_code, 'Managers cant create a session with a rating')

    def test_subordinate_can_create_a_session_with_rating(self):
        self.login(self.users[0].email, 'test1234')
        self.createSession(self.users[1], self.users[0])

        payload = {
            'manager_id': self.users[1].id,
            'date': '2019-03-03 12:00',
            'subordinate_rating': 4,
        }

        response = self.client.post(self.path, payload)
        self.assertEqual(
            201, response.status_code, 'Subordinate can create a session with a rating'
        )

    def test_succesfully_delete_existing_session_by_post(self):
        # given existing sessions
        session = super().createSession(self.users[0], self.users[1])
        super().createSession(self.users[3], self.users[2])
        # and login user
        super().login(self.users[0].email, 'test1234')
        # when
        header = {'HTTP_X_HTTP_METHOD_OVERRIDE': 'DELETE'}
        response = self.client.post(self.path + str(session.uuid) + '/', **header)
        # then
        self.assertEqual(
            204, response.status_code, 'Successful session delete should give 204 Http status.'
        )
        qs = Session.objects.filter(id=session.id)
        self.assertFalse(
            qs.exists(),
            'After successful session delete the corresponding data should no longer exist.',
        )
        # when trying to re-delete
        response = self.client.post(self.path + str(session.uuid) + '/', **header)
        # then
        self.assertEqual(
            404,
            response.status_code,
            'Failed session delete (due to non existence) should give 404 Http status.',
        )

    def test_delete_existing_session_of_other_users_by_post(self):
        # given existing sessions
        header = {'HTTP_X_HTTP_METHOD_OVERRIDE': 'DELETE'}
        session = super().createSession(self.users[0], self.users[1])
        super().createSession(self.users[1], self.users[2])
        # and login user
        super().login(self.users[3].email, 'test1234')
        # when
        response = self.client.post(self.path + str(session.uuid) + '/', **header)
        # then
        self.assertEqual(
            403,
            response.status_code,
            'Failed session delete (belongs to other users) should give 403 Http status.',
        )

    def test_get_self_session_manager(self):
        super().createSession(self.users[0], self.users[1])
        super().login(self.users[0].email, 'test1234')
        path = self.path + '?subordinate_id__uuid=' + str(self.users[0].uuid)
        response = self.client.get(path)
        self.assertEqual(400, response.status_code, 'Session with oneself is not retrievable')

    def test_get_self_session_subordinate(self):
        super().createSession(self.users[0], self.users[1])
        super().login(self.users[1].email, 'test1234')
        path = self.path + '?manager_id__uuid=' + str(self.users[1].uuid)
        response = self.client.get(path)
        self.assertEqual(400, response.status_code, 'Session with oneself is not retrievable')
