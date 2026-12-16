import os

from django.core.files.uploadedfile import SimpleUploadedFile

from api.models import Company
from users.models import AuthUser

from .base_test import BaseTestCase


class AuthUserTest(BaseTestCase):
    this_dir = None
    aws_png = None
    image = None
    payload = None
    user = None

    def setUp(self):
        self.this_dir = os.path.dirname(os.path.abspath(__file__))
        self.aws_png = os.path.join(self.this_dir, 'aws.png')
        with open(self.aws_png, 'rb') as png:
            self.image = SimpleUploadedFile(
                name='test_image.jpg', content=png.read(), content_type='image/png'
            )
        self.payload = {
            'email': 'test@example.test',
            'password': 'test1234',
            'registration_photo': self.image,
        }
        self.company = Company.objects.create(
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
            username='test@example.test',
            is_activated='active',
            company=self.company,
            **self.payload,
        )
        super().login(self.user.email, 'test1234')

    def tearDown(self):
        AuthUser.objects.all().hard_delete()

    def test_successful_create(self):
        self.image.seek(0)
        path = '/api/v1/auth_user/photos/'
        response = self.client.post(path, {'registration_photo': self.image})
        self.assertEqual(
            201,
            response.status_code,
            f'Successful user create should give 201 Http status: {response.data}',
        )

        new_user = AuthUser.objects.get(email='test@example.test')
        self.assertIsNotNone(new_user.registration_photo)
