import uuid

from api.models import Company
from users.models import AuthUser, Session, Hierarchy
from .base_test import BaseTestCase
import datetime


class CommentBaseTestCase(BaseTestCase):
    users = []
    path = '/api/v1/session_memo/'

    @classmethod
    def setUpClass(self):
        super().setUpClass()
        # given existing company and users
        from_date = datetime.date.today()
        to_date  = from_date.replace(year=from_date.year+1)
        payload = {
            "name": "Demo Company Ltd",
            "from_date": from_date,
            "to_date": to_date,
            "volume": 100
        }

        self.company = Company.objects.create(enable_login_uuid=False, **payload)
        self.users.append(self.create_user('A', 'Test', self.company))
        self.users.append(self.create_user('B', 'Test', self.company))
        self.users.append(self.create_user('C', 'Test', self.company))
        self.users.append(self.create_user('D', 'Test', self.company))

        session_payload = {
            "subordinate_id": self.users[0],
            "manager_id": self.users[1],
            "date": "2019-03-03"
        }
        self.session1 = Session.objects.create(**session_payload)

        session_payload = {
            "subordinate_id": self.users[2],
            "manager_id": self.users[3],
            "date": "2019-03-03"
        }

        self.session2 = Session.objects.create(**session_payload)

    @classmethod
    def tearDownClass(self):
        AuthUser.objects.all().hard_delete()
        Company.objects.all().hard_delete()
        Session.objects.all().delete()
        super().tearDownClass()

    def test_session_owner_can_create_memo(self):
        self.login(self.users[0].email, 'test1234')
        payload = {"memo": "Memo1",
                   "session": self.session1.uuid
                   }
        response = self.client.post(self.path, data=payload)
        self.assertEqual(200, response.status_code, "Session owner can create memo")

    def test_intruder_cant_create_memo(self):
        self.login(self.users[0].email, 'test1234')
        payload = {"memo": "Memo1",
                   "session": self.session2.uuid
                   }
        response = self.client.post(self.path, data=payload)
        self.assertEqual(403, response.status_code, "Intruder not present in session cant create")

    def test_cant_create_session_with_fake_session_id(self):
        self.login(self.users[0].email, 'test1234')
        payload = {"memo": "Memo1",
                   "session": str(uuid.uuid4())
                   }
        response = self.client.post(self.path , data=payload)
        self.assertEqual(403, response.status_code, "Intruder not present in session cant create")

    def test_cant_create_memo_with_a_malformed_session_id(self):
        self.login(self.users[0].email, 'test1234')
        response = self.client.post(self.path, data={"memo": "Memo1", "session": "not-a-uuid"})
        self.assertEqual(403, response.status_code, "A malformed session id is refused, not a server error")

    def test_user_can_update_memo(self):
        self.login(self.users[0].email, 'test1234')
        payload = {"memo": "Memo1",
                   "session": self.session1.uuid
                   }
        update_memo = {"memo": "Memo2",
                   "session": self.session1.uuid
                   }
        response = self.client.post(self.path, data=payload)
        self.assertEqual(200, response.status_code, "Session owner can create memo")
        self.assertEqual(payload["memo"], response.data["memo"])
        response_update = self.client.post(self.path, data=update_memo)
        self.assertEqual(200, response_update.status_code, "Session owner can update memo")
        self.assertEqual(update_memo["memo"], response_update.data["memo"])


        self.login(self.users[0].email, 'test1234')
        payload = {"memo": "Memo1",
                   "session": self.session1.uuid
                   }
        update_memo = {"memo": "Memo2",
                   "session": self.session1.uuid
                   }
        response = self.client.post(self.path, data=payload)
        self.assertEqual(200, response.status_code, "Session owner can create memo")
        self.assertEqual(payload["memo"], response.data["memo"])
        self.login(self.users[3].email, 'test1234')
        response_update = self.client.post(self.path, data=update_memo)
        self.assertEqual(403, response_update.status_code, "Session owner can update memo")


    def test_get_session_memo(self):
        self.login(self.users[0].email, 'test1234')
        payload = {"memo": "Memo2",
                       "session": self.session1.uuid
                       }
        response = self.client.post(self.path, data=payload)
        self.assertEqual(200, response.status_code, "Session owner can create memo")
        get_response = self.client.get(self.path + str(self.session1.uuid) + "/")
        self.assertEqual(200, get_response.status_code, "Session owner can get memo")
        self.assertEqual(payload["memo"], response.data["memo"])


    def test_intruder_cant_get_session_memo(self):
        self.login(self.users[0].email, 'test1234')
        payload = {"memo": "Memo2",
                       "session": self.session1.uuid
                   }
        response = self.client.post(self.path, data=payload)
        self.assertEqual(200, response.status_code, "Session owner can create memo")
        self.login(self.users[3].email, 'test1234')
        get_response = self.client.get(self.path + str(self.session1.uuid) + "/")
        self.assertEqual(get_response.data["session"],None, "No session is returned")
        self.assertEqual(get_response.data["memo"], "", "No memo is returned")
