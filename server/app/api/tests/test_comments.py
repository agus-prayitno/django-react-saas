import datetime
from unittest.mock import patch

from django.test import SimpleTestCase

from api.models import Company
from interaction.models import SessionComment
from users.models import AuthUser, Session

from .base_test import BaseTestCase


class SchemaCompatibilityTestCase(SimpleTestCase):
    def test_comment_object_pk_remains_an_unindexed_text_field(self):
        # covers: AC-3
        field = SessionComment._meta.get_field('object_pk')

        self.assertEqual(field.get_internal_type(), 'CharField')
        self.assertFalse(field.db_index)

    def test_comment_is_removed_remains_unindexed(self):
        # covers: AC-3
        field = SessionComment._meta.get_field('is_removed')

        self.assertEqual(field.get_internal_type(), 'BooleanField')
        self.assertFalse(field.db_index)

    def test_historical_company_date_remains_unindexed(self):
        # covers: AC-3
        field = Company.history.model._meta.get_field('history_date')

        self.assertFalse(field.db_index)


class CommentBaseTestCase(BaseTestCase):
    users = []
    path = '/api/v1/comment/'
    path_mul = '/api/v1/comments/'
    today = datetime.date.today()

    @classmethod
    def setUpClass(self):
        super().setUpClass()
        # given existing company and users
        from_date = self.today
        to_date = from_date.replace(year=from_date.year + 1)
        payload = {
            'name': 'Demo Company Ltd',
            'from_date': from_date,
            'to_date': to_date,
            'volume': 100,
        }

        self.company = Company.objects.create(enable_login_uuid=False, **payload)
        self.users.append(self.create_user('A', 'Test', self.company))
        self.users.append(self.create_user('B', 'Test', self.company))
        self.users.append(self.create_user('C', 'Test', self.company))
        self.users.append(self.create_user('D', 'Test', self.company))

        session_payload = {
            'subordinate_id': self.users[0],
            'manager_id': self.users[1],
            'date': '2019-03-03',
        }
        self.session1 = Session.objects.create(**session_payload)

        session_payload = {
            'subordinate_id': self.users[2],
            'manager_id': self.users[3],
            'date': '2019-03-03',
        }

        self.session2 = Session.objects.create(**session_payload)

    @classmethod
    def tearDownClass(self):
        AuthUser.objects.all().hard_delete()
        Company.objects.all().hard_delete()
        Session.objects.all().delete()
        super().tearDownClass()

    def test_user_can_see_comments_on_own_sessions(self):
        self.login(self.users[0].email, 'test1234')
        response = self.client.get(self.path_mul + str(self.session1.uuid) + '/')
        self.assertEqual(
            200, response.status_code, 'User has access to a session that he is apart of '
        )

    def test_user_cant_see_comments_on_other_sessions(self):
        self.login(self.users[0].email, 'test1234')
        response = self.client.get(self.path_mul + str(self.session2.uuid) + '/')
        self.assertEqual(403, response.status_code, 'User cant view other sessions ')

    def test_user_can_create_a_comment(self):
        self.login(self.users[0].email, 'test1234')
        payload = {'comment': 'Test Comment', 'session': self.session1.uuid}

        with patch(
            'interaction.serializers.send_session_comment_notification_mail.apply_async'
        ) as mail_sender:
            response = self.client.post(self.path, data=payload)
            self.assertEqual(201, response.status_code, 'User can create a comment')
            mail_sender.assert_called_once_with(
                [self.users[0].id, self.users[1].id, self.session1.uuid, payload['comment']]
            )

    def test_user_can_create_a_comment_with_tags(self):
        self.login(self.users[0].email, 'test1234')
        payload = {
            'comment': 'Test Comment',
            'session': self.session1.uuid,
            'tags': '["Test0","Test1"]',
        }

        with patch(
            'interaction.serializers.send_session_comment_notification_mail.apply_async'
        ) as mail_sender:
            response = self.client.post(self.path, data=payload)
            self.assertEqual(201, response.status_code, 'User can create a comment')
            self.assertTrue('Test1' in response.data['tags'])
            self.assertTrue('Test0' in response.data['tags'])
            mail_sender.assert_called_once_with(
                [self.users[0].id, self.users[1].id, self.session1.uuid, payload['comment']]
            )

    def test_user_can_get_a_comment(self):
        self.login(self.users[0].email, 'test1234')
        payload = {
            'comment': 'Test Comment',
            'session': self.session1.uuid,
            'tags': '["Test0","Test1"]',
        }

        with patch(
            'interaction.serializers.send_session_comment_notification_mail.apply_async'
        ) as mail_sender:
            create_response = self.client.post(self.path, data=payload)
            response = self.client.get(self.path + str(create_response.data['uuid']) + '/')
            self.assertEqual(200, response.status_code, 'User can get a comment')
            mail_sender.assert_called_once_with(
                [self.users[0].id, self.users[1].id, self.session1.uuid, payload['comment']]
            )

    def test_user_can_create_a_reply(self):
        self.login(self.users[0].email, 'test1234')
        payload = {
            'comment': 'Test Comment',
            'session': self.session1.uuid,
            'tags': '["Test0","Test1"]',
        }

        response = self.client.post(self.path, data=payload)
        self.assertEqual(201, response.status_code, 'User can create a comment')

        payload = {
            'comment': 'Test Comment Reply',
            'session': self.session1.uuid,
            'tags': '["Test0","Test1"]',
            'parent': response.data['uuid'],
        }

        with patch(
            'interaction.serializers.send_session_comment_notification_mail.apply_async'
        ) as mail_sender:
            create_response = self.client.post(self.path, data=payload)
            self.assertEqual(201, create_response.status_code, 'User can create a reply')
            self.assertEqual(
                payload['parent'], str(create_response.data['parent']), 'User has a parent'
            )
            mail_sender.assert_called_once_with(
                [self.users[0].id, self.users[1].id, self.session1.uuid, payload['comment']]
            )

            response = self.client.get(self.path + str(create_response.data['parent']) + '/')
            self.assertEqual(200, response.status_code, 'User can get a comment')
            self.assertTrue(
                create_response.data in response.data['children'], 'The reply is in the comment'
            )

    def test_user_cant_create_a_comment_to_a_different_session(self):
        self.login(self.users[0].email, 'test1234')
        payload = {'comment': 'Test Comment', 'session': self.session2.uuid}

        with patch(
            'interaction.serializers.send_session_comment_notification_mail.apply_async'
        ) as mail_sender:
            response = self.client.post(self.path, data=payload)
            self.assertEqual(
                403,
                response.status_code,
                'User can create a comment to a session he does not belong',
            )
            mail_sender.assert_not_called()

    def test_user_cant_create_a_reply_to_a_different_session(self):
        self.login(self.users[0].email, 'test1234')
        payload = {
            'comment': 'Test Comment',
            'session': self.session1.uuid,
            'tags': '["Test0","Test1"]',
        }

        with patch(
            'interaction.serializers.send_session_comment_notification_mail.apply_async'
        ) as mail_sender:
            response = self.client.post(self.path, data=payload)
            self.assertEqual(201, response.status_code, 'User can create a comment')
            mail_sender.assert_called_once_with(
                [self.users[0].id, self.users[1].id, self.session1.uuid, payload['comment']]
            )

        payload = {
            'comment': 'Test Comment Reply',
            'session': self.session2.uuid,
            'tags': '["Test0","Test1"]',
            'parent': response.data['uuid'],
        }

        with patch(
            'interaction.serializers.send_session_comment_notification_mail.apply_async'
        ) as mail_sender:
            create_response = self.client.post(self.path, data=payload)
            self.assertEqual(403, create_response.status_code, 'User can create a reply')
            mail_sender.assert_not_called()

    def test_user_can_update_a_comment(self):
        self.login(self.users[0].email, 'test1234')
        payload = {
            'comment': 'Test Comment',
            'session': self.session1.uuid,
            'tags': '["Test0","Test1"]',
        }
        create_response = self.client.post(self.path, data=payload)
        payload = {
            'comment': 'Update Test Comment',
            'tags': '["Update1"]',
            'parent': str(create_response.data['uuid']),
            'session': self.session2.uuid,
        }

        with patch(
            'interaction.serializers.send_session_comment_notification_mail.apply_async'
        ) as mail_sender:
            update_response = self.client.patch(
                self.path + str(create_response.data['uuid']) + '/', data=payload
            )
            self.assertIsNone(update_response.data['parent'], 'Parent should not be updated')
            self.assertNotEqual(update_response.data['session'], str(self.session2.uuid))
            self.assertEqual(update_response.data['tags'], ['Update1'], 'Tags have been updated')
            self.assertEqual(
                update_response.data['comment'], payload['comment'], 'Comment has been updated'
            )
            # Email should not be sent when comment is updated
            mail_sender.assert_not_called()

    def test_user_cant_update_a_stranger_comment(self):
        self.login(self.users[0].email, 'test1234')
        payload = {
            'comment': 'Test Comment',
            'session': self.session1.uuid,
            'tags': '["Test0","Test1"]',
        }
        create_response = self.client.post(self.path, data=payload)
        self.login(self.users[1].email, 'test1234')
        payload = {
            'comment': 'Update Test Comment',
            'tags': '["Update1"]',
            'parent': str(create_response.data['uuid']),
            'session': self.session2.uuid,
        }

        with patch(
            'interaction.serializers.send_session_comment_notification_mail.apply_async'
        ) as mail_sender:
            update_response = self.client.patch(
                self.path + str(create_response.data['uuid']) + '/', data=payload
            )
            self.assertEqual(
                403, update_response.status_code, 'Comment cant be updated by stranger'
            )
            mail_sender.assert_not_called()

    def test_user_can_delete_a_comment(self):
        self.login(self.users[0].email, 'test1234')
        payload = {
            'comment': 'Test Comment',
            'session': self.session1.uuid,
            'tags': '["Test0","Test1"]',
        }
        create_response = self.client.post(self.path, data=payload)

        with patch(
            'interaction.serializers.send_session_comment_notification_mail.apply_async'
        ) as mail_sender:
            update_response = self.client.delete(
                self.path + str(create_response.data['uuid']) + '/', data=payload
            )
            self.assertEqual(204, update_response.status_code, 'Comment was delete')
            # Email should not be sent when comment is deleted
            mail_sender.assert_not_called()

        get_response = self.client.get(self.path + str(create_response.data['uuid']) + '/')
        self.assertEqual(404, get_response.status_code, "Can't get deleted comment")

    def test_stranger_cant_delete_a_comment(self):
        self.login(self.users[0].email, 'test1234')
        payload = {
            'comment': 'Test Comment',
            'session': self.session1.uuid,
            'tags': '["Test0","Test1"]',
        }
        create_response = self.client.post(self.path, data=payload)
        self.login(self.users[1].email, 'test1234')

        with patch(
            'interaction.serializers.send_session_comment_notification_mail.apply_async'
        ) as mail_sender:
            update_response = self.client.delete(
                self.path + str(create_response.data['uuid']) + '/', data=payload
            )
            self.assertEqual(403, update_response.status_code, 'Stranger cant delete a comment')
            mail_sender.assert_not_called()
