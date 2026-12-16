import datetime
import io
import json
import tempfile
from types import SimpleNamespace
from unittest import mock

import piexif
from django.conf import settings
from django.contrib.auth.models import Group
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db.utils import Error, IntegrityError
from django.test import RequestFactory, SimpleTestCase, override_settings
from django.utils.translation import get_language
from django_celery_beat.models import PeriodicTask
from PIL import Image
from rest_framework.exceptions import PermissionDenied, ValidationError

from api import serializers as sers
from api.models import Company, CompanyIpList
from api.tests.base_test import BaseTestCase
from api.utils import TokenGenerator
from users.models import AuthUser, Hierarchy, Session


def png_bytes(size=(40, 20), color='red'):
    buffer = io.BytesIO()
    Image.new('RGB', size, color).save(buffer, format='PNG')
    return buffer.getvalue()


def jpeg_with_orientation(orientation, size=(40, 20)):
    buffer = io.BytesIO()
    exif = piexif.dump({'0th': {piexif.ImageIFD.Orientation: orientation}})
    Image.new('RGB', size, 'blue').save(buffer, format='JPEG', exif=exif)
    buffer.seek(0)
    return Image.open(buffer)


class FakeUpload:
    def __init__(self, name='photo.png', size=10, content_type='image/png'):
        self.name = name
        self.content_type = content_type
        self._size = size

    def tell(self):
        return self._size


class ImageHelperTests(SimpleTestCase):
    def test_rotate_image_without_exif_returns_the_same_image(self):
        img = Image.new('RGB', (40, 20))
        self.assertIs(sers.rotate_image(img), img)

    def test_rotate_image_orientation_one_keeps_the_size(self):
        img = jpeg_with_orientation(1)
        self.assertEqual(sers.rotate_image(img).size, (40, 20))

    def test_rotate_image_quarter_turns_swap_width_and_height(self):
        for orientation in (5, 6, 7, 8):
            with self.subTest(orientation=orientation):
                self.assertEqual(
                    sers.rotate_image(jpeg_with_orientation(orientation)).size, (20, 40)
                )

    def test_rotate_image_flips_and_half_turns_keep_the_size(self):
        for orientation in (2, 3, 4):
            with self.subTest(orientation=orientation):
                self.assertEqual(
                    sers.rotate_image(jpeg_with_orientation(orientation)).size, (40, 20)
                )

    def test_convert_image_reads_the_file_and_marks_it_jpeg(self):
        image = sers.convert_image(io.BytesIO(png_bytes()))
        self.assertEqual(image.format, 'jpeg')
        self.assertEqual(image.size, (40, 20))

    def test_make_thumbnail_produces_a_square_of_the_requested_size(self):
        image = Image.open(io.BytesIO(png_bytes((60, 30))))
        content, name, content_type, size = sers._make_thumbnail(FakeUpload(), image, 24)

        self.assertEqual(Image.open(io.BytesIO(content.read())).size, (24, 24))
        self.assertTrue(name.endswith('.png'))
        self.assertEqual(len(name.split('.')[0]), 32)  # md5 hex digest
        self.assertEqual(content_type, 'image/png')
        self.assertEqual(size, 10)

    def test_make_thumbnail_names_files_by_their_content(self):
        first = sers._make_thumbnail(FakeUpload(), Image.open(io.BytesIO(png_bytes())), 24)
        second = sers._make_thumbnail(FakeUpload(), Image.open(io.BytesIO(png_bytes())), 24)
        other = sers._make_thumbnail(
            FakeUpload(), Image.open(io.BytesIO(png_bytes(color='green'))), 24
        )
        self.assertEqual(first[1], second[1])
        self.assertNotEqual(first[1], other[1])

    def test_make_thumbnail_rejects_files_over_five_megabytes(self):
        image = Image.open(io.BytesIO(png_bytes()))
        with self.assertRaises(Error):
            sers._make_thumbnail(FakeUpload(size=sers.FIVE_MB + 1), image, 24)

    def test_make_thumbnail_accepts_exactly_five_megabytes(self):
        image = Image.open(io.BytesIO(png_bytes()))
        sers._make_thumbnail(FakeUpload(size=sers.FIVE_MB), image, 24)

    def test_add_missing_thumbnails_fills_in_both_thumbnail_sizes(self):
        data = {'registration_photo': SimpleUploadedFile('me.png', png_bytes(), 'image/png')}

        sers._add_missing_thumbnails(data)

        big = Image.open(data['registration_photo_thumbnail1'])
        small = Image.open(data['registration_photo_thumbnail2'])
        self.assertEqual(big.size, (sers.BIG_THUMBNAIL_SIZE, sers.BIG_THUMBNAIL_SIZE))
        self.assertEqual(small.size, (sers.SMALL_THUMBNAIL_SIZE, sers.SMALL_THUMBNAIL_SIZE))
        self.assertIn('registration_photo', data)

    def test_add_missing_thumbnails_keeps_thumbnails_already_supplied(self):
        existing = object()
        data = {
            'registration_photo': SimpleUploadedFile('me.png', png_bytes(), 'image/png'),
            'registration_photo_thumbnail1': existing,
            'registration_photo_thumbnail2': existing,
        }

        sers._add_missing_thumbnails(data)

        self.assertIs(data['registration_photo_thumbnail1'], existing)
        self.assertIs(data['registration_photo_thumbnail2'], existing)


class DashboardDataSerializerTests(SimpleTestCase):
    def test_accepts_monthly_and_weekly(self):
        for scale in ('monthly', 'weekly'):
            with self.subTest(scale=scale):
                self.assertTrue(sers.DashboardDataSerializer(data={'scale': scale}).is_valid())

    def test_rejects_other_scales(self):
        serializer = sers.DashboardDataSerializer(data={'scale': 'daily'})
        self.assertFalse(serializer.is_valid())
        self.assertIn('scale', serializer.errors)

    def test_scale_is_required_and_offset_is_optional(self):
        self.assertFalse(sers.DashboardDataSerializer(data={}).is_valid())
        self.assertTrue(
            sers.DashboardDataSerializer(data={'scale': 'weekly', 'offset': '2'}).is_valid()
        )


class PasswordRulesTests(SimpleTestCase):
    def check(self, password, confirm=None):
        serializer = sers.PasswordResetConfirmSerializer()
        return serializer.validate({'password': password, 'password_confirm': confirm or password})

    def test_accepts_a_strong_password(self):
        self.assertEqual(self.check('Abcdef1!')['password'], 'Abcdef1!')

    def test_rejects_mismatched_confirmation(self):
        with self.assertRaises(ValidationError):
            self.check('Abcdef1!', 'Abcdef1?')

    def test_rejects_short_passwords(self):
        with self.assertRaises(ValidationError):
            self.check('Ab1!')

    def test_rejects_passwords_missing_most_character_kinds(self):
        for password in ('abcdefgh', 'ABCDEFGH', '12345678'):
            with self.subTest(password=password), self.assertRaises(ValidationError):
                self.check(password)


class PasswordFlowTests(BaseTestCase):
    @classmethod
    def setUpTestData(cls):
        today = datetime.date.today()
        cls.company = Company.objects.create(
            name='Acme', from_date=today, volume=10, to_date=today.replace(year=today.year + 1)
        )
        cls.user = cls.create_user('Pat', 'Reset', cls.company)

    def refreshed(self):
        self.user.refresh_from_db()
        return self.user

    def reset_payload(self, **overrides):
        payload = {
            'userid': str(self.user.uuid),
            'token': TokenGenerator().make_token(self.user),
            'password': 'Newpass1!',
            'password_confirm': 'Newpass1!',
        }
        payload.update(overrides)
        return payload

    def test_reset_confirm_sets_the_password_and_unlocks_the_account(self):
        self.user.no_login_attempt = 5
        self.user.lock_status = 'LOCKED'
        self.user.save()

        serializer = sers.PasswordResetConfirmSerializer(data=self.reset_payload())
        self.assertTrue(serializer.is_valid(), serializer.errors)
        serializer.save()

        user = self.refreshed()
        self.assertTrue(user.check_password('Newpass1!'))
        self.assertEqual(user.no_login_attempt, 0)
        self.assertEqual(user.lock_status, 'UNLOCKED')

    def test_reset_confirm_rejects_an_unknown_user(self):
        serializer = sers.PasswordResetConfirmSerializer(
            data=self.reset_payload(userid='00000000-0000-0000-0000-000000000000')
        )
        self.assertFalse(serializer.is_valid())
        self.assertIn('userid', serializer.errors)

    def test_reset_confirm_rejects_a_malformed_user_id(self):
        serializer = sers.PasswordResetConfirmSerializer(data=self.reset_payload(userid='nope'))
        self.assertFalse(serializer.is_valid())
        self.assertIn('userid', serializer.errors)

    def test_reset_confirm_rejects_an_inactive_user(self):
        other = self.create_user('Ina', 'Active', self.company)
        other.is_activated = 'not_yet_active'
        other.save()
        serializer = sers.PasswordResetConfirmSerializer(
            data={
                'userid': str(other.uuid),
                'token': 'x',
                'password': 'Newpass1!',
                'password_confirm': 'Newpass1!',
            }
        )
        self.assertFalse(serializer.is_valid())
        self.assertIn('userid', serializer.errors)

    def test_reset_confirm_rejects_a_bad_token(self):
        serializer = sers.PasswordResetConfirmSerializer(data=self.reset_payload(token='bad-token'))
        self.assertFalse(serializer.is_valid())
        self.assertIn('token', serializer.errors)

    def test_reset_confirm_rejects_a_token_after_the_password_changed(self):
        payload = self.reset_payload()
        self.user.set_password('Different1!')
        self.user.save()
        serializer = sers.PasswordResetConfirmSerializer(data=payload)
        self.assertFalse(serializer.is_valid())
        self.assertIn('token', serializer.errors)

    def test_password_change_requires_the_correct_old_password(self):
        request = SimpleNamespace(user=self.user)
        serializer = sers.PasswordChangeSerializer(
            data={
                'old_password': 'wrong',
                'password': 'Newpass1!',
                'password_confirm': 'Newpass1!',
            },
            context={'request': request},
        )
        self.assertFalse(serializer.is_valid())
        self.assertIn('old_password', serializer.errors)

    def test_password_change_updates_the_password(self):
        request = SimpleNamespace(user=self.user)
        serializer = sers.PasswordChangeSerializer(
            data={
                'old_password': 'test1234',
                'password': 'Newpass1!',
                'password_confirm': 'Newpass1!',
            },
            context={'request': request},
        )
        self.assertTrue(serializer.is_valid(), serializer.errors)
        serializer.save()
        self.assertTrue(self.refreshed().check_password('Newpass1!'))

    def test_password_change_enforces_the_same_strength_rules(self):
        request = SimpleNamespace(user=self.user)
        serializer = sers.PasswordChangeSerializer(
            data={'old_password': 'test1234', 'password': 'short', 'password_confirm': 'short'},
            context={'request': request},
        )
        self.assertFalse(serializer.is_valid())


class PasswordResetRequestTests(BaseTestCase):
    @classmethod
    def setUpTestData(cls):
        today = datetime.date.today()
        cls.company = Company.objects.create(
            name='Acme', from_date=today, volume=10, to_date=today.replace(year=today.year + 1)
        )
        cls.user = cls.create_user('Rita', 'Request', cls.company)

    def serializer(self, cls=sers.PasswordResetSerializer, **meta):
        request = RequestFactory().get('/', **meta)
        return cls(context={'request': request})

    def test_finds_the_user_regardless_of_email_case(self):
        serializer = self.serializer()
        self.assertEqual(
            serializer.validate_email(self.user.email.upper()), self.user.email.upper()
        )
        self.assertEqual(serializer.user, self.user)

    def test_rejects_an_unknown_email(self):
        with self.assertRaises(ValidationError):
            self.serializer().validate_email('nobody@example.test')

    def test_rejects_an_email_that_matches_several_users(self):
        for cls in (sers.PasswordResetSerializer, sers.UnlockPasswordResetSerializer):
            with (
                self.subTest(serializer=cls.__name__),
                mock.patch.object(
                    sers.AuthUser.objects, 'get', side_effect=AuthUser.MultipleObjectsReturned
                ),
                self.assertRaises(ValidationError),
            ):
                self.serializer(cls).validate_email('dup@example.test')

    def test_an_unexpected_lookup_error_is_not_reported_as_an_unknown_email(self):
        with (
            mock.patch.object(
                sers.AuthUser.objects, 'get', side_effect=RuntimeError('database down')
            ),
            self.assertRaises(RuntimeError),
        ):
            self.serializer().validate_email('someone@example.test')

    def test_rejects_a_user_who_is_not_active(self):
        other = self.create_user('Nia', 'Nonactive', self.company)
        other.is_activated = 'not_yet_active'
        other.save()
        with self.assertRaises(ValidationError):
            self.serializer().validate_email(other.email)

    def test_rejects_an_expired_company(self):
        company = Company.objects.create(
            name='Old',
            from_date=datetime.date(2020, 1, 1),
            volume=1,
            to_date=datetime.date(2020, 12, 31),
        )
        expired = self.create_user('Eli', 'Expired', company)
        with self.assertRaises(PermissionDenied) as ctx:
            self.serializer().validate_email(expired.email)
        self.assertIn('company_error', ctx.exception.detail)

    def test_rejects_requests_from_addresses_outside_the_company_whitelist(self):
        CompanyIpList.objects.create(company=self.company, ip_address='10.0.0.1')
        with self.assertRaises(PermissionDenied) as ctx:
            self.serializer(REMOTE_ADDR='10.0.0.2').validate_email(self.user.email)
        self.assertIn('ip_message', ctx.exception.detail)

    def test_allows_requests_from_a_whitelisted_address(self):
        CompanyIpList.objects.create(company=self.company, ip_address='10.0.0.1')
        email = self.serializer(REMOTE_ADDR='10.0.0.1').validate_email(self.user.email)
        self.assertEqual(email, self.user.email)

    def test_unlock_reset_rejects_unknown_and_inactive_users(self):
        other = self.create_user('Uma', 'Unlock', self.company)
        other.is_activated = 'not_yet_active'
        other.save()
        for email in ('nobody@example.test', other.email):
            with self.subTest(email=email), self.assertRaises(ValidationError):
                self.serializer(sers.UnlockPasswordResetSerializer).validate_email(email)

    def test_unlock_reset_accepts_an_active_user(self):
        serializer = self.serializer(sers.UnlockPasswordResetSerializer)
        self.assertEqual(serializer.validate_email(self.user.email), self.user.email)
        self.assertEqual(serializer.user, self.user)


class CheckIpTests(BaseTestCase):
    @classmethod
    def setUpTestData(cls):
        cls.company = Company.objects.create(
            name='Acme', from_date=datetime.date.today(), volume=10
        )

    def request(self, **meta):
        return RequestFactory().get('/', **meta)

    def test_allows_everyone_when_no_company_is_given(self):
        self.assertTrue(sers.check_ip(None, None, self.request()))

    def test_allows_everyone_when_the_company_has_no_whitelist(self):
        self.assertTrue(sers.check_ip(None, self.company.id, self.request(REMOTE_ADDR='9.9.9.9')))

    def test_blocks_addresses_not_on_the_whitelist(self):
        CompanyIpList.objects.create(company=self.company, ip_address='10.0.0.1')
        self.assertFalse(sers.check_ip(None, self.company.id, self.request(REMOTE_ADDR='9.9.9.9')))

    def test_allows_addresses_on_the_whitelist(self):
        CompanyIpList.objects.create(company=self.company, ip_address='10.0.0.1')
        self.assertTrue(sers.check_ip(None, self.company.id, self.request(REMOTE_ADDR='10.0.0.1')))

    def test_uses_the_first_forwarded_address_when_present(self):
        CompanyIpList.objects.create(company=self.company, ip_address='10.0.0.1')
        request = self.request(REMOTE_ADDR='9.9.9.9', HTTP_X_FORWARDED_FOR='10.0.0.1, 172.16.0.1')
        self.assertTrue(sers.check_ip(None, self.company.id, request))

    def test_matches_ipv6_however_it_is_spelled(self):
        CompanyIpList.objects.create(company=self.company, ip_address='2001:db8::1')
        for spelling in (
            '2001:DB8::1',
            '2001:db8:0:0:0:0:0:1',
            '2001:0db8:0000:0000:0000:0000:0000:0001',
        ):
            with self.subTest(spelling=spelling):
                self.assertTrue(
                    sers.check_ip(None, self.company.id, self.request(REMOTE_ADDR=spelling))
                )

    def test_whitelist_entry_can_be_spelled_long_while_the_caller_uses_short(self):
        CompanyIpList.objects.create(company=self.company, ip_address='2001:0DB8:0:0:0:0:0:1')
        self.assertTrue(
            sers.check_ip(None, self.company.id, self.request(REMOTE_ADDR='2001:db8::1'))
        )

    def test_blocks_a_different_ipv6_address(self):
        CompanyIpList.objects.create(company=self.company, ip_address='2001:db8::1')
        self.assertFalse(
            sers.check_ip(None, self.company.id, self.request(REMOTE_ADDR='2001:db8::2'))
        )

    def test_an_ipv4_mapped_ipv6_caller_matches_the_ipv4_entry(self):
        CompanyIpList.objects.create(company=self.company, ip_address='10.0.0.1')
        self.assertTrue(
            sers.check_ip(None, self.company.id, self.request(REMOTE_ADDR='::ffff:10.0.0.1'))
        )

    def test_a_forwarded_ipv6_address_with_spaces_is_matched(self):
        CompanyIpList.objects.create(company=self.company, ip_address='2001:db8::1')
        request = self.request(
            REMOTE_ADDR='9.9.9.9', HTTP_X_FORWARDED_FOR=' 2001:DB8::1 , 172.16.0.1'
        )
        self.assertTrue(sers.check_ip(None, self.company.id, request))

    def test_a_caller_with_no_address_is_blocked_when_a_whitelist_exists(self):
        CompanyIpList.objects.create(company=self.company, ip_address='10.0.0.1')
        request = RequestFactory().get('/')
        request.META.pop('REMOTE_ADDR', None)
        self.assertFalse(sers.check_ip(None, self.company.id, request))

    def test_whitelist_of_another_company_does_not_apply(self):
        other = Company.objects.create(name='Other', from_date=datetime.date.today(), volume=1)
        CompanyIpList.objects.create(company=other, ip_address='10.0.0.1')
        self.assertTrue(sers.check_ip(None, self.company.id, self.request(REMOTE_ADDR='9.9.9.9')))


class CompanyIpListSerializerTests(BaseTestCase):
    @classmethod
    def setUpTestData(cls):
        cls.company = Company.objects.create(
            name='Acme', from_date=datetime.date.today(), volume=10
        )

    def validate(self, method):
        serializer = sers.CompanyIpListSerializer(
            context={'request': SimpleNamespace(method=method)}
        )
        return serializer.validate({'company': self.company})

    def test_post_is_allowed_below_the_limit(self):
        with self.settings(IP_WHITELIST_COUNT=2):
            CompanyIpList.objects.create(company=self.company, ip_address='10.0.0.1')
            self.assertEqual(self.validate('POST'), {'company': self.company})

    def test_post_is_rejected_at_the_limit(self):
        with self.settings(IP_WHITELIST_COUNT=1):
            CompanyIpList.objects.create(company=self.company, ip_address='10.0.0.1')
            with self.assertRaises(ValidationError):
                self.validate('POST')

    def test_other_methods_are_not_limited(self):
        with self.settings(IP_WHITELIST_COUNT=1):
            CompanyIpList.objects.create(company=self.company, ip_address='10.0.0.1')
            self.assertEqual(self.validate('PUT'), {'company': self.company})


class HierarchyAndSessionTests(BaseTestCase):
    @classmethod
    def setUpTestData(cls):
        cls.company = Company.objects.create(
            name='Acme', from_date=datetime.date.today(), volume=10
        )
        cls.manager = cls.create_user('Mia', 'Manager', cls.company)
        cls.sub = cls.create_user('Sam', 'Sub', cls.company)

    def ctx(self, user, **extra):
        return {'request': SimpleNamespace(user=user), **extra}

    # RequestSerializer
    def test_a_subordinate_asking_for_a_manager_creates_a_sent_request(self):
        obj = sers.RequestSerializer(context=self.ctx(self.sub)).create({'manager': self.manager})
        self.assertEqual(
            (obj.manager, obj.subordinate, obj.requester, obj.status),
            (self.manager, self.sub, self.sub, 'sent'),
        )

    def test_a_manager_asking_for_a_subordinate_creates_a_sent_request(self):
        obj = sers.RequestSerializer(context=self.ctx(self.manager)).create(
            {'subordinate': self.sub}
        )
        self.assertEqual(
            (obj.manager, obj.subordinate, obj.requester), (self.manager, self.sub, self.manager)
        )

    def test_a_second_request_while_one_is_pending_is_rejected(self):
        serializer = sers.RequestSerializer(context=self.ctx(self.sub))
        serializer.create({'manager': self.manager})
        with self.assertRaises(ValidationError):
            serializer.create({'manager': self.manager})
        self.assertEqual(Hierarchy.objects.count(), 1)

    def test_a_pending_request_in_the_other_direction_also_blocks(self):
        sers.RequestSerializer(context=self.ctx(self.sub)).create({'manager': self.manager})
        with self.assertRaises(ValidationError):
            sers.RequestSerializer(context=self.ctx(self.manager)).create({'subordinate': self.sub})

    def test_a_request_after_approval_is_rejected(self):
        sers.RequestSerializer(context=self.ctx(self.sub)).create({'manager': self.manager})
        Hierarchy.objects.update(status='approved')
        with self.assertRaises(ValidationError):
            sers.RequestSerializer(context=self.ctx(self.sub)).create({'manager': self.manager})

    def test_a_new_request_is_allowed_after_a_rejection(self):
        sers.RequestSerializer(context=self.ctx(self.sub)).create({'manager': self.manager})
        Hierarchy.objects.update(status='rejected')
        obj = sers.RequestSerializer(context=self.ctx(self.sub)).create({'manager': self.manager})
        self.assertEqual(obj.status, 'sent')

    # DynamicSerializer
    def test_dynamic_serializer_keeps_only_the_requested_fields_writable(self):
        serializer = sers.RequestSerializer(fields=['manager'])
        self.assertFalse(serializer.fields['manager'].read_only)
        self.assertTrue(serializer.fields['subordinate'].read_only)

    # UpdateProfileStatus
    def test_status_update_accepts_approved_and_rejected(self):
        for status in ('approved', 'rejected'):
            with self.subTest(status=status):
                self.assertTrue(sers.UpdateProfileStatus(data={'status': status}).is_valid())

    def test_status_update_rejects_other_values(self):
        serializer = sers.UpdateProfileStatus(data={'status': 'sent'})
        self.assertFalse(serializer.is_valid())
        self.assertIn('status', serializer.errors)

    def test_status_update_saves_the_new_status(self):
        obj = Hierarchy.objects.create(
            manager=self.manager, subordinate=self.sub, requester=self.sub, status='sent'
        )
        serializer = sers.UpdateProfileStatus(obj, data={'status': 'approved'})
        self.assertTrue(serializer.is_valid())
        serializer.save()
        obj.refresh_from_db()
        self.assertEqual(obj.status, 'approved')

    # SessionSerializer.validate
    def test_creating_a_session_with_both_sides_is_rejected(self):
        serializer = sers.SessionSerializer(context={**self.ctx(self.sub), 'is_create': True})
        with self.assertRaises(ValidationError):
            serializer.validate({'subordinate_id': self.sub, 'manager_id': self.manager})

    def test_creating_a_session_with_neither_side_is_rejected(self):
        serializer = sers.SessionSerializer(context={**self.ctx(self.sub), 'is_create': True})
        with self.assertRaises(ValidationError):
            serializer.validate({})

    def test_creating_a_session_with_only_a_manager_makes_the_requester_the_subordinate(self):
        serializer = sers.SessionSerializer(context={**self.ctx(self.sub), 'is_create': True})
        data = serializer.validate({'manager_id': self.manager})
        self.assertEqual(data['subordinate_id'], self.sub)

    def test_creating_a_session_with_only_a_subordinate_makes_the_requester_the_manager(self):
        serializer = sers.SessionSerializer(context={**self.ctx(self.manager), 'is_create': True})
        data = serializer.validate({'subordinate_id': self.sub})
        self.assertEqual(data['manager_id'], self.manager)

    def test_validate_does_not_check_sides_when_not_creating(self):
        serializer = sers.SessionSerializer(context=self.ctx(self.sub))
        data = {'subordinate_id': self.sub, 'manager_id': self.manager}
        self.assertEqual(serializer.validate(data), data)

    # SessionUpdateSerializer.update
    def make_session(self, rating=None):
        return Session.objects.create(
            subordinate_id=self.sub,
            manager_id=self.manager,
            date='2030-01-01T10:00:00Z',
            length=30,
            subordinate_rating=rating,
        )

    def update_session(self, session, **overrides):
        data = {
            'subordinate_id': self.sub,
            'manager_id': self.manager,
            'date': datetime.datetime(2030, 2, 2, 9, 0, tzinfo=datetime.UTC),
            'length': 45,
        }
        data.update(overrides)
        request = RequestFactory().get('/')
        serializer = sers.SessionUpdateSerializer(context={'request': request})
        with mock.patch.object(sers, 'MailAdapter') as adapter:
            result = serializer.update(session, data)
        return result, adapter

    def test_session_update_saves_date_and_length(self):
        session = self.make_session()
        self.update_session(session)
        session.refresh_from_db()
        self.assertEqual(session.length, 45)
        self.assertEqual(session.date.day, 2)

    def test_a_new_rating_is_saved_and_emailed_to_the_manager(self):
        session = self.make_session()
        _, adapter = self.update_session(session, subordinate_rating=4)
        session.refresh_from_db()
        self.assertEqual(session.subordinate_rating, 4)
        adapter.return_value.send_mail.assert_called_once()
        self.assertEqual(
            adapter.return_value.send_mail.call_args.kwargs['email'], self.manager.email
        )

    def test_an_unchanged_rating_sends_no_email(self):
        session = self.make_session(rating=4)
        _, adapter = self.update_session(session, subordinate_rating=4)
        adapter.return_value.send_mail.assert_not_called()

    def test_no_rating_in_the_update_sends_no_email(self):
        session = self.make_session(rating=4)
        _, adapter = self.update_session(session)
        adapter.return_value.send_mail.assert_not_called()


class MiscSerializerTests(BaseTestCase):
    @classmethod
    def setUpTestData(cls):
        cls.company = Company.objects.create(
            name='Acme', from_date=datetime.date.today(), volume=10
        )
        cls.user = cls.create_user('Lena', 'Lang', cls.company)

    def test_language_accepts_configured_languages_only(self):
        valid = settings.LANGUAGES[0][0]
        self.assertTrue(sers.LanguageSerializer(data={'language': valid}).is_valid())
        self.assertFalse(sers.LanguageSerializer(data={'language': 'xx'}).is_valid())

    def test_language_update_saves_to_the_user(self):
        language = settings.LANGUAGES[-1][0]
        serializer = sers.LanguageSerializer(self.user, data={'language': language})
        self.assertTrue(serializer.is_valid())
        serializer.save()
        self.user.refresh_from_db()
        self.assertEqual(self.user.language, language)

    def test_company_used_licenses_counts_only_active_users(self):
        data = sers.CompanySerializer(self.company).data
        self.assertEqual(int(data['used_licenses']), 1)

        pending = self.create_user('Ned', 'Pending', self.company)
        pending.is_activated = 'not_yet_active'
        pending.save()
        self.assertEqual(int(sers.CompanySerializer(self.company).data['used_licenses']), 1)

    def test_company_used_licenses_is_zero_without_active_users(self):
        empty = Company.objects.create(name='Empty', from_date=datetime.date.today(), volume=1)
        self.assertEqual(int(sers.CompanySerializer(empty).data['used_licenses']), 0)

    def test_file_serializer_adds_only_the_groups_marked_y(self):
        serializer = sers.FileSerializer()
        serializer.assign_group({'hr_user': 'Y', 'dashboard_user': 'n'}, self.user)
        names = set(self.user.groups.values_list('name', flat=True))
        self.assertIn('hr_user', names)
        self.assertNotIn('dashboard_user', names)

    def test_file_serializer_group_flag_is_case_insensitive(self):
        sers.FileSerializer().assign_group({'dashboard_user': 'y'}, self.user)
        self.assertTrue(self.user.groups.filter(name='dashboard_user').exists())

    def test_file_serializer_fails_for_an_unknown_group(self):
        with self.assertRaises(Group.DoesNotExist):
            sers.FileSerializer().assign_group({'ghost': 'y'}, self.user)


class BulkListSerializerTests(BaseTestCase):
    @classmethod
    def setUpTestData(cls):
        today = datetime.date.today()
        cls.a = Company.objects.create(name='A', from_date=today, volume=1)
        cls.b = Company.objects.create(name='B', from_date=today, volume=1)

    def payload(self, company, **overrides):
        data = {
            'uuid': str(company.uuid),
            'name': company.name,
            'from_date': str(company.from_date),
            'volume': company.volume,
        }
        data.update(overrides)
        return data

    def serializer(self, data, instance=None):
        instance = Company.objects.all() if instance is None else instance
        return sers.CompanyBulkDeleteSerializer(instance, data=data, many=True)

    def test_rejects_data_that_is_not_a_list(self):
        serializer = self.serializer({'uuid': str(self.a.uuid)})
        self.assertFalse(serializer.is_valid())

    def test_empty_list_is_valid_by_default_and_rejected_when_disallowed(self):
        self.assertTrue(self.serializer([]).is_valid())
        strict = sers.CompanyBulkDeleteSerializer(
            Company.objects.all(), data=[], many=True, allow_empty=False
        )
        self.assertFalse(strict.is_valid())

    def test_collects_errors_per_item_and_keeps_positions(self):
        serializer = self.serializer([self.payload(self.a), self.payload(self.b, volume='many')])
        self.assertFalse(serializer.is_valid())
        self.assertEqual(serializer.errors[0], {})
        self.assertIn('volume', serializer.errors[1])

    def test_updates_every_listed_object(self):
        serializer = self.serializer(
            [self.payload(self.a, volume=7), self.payload(self.b, volume=9)]
        )
        self.assertTrue(serializer.is_valid(), serializer.errors)
        serializer.save()
        self.a.refresh_from_db()
        self.b.refresh_from_db()
        self.assertEqual((self.a.volume, self.b.volume), (7, 9))

    def test_fails_when_an_object_cannot_be_found(self):
        serializer = self.serializer([self.payload(self.a)])
        self.assertTrue(serializer.is_valid(), serializer.errors)
        missing = [{'uuid': '00000000-0000-0000-0000-000000000000', 'name': 'x', 'volume': 1}]
        with self.assertRaises(ValidationError):
            serializer.update(Company.objects.all(), missing)


class PhotoSerializerTests(BaseTestCase):
    def setUp(self):
        super().setUp()
        media = self.enterContext(tempfile.TemporaryDirectory())
        self.enterContext(override_settings(MEDIA_ROOT=media))
        self.company = Company.objects.create(
            name='Acme', from_date=datetime.date.today(), volume=10
        )
        payload = self.assign(self.temp, 'Pia', 'Photo')
        self.user = AuthUser.objects.create_user(
            is_activated='active', company=self.company, **payload
        )

    def photo(self):
        return {'registration_photo': SimpleUploadedFile('me.png', png_bytes(), 'image/png')}

    def test_create_without_a_photo_returns_nothing(self):
        self.assertIsNone(sers.AuthUserPhotoSerializer().create({}))

    def test_create_stores_the_photo_and_both_thumbnails(self):
        user = sers.AuthUserPhotoSerializer().create(self.photo())
        self.assertIsInstance(user, AuthUser)
        self.assertTrue(user.registration_photo.name)
        self.assertTrue(user.registration_photo_thumbnail1.name)
        self.assertTrue(user.registration_photo_thumbnail2.name)

    def test_create_turns_a_database_error_into_a_validation_error(self):
        # The database is the boundary here, so the failure is simulated.
        with (
            mock.patch.object(sers.AuthUser.objects, 'update_or_create', side_effect=Error('boom')),
            self.assertRaises(ValidationError) as ctx,
        ):
            sers.AuthUserPhotoSerializer().create(self.photo())
        self.assertIn('Could not save the photo', str(ctx.exception.detail[0]))

    def test_update_saves_the_photo_and_thumbnails_and_returns_the_user(self):
        result = sers.AuthUserPhotoSerializer().update(self.user, self.photo())
        self.assertIs(result, self.user)
        self.user.refresh_from_db()
        self.assertTrue(self.user.registration_photo.name)
        self.assertTrue(self.user.registration_photo_thumbnail1.name)
        self.assertTrue(self.user.registration_photo_thumbnail2.name)

    def test_update_without_a_photo_still_saves_the_other_fields(self):
        thumb = SimpleUploadedFile('t.png', png_bytes(), 'image/png')
        result = sers.AuthUserPhotoSerializer().update(
            self.user, {'registration_photo_thumbnail2': thumb}
        )
        self.assertIs(result, self.user)
        self.user.refresh_from_db()
        self.assertTrue(self.user.registration_photo_thumbnail2.name)

    def test_update_turns_a_database_error_into_a_validation_error(self):
        self.user.save = mock.Mock(side_effect=Error('boom'))
        with self.assertRaises(ValidationError):
            sers.AuthUserPhotoSerializer().update(self.user, self.photo())

    def test_the_upload_endpoint_answers_with_the_stored_photo_addresses(self):
        self.login(self.user.email, 'test1234')
        response = self.client.post('/api/v1/auth_user/photos/', self.photo(), format='multipart')
        self.assertEqual(response.status_code, 201, response.data)
        for field in (
            'registration_photo',
            'registration_photo_thumbnail1',
            'registration_photo_thumbnail2',
        ):
            with self.subTest(field=field):
                self.assertTrue(response.data[field])

    def test_the_upload_endpoint_rejects_a_request_without_a_photo(self):
        self.login(self.user.email, 'test1234')
        response = self.client.post('/api/v1/auth_user/photos/', {}, format='multipart')
        self.assertEqual(response.status_code, 400)
        self.assertIn('registration_photo', response.data)


class UserSerializerTests(BaseTestCase):
    @classmethod
    def setUpTestData(cls):
        today = datetime.date.today()
        cls.company = Company.objects.create(name='Acme', from_date=today, volume=10)
        cls.other_company = Company.objects.create(name='Other', from_date=today, volume=10)
        cls.admin = cls.make_user('Ada', 'Admin', cls.company)
        cls.user = cls.make_user('Uli', 'User', cls.company)

    @classmethod
    def make_user(cls, first_name, last_name, company):
        payload = cls.assign(cls.temp, first_name, last_name)
        return AuthUser.objects.create_user(is_activated='active', company=company, **payload)

    def ctx(self, user=None):
        return {'request': SimpleNamespace(user=user or self.admin)}

    def group_data(self, name, value):
        return {'object': Group.objects.get(name=name), 'value': value}

    # LowAuthUserSerializer
    def test_active_language_uses_the_user_language_when_it_is_configured(self):
        self.user.language = settings.LANGUAGES[0][0]
        data = sers.LowAuthUserSerializer(self.user).data
        self.assertEqual(data['active_language'], settings.LANGUAGES[0][0])

    def test_active_language_falls_back_to_the_current_language(self):
        self.user.language = 'xx'
        data = sers.LowAuthUserSerializer(self.user).data
        self.assertEqual(data['active_language'], get_language())

    def test_representation_lists_each_group_of_the_user_as_true(self):
        self.user.groups.add(Group.objects.get(name='hr_user'))
        data = sers.LowAuthUserSerializer(self.user).data
        self.assertIs(data['hr_user'], True)
        self.assertNotIn('dashboard_user', data)

    def test_update_saves_changes_and_turns_a_blank_employee_id_into_null(self):
        serializer = sers.LowAuthUserSerializer()
        serializer.update(self.user, {'department': 'Ops', 'employee_id': ''})
        self.user.refresh_from_db()
        self.assertEqual(self.user.department, 'Ops')
        self.assertIsNone(self.user.employee_id)

    def test_update_adds_thumbnails_when_a_photo_is_sent(self):
        media = self.enterContext(tempfile.TemporaryDirectory())
        self.enterContext(override_settings(MEDIA_ROOT=media))
        data = {'registration_photo': SimpleUploadedFile('me.png', png_bytes(), 'image/png')}
        sers.LowAuthUserSerializer().update(self.user, data)
        self.user.refresh_from_db()
        self.assertTrue(self.user.registration_photo_thumbnail1.name)
        self.assertTrue(self.user.registration_photo_thumbnail2.name)

    # HrAuthUserSerializer
    def test_email_check_rejects_an_address_in_use_regardless_of_case(self):
        with self.assertRaises(ValidationError):
            sers.HrAuthUserSerializer().validate_email(self.user.email.upper())

    def test_email_check_accepts_a_new_address(self):
        self.assertEqual(
            sers.HrAuthUserSerializer().validate_email('new@example.test'), 'new@example.test'
        )

    def test_email_check_is_skipped_when_updating(self):
        serializer = sers.HrAuthUserSerializer(self.user)
        self.assertEqual(serializer.validate_email(self.user.email), self.user.email)

    def test_email_check_rejects_an_address_that_matches_many_users(self):
        with (
            mock.patch.object(
                sers.AuthUser.objects, 'get', side_effect=AuthUser.MultipleObjectsReturned
            ),
            self.assertRaises(ValidationError),
        ):
            sers.HrAuthUserSerializer().validate_email('dup@example.test')

    def test_group_flags_become_the_group_and_a_value(self):
        serializer = sers.HrAuthUserSerializer()
        hr = serializer.validate_hr_user(True)
        dash = serializer.validate_dashboard_user(False)
        self.assertEqual((hr['object'].name, hr['value']), ('hr_user', True))
        self.assertEqual((dash['object'].name, dash['value']), ('dashboard_user', False))
        self.assertIs(serializer.validate_hr_user(False)['value'], False)
        self.assertIs(serializer.validate_dashboard_user(True)['value'], True)

    def test_validate_copies_the_email_into_the_username(self):
        data = sers.HrAuthUserSerializer(context=self.ctx()).validate({'email': 'x@example.test'})
        self.assertEqual(data['username'], 'x@example.test')

    def test_validate_defaults_the_company_to_the_one_of_the_requester(self):
        data = sers.HrAuthUserSerializer(context=self.ctx()).validate({})
        self.assertEqual(data['company'], self.admin.company)

    def test_validate_keeps_a_company_that_was_sent(self):
        data = sers.HrAuthUserSerializer(context=self.ctx()).validate(
            {'company': self.other_company}
        )
        self.assertEqual(data['company'], self.other_company)

    def test_validate_blocks_changing_hr_access_of_the_logged_in_account(self):
        data = {'email': self.admin.email, 'hr_user': self.group_data('hr_user', False)}
        with self.assertRaises(ValidationError):
            sers.HrAuthUserSerializer(context=self.ctx()).validate(data)

    def test_validate_blocks_changing_dashboard_access_of_the_logged_in_account(self):
        data = {
            'email': self.admin.email,
            'dashboard_user': self.group_data('dashboard_user', True),
        }
        with self.assertRaises(ValidationError):
            sers.HrAuthUserSerializer(context=self.ctx()).validate(data)

    def test_validate_allows_changing_access_of_another_account(self):
        data = {'email': self.user.email, 'hr_user': self.group_data('hr_user', True)}
        result = sers.HrAuthUserSerializer(context=self.ctx()).validate(data)
        self.assertIn('hr_user', result)

    def test_validate_adds_thumbnails_when_a_photo_is_sent(self):
        data = {'registration_photo': SimpleUploadedFile('me.png', png_bytes(), 'image/png')}
        result = sers.HrAuthUserSerializer(context=self.ctx()).validate(data)
        self.assertIn('registration_photo_thumbnail1', result)
        self.assertIn('registration_photo_thumbnail2', result)

    def test_create_makes_a_user_without_a_usable_password_and_adds_chosen_groups(self):
        data = {
            'email': 'fresh@example.test',
            'username': 'fresh@example.test',
            'company': self.company,
            'first_name': 'Fay',
            'last_name': 'Fresh',
            'hr_user': self.group_data('hr_user', True),
            'dashboard_user': self.group_data('dashboard_user', False),
        }
        user = sers.HrAuthUserSerializer().create(data)
        self.assertFalse(user.has_usable_password())
        self.assertEqual(set(user.groups.values_list('name', flat=True)), {'hr_user'})

    def test_create_reports_a_duplicate_employee_id_as_a_validation_error(self):
        with (
            mock.patch.object(
                sers.AuthUser.objects, 'create_user', side_effect=IntegrityError('duplicate')
            ),
            self.assertRaises(ValidationError) as ctx,
        ):
            sers.HrAuthUserSerializer().create({'email': 'a@example.test'})
        self.assertIn('detail', ctx.exception.detail)

    def test_create_does_not_hide_unexpected_errors(self):
        with (
            mock.patch.object(
                sers.AuthUser.objects, 'create_user', side_effect=RuntimeError('boom')
            ),
            self.assertRaises(RuntimeError),
        ):
            sers.HrAuthUserSerializer().create({'email': 'a@example.test'})

    def test_update_changes_fields_and_clears_a_blank_employee_id(self):
        sers.HrAuthUserSerializer().update(self.user, {'department': 'Ops', 'employee_id': ''})
        self.user.refresh_from_db()
        self.assertEqual(self.user.department, 'Ops')
        self.assertIsNone(self.user.employee_id)

    def test_update_grants_hr_access_and_mails_an_active_user(self):
        with mock.patch('users.tasks.MailAdapter.send_mail') as mail:
            sers.HrAuthUserSerializer().update(
                self.user, {'hr_user': self.group_data('hr_user', True)}
            )
        mail.assert_called_once()
        self.assertEqual(mail.call_args.kwargs['email'], self.user.email)
        self.assertEqual(mail.call_args.kwargs['template'], 'emails/user_hr_email.html')
        self.assertTrue(self.user.groups.filter(name='hr_user').exists())

    def test_update_grants_hr_access_without_mail_for_a_user_not_yet_active(self):
        self.user.is_activated = 'not_yet_active'
        with mock.patch('users.tasks.MailAdapter.send_mail') as mail:
            sers.HrAuthUserSerializer().update(
                self.user, {'hr_user': self.group_data('hr_user', True)}
            )
        mail.assert_not_called()
        self.assertTrue(self.user.groups.filter(name='hr_user').exists())

    def test_update_removes_hr_access_and_mails_an_active_user(self):
        self.user.groups.add(Group.objects.get(name='hr_user'))
        with mock.patch('users.tasks.MailAdapter.send_mail') as mail:
            sers.HrAuthUserSerializer().update(
                self.user, {'hr_user': self.group_data('hr_user', False)}
            )
        mail.assert_called_once()
        self.assertEqual(mail.call_args.kwargs['email'], self.user.email)
        self.assertEqual(mail.call_args.kwargs['template'], 'emails/user_hr_removed_email.html')
        self.assertFalse(self.user.groups.filter(name='hr_user').exists())

    def test_update_removes_hr_access_without_mail_for_a_user_not_yet_active(self):
        self.user.groups.add(Group.objects.get(name='hr_user'))
        self.user.is_activated = 'not_yet_active'
        with mock.patch('users.tasks.MailAdapter.send_mail') as mail:
            sers.HrAuthUserSerializer().update(
                self.user, {'hr_user': self.group_data('hr_user', False)}
            )
        mail.assert_not_called()
        self.assertFalse(self.user.groups.filter(name='hr_user').exists())

    def test_update_adds_and_removes_dashboard_access(self):
        serializer = sers.HrAuthUserSerializer()
        serializer.update(self.user, {'dashboard_user': self.group_data('dashboard_user', True)})
        self.assertTrue(self.user.groups.filter(name='dashboard_user').exists())
        serializer.update(self.user, {'dashboard_user': self.group_data('dashboard_user', False)})
        self.assertFalse(self.user.groups.filter(name='dashboard_user').exists())

    def test_update_keeps_groups_that_already_match(self):
        self.user.groups.add(Group.objects.get(name='dashboard_user'))
        with mock.patch('users.tasks.MailAdapter.send_mail') as mail:
            sers.HrAuthUserSerializer().update(
                self.user,
                {
                    'dashboard_user': self.group_data('dashboard_user', True),
                    'hr_user': self.group_data('hr_user', False),
                },
            )
        mail.assert_not_called()
        self.assertEqual(set(self.user.groups.values_list('name', flat=True)), {'dashboard_user'})

    def test_update_reports_a_duplicate_employee_id_as_a_validation_error(self):
        instance = mock.MagicMock(language='')
        instance.save.side_effect = IntegrityError('duplicate')
        with self.assertRaises(ValidationError):
            sers.HrAuthUserSerializer().update(instance, {'department': 'Ops'})

    def test_update_does_not_hide_unexpected_errors(self):
        instance = mock.MagicMock(language='')
        instance.save.side_effect = RuntimeError('boom')
        with self.assertRaises(RuntimeError):
            sers.HrAuthUserSerializer().update(instance, {'department': 'Ops'})

    def test_update_puts_the_active_language_back_after_a_failure(self):
        original = get_language()
        other = next(code for code, _name in settings.LANGUAGES if code != original)
        self.user.language = other
        self.user.save = mock.Mock(side_effect=IntegrityError('duplicate'))
        with self.assertRaises(ValidationError):
            sers.HrAuthUserSerializer().update(self.user, {'department': 'Ops'})
        self.assertEqual(get_language(), original)

    def test_create_puts_the_active_language_back_after_a_failure(self):
        original = get_language()
        other = next(code for code, _name in settings.LANGUAGES if code != original)
        user = mock.MagicMock(language=other)
        user.groups.add.side_effect = RuntimeError('boom')
        data = {'email': 'a@example.test', 'hr_user': self.group_data('hr_user', True)}
        with (
            mock.patch.object(sers.AuthUser.objects, 'create_user', return_value=user),
            self.assertRaises(RuntimeError),
        ):
            sers.HrAuthUserSerializer().create(data)
        self.assertEqual(get_language(), original)

    # AdminAuthUserSerializer
    def admin_serializer(self, instance=None):
        return sers.AdminAuthUserSerializer(instance, context=self.ctx())

    def test_admin_rejects_an_employee_id_already_used_in_the_company(self):
        self.user.employee_id = 'E1'
        self.user.save()
        with self.assertRaises(ValidationError) as ctx:
            self.admin_serializer().validate({'employee_id': 'E1', 'company': self.company})
        self.assertIn('employee_id', ctx.exception.detail)

    def test_admin_allows_the_same_employee_id_in_another_company(self):
        self.user.employee_id = 'E1'
        self.user.save()
        attrs = self.admin_serializer().validate(
            {'employee_id': 'E1', 'company': self.other_company}
        )
        self.assertEqual(attrs['employee_id'], 'E1')

    def test_admin_allows_a_user_to_keep_their_own_employee_id(self):
        self.user.employee_id = 'E1'
        self.user.save()
        attrs = self.admin_serializer(self.user).validate({'employee_id': 'E1'})
        self.assertEqual(attrs['employee_id'], 'E1')

    def test_admin_rejects_taking_the_employee_id_of_a_colleague_on_update(self):
        self.user.employee_id = 'E1'
        self.user.save()
        self.admin.employee_id = 'E2'
        self.admin.save()
        with self.assertRaises(ValidationError):
            self.admin_serializer(self.admin).validate({'employee_id': 'E1'})


class PasswordResetSaveTests(BaseTestCase):
    @classmethod
    def setUpTestData(cls):
        today = datetime.date.today()
        cls.company = Company.objects.create(
            name='Acme', from_date=today, volume=10, to_date=today.replace(year=today.year + 1)
        )
        cls.user = cls.create_user('Rita', 'Request', cls.company)

    def send(self, cls=sers.PasswordResetSerializer, bounceback='client', language='en'):
        self.user.language = language
        self.user.save()
        request = RequestFactory().post('/')
        request.data = {'bounceback_url': bounceback}
        serializer = cls(data={'email': self.user.email}, context={'request': request})
        self.assertTrue(serializer.is_valid(), serializer.errors)
        with mock.patch.object(sers, 'MailAdapter') as adapter:
            serializer.save()
        return adapter.return_value.send_mail.call_args.kwargs

    def test_reset_mail_goes_to_the_user_with_a_link_to_the_client_app(self):
        sent = self.send()
        self.assertEqual(sent['email'], self.user.email)
        self.assertEqual(sent['template'], 'emails/lost_password_email.html')
        self.assertTrue(
            sent['context']['password_reset_url'].startswith(
                settings.FRONTEND_URL + '/reset_confirm/'
            )
        )

    def test_reset_mail_links_to_the_admin_app_when_asked(self):
        sent = self.send(bounceback='admin')
        self.assertTrue(
            sent['context']['password_reset_url'].startswith(
                settings.HR_ADMIN_URL + '/reset_confirm/'
            )
        )

    def test_reset_link_carries_the_language_of_the_user(self):
        sent = self.send(language='en')
        self.assertTrue(sent['context']['password_reset_url'].endswith('?language=en'))

    def test_reset_link_has_no_language_when_the_user_has_none(self):
        sent = self.send(language='')
        self.assertNotIn('language=', sent['context']['password_reset_url'])

    def test_reset_replaces_the_old_password(self):
        self.send()
        self.user.refresh_from_db()
        self.assertFalse(self.user.check_password('test1234'))

    def test_unlock_mail_links_to_the_admin_app_when_asked(self):
        sent = self.send(sers.UnlockPasswordResetSerializer, bounceback='admin')
        self.assertEqual(sent['template'], 'emails/password_reset_email.html')
        self.assertTrue(
            sent['context']['password_reset_url'].startswith(
                settings.HR_ADMIN_URL + '/reset_confirm/'
            )
        )

    def test_unlock_mail_links_to_the_client_app_by_default(self):
        sent = self.send(sers.UnlockPasswordResetSerializer, language='')
        self.assertTrue(
            sent['context']['password_reset_url'].startswith(
                settings.FRONTEND_URL + '/reset_confirm/'
            )
        )


class ProfileAndSessionExtraTests(BaseTestCase):
    @classmethod
    def setUpTestData(cls):
        cls.company = Company.objects.create(
            name='Acme', from_date=datetime.date.today(), volume=10
        )
        cls.manager = cls.create_user('Mia', 'Manager', cls.company)
        cls.sub = cls.create_user('Sam', 'Sub', cls.company)

    def link(self, status='sent', requester=None):
        return Hierarchy.objects.create(
            manager=self.manager,
            subordinate=self.sub,
            status=status,
            requester=requester or self.sub,
        )

    def test_language_serializer_passes_the_value_through(self):
        self.assertEqual(sers.LanguageSerializer().validated_language('ja'), 'ja')

    def test_status_and_requester_are_read_for_a_subordinate_listing(self):
        self.link(status='approved', requester=self.manager)
        context = {'role': 'subordinate', 'request': SimpleNamespace(user=self.manager)}
        serializer = sers.ManagerSubProfileSerializer(context=context)
        self.assertEqual(serializer.get_status(self.sub), 'approved')
        self.assertEqual(serializer.get_requester_id(self.sub), self.manager.pk)

    def test_status_and_requester_are_read_for_a_manager_listing(self):
        self.link(status='sent', requester=self.sub)
        context = {'role': 'manager', 'request': SimpleNamespace(user=self.sub)}
        serializer = sers.ManagerSubProfileSerializer(context=context)
        self.assertEqual(serializer.get_status(self.manager), 'sent')
        self.assertEqual(serializer.get_requester_id(self.manager), self.sub.pk)

    def test_rejected_links_are_ignored_when_reading_status(self):
        self.link(status='rejected')
        context = {'role': 'subordinate', 'request': SimpleNamespace(user=self.manager)}
        with self.assertRaises(Hierarchy.DoesNotExist):
            sers.ManagerSubProfileSerializer(context=context).get_status(self.sub)

    def test_session_update_works_for_a_manager_with_a_configured_language(self):
        self.manager.language = settings.LANGUAGES[0][0]
        session = Session.objects.create(
            subordinate_id=self.sub, manager_id=self.manager, date='2030-01-01T10:00:00Z', length=30
        )
        data = {
            'subordinate_id': self.sub,
            'manager_id': self.manager,
            'subordinate_rating': 3,
            'date': datetime.datetime(2030, 2, 2, 9, 0, tzinfo=datetime.UTC),
            'length': 45,
        }
        serializer = sers.SessionUpdateSerializer(context={'request': RequestFactory().get('/')})
        with mock.patch.object(sers, 'MailAdapter') as adapter:
            serializer.update(session, data)
        adapter.return_value.send_mail.assert_called_once()
        self.assertEqual(
            adapter.return_value.send_mail.call_args.kwargs['email'], self.manager.email
        )
        session.refresh_from_db()
        self.assertEqual((session.subordinate_rating, session.length), (3, 45))


class TaskBulkSerializerTests(BaseTestCase):
    @classmethod
    def setUpTestData(cls):
        today = datetime.date.today()
        cls.company = Company.objects.create(
            name='Acme', from_date=today, volume=10, to_date=today.replace(year=today.year + 1)
        )
        cls.admin = cls.make_user('Ada', 'Admin', cls.company)
        cls.pending = cls.make_user('Pia', 'Pending', cls.company)
        cls.pending.is_activated = 'not_yet_active'
        cls.pending.save()

    @classmethod
    def make_user(cls, first_name, last_name, company):
        payload = cls.assign(cls.temp, first_name, last_name)
        return AuthUser.objects.create_user(is_activated='active', company=company, **payload)

    def serializer(self, **context):
        return sers.UserActivationSerializer(many=True, context=context)

    def item(self, user, status='active'):
        return {'uuid': user.uuid, 'is_activated': status}

    def test_blank_items_are_dropped_before_updating(self):
        serializer = self.serializer(
            activation_date=datetime.datetime(2031, 1, 2, 3, 4, tzinfo=datetime.UTC)
        )
        result = serializer.update(AuthUser.objects.all(), [{}, self.item(self.pending)])
        self.assertIn('user_response', result)
        self.pending.refresh_from_db()
        self.assertEqual(self.pending.is_activated, 'active')

    def test_an_empty_identifier_is_rejected(self):
        with self.assertRaises(ValidationError):
            self.serializer().update(
                AuthUser.objects.all(), [{'uuid': '', 'is_activated': 'active'}]
            )

    def test_a_listed_user_that_does_not_exist_is_reported(self):
        ghost = {'uuid': '00000000-0000-0000-0000-000000000000', 'is_activated': 'active'}
        with self.assertRaises(ValidationError) as ctx:
            self.serializer().update(AuthUser.objects.all(), [self.item(self.pending), ghost])
        self.assertIn('details', ctx.exception.detail)

    def test_asking_only_for_unknown_users_is_a_validation_error_not_a_crash(self):
        ghost = {'uuid': '00000000-0000-0000-0000-000000000000', 'is_activated': 'active'}
        with self.assertRaises(ValidationError) as ctx:
            self.serializer().update(AuthUser.objects.all(), [ghost])
        self.assertIn('details', ctx.exception.detail)

    def test_a_list_left_empty_after_dropping_blank_items_changes_nobody(self):
        with mock.patch('users.tasks.MailAdapter.send_mail') as mail:
            result = self.serializer().update(AuthUser.objects.all(), [{}])
        self.assertIn('user_response', result)
        mail.assert_not_called()
        self.pending.refresh_from_db()
        self.assertEqual(self.pending.is_activated, 'not_yet_active')

    def test_a_scheduled_activation_runs_now_and_schedules_the_emails(self):
        when = datetime.datetime(2031, 1, 2, 3, 4, tzinfo=datetime.UTC)
        serializer = self.serializer(activation_date=when)
        result = serializer.update(AuthUser.objects.all(), [self.item(self.pending)])
        self.assertIn('user_response', result)
        self.assertEqual(result['email_response'], 'Email scheduled for sending')
        self.pending.refresh_from_db()
        self.assertEqual(self.pending.is_activated, 'active')
        scheduled = PeriodicTask.objects.get(task='users.tasks.send_emails')
        self.assertTrue(scheduled.one_off)
        self.assertEqual(scheduled.crontab.hour, '3')
        self.assertEqual(scheduled.crontab.minute, '4')
        self.assertEqual(scheduled.expires, when + datetime.timedelta(days=30))
        previous = json.loads(scheduled.args)[0][str(self.pending.uuid)]['previous_is_activated']
        self.assertEqual(previous, 'not_yet_active')

    def test_scheduling_the_same_time_twice_does_not_report_a_second_email(self):
        when = datetime.datetime(2031, 1, 2, 3, 4, tzinfo=datetime.UTC)
        self.serializer(activation_date=when).update(
            AuthUser.objects.all(), [self.item(self.pending)]
        )
        again = self.serializer(activation_date=when).update(
            AuthUser.objects.all(), [self.item(self.pending)]
        )
        self.assertNotIn('email_response', again)
        self.assertEqual(PeriodicTask.objects.filter(task='users.tasks.send_emails').count(), 1)

    def test_a_user_cannot_change_their_own_activation(self):
        request = SimpleNamespace(user=self.admin)
        serializer = sers.UserActivationSerializer(context={'request': request})
        self.assertEqual(
            serializer.validate({'uuid': self.admin.uuid, 'is_activated': 'active'}), {}
        )

    def test_another_users_activation_passes_validation_unchanged(self):
        request = SimpleNamespace(user=self.admin)
        serializer = sers.UserActivationSerializer(context={'request': request})
        data = {'uuid': self.pending.uuid, 'is_activated': 'active'}
        self.assertEqual(serializer.validate(data), data)


class BulkListSerializerExtraTests(BaseTestCase):
    def test_update_rejects_an_empty_identifier(self):
        serializer = sers.CompanyBulkDeleteSerializer(many=True)
        with self.assertRaises(ValidationError):
            serializer.update(Company.objects.all(), [{'uuid': '', 'name': 'x'}])
