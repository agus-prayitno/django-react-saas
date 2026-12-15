import datetime
import io
from types import SimpleNamespace
from unittest import mock

import piexif
from django.conf import settings
from django.contrib.auth.models import Group
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db.utils import Error
from django.test import RequestFactory, SimpleTestCase
from PIL import Image
from rest_framework.exceptions import PermissionDenied, ValidationError

from api import serializers as sers
from api.models import Company, CompanyIpList
from api.tests.base_test import BaseTestCase
from api.utils import TokenGenerator, user_pk_to_url_str
from users.models import Hierarchy, Session, USER_STATUS_ACTIVE


def png_bytes(size=(40, 20), color="red"):
    buffer = io.BytesIO()
    Image.new("RGB", size, color).save(buffer, format="PNG")
    return buffer.getvalue()


def jpeg_with_orientation(orientation, size=(40, 20)):
    buffer = io.BytesIO()
    exif = piexif.dump({"0th": {piexif.ImageIFD.Orientation: orientation}})
    Image.new("RGB", size, "blue").save(buffer, format="JPEG", exif=exif)
    buffer.seek(0)
    return Image.open(buffer)


class FakeUpload:
    def __init__(self, name="photo.png", size=10, content_type="image/png"):
        self.name = name
        self.content_type = content_type
        self._size = size

    def tell(self):
        return self._size


class ImageHelperTests(SimpleTestCase):
    def test_rotate_image_without_exif_returns_the_same_image(self):
        img = Image.new("RGB", (40, 20))
        self.assertIs(sers.rotate_image(img), img)

    def test_rotate_image_orientation_one_keeps_the_size(self):
        img = jpeg_with_orientation(1)
        self.assertEqual(sers.rotate_image(img).size, (40, 20))

    def test_rotate_image_quarter_turns_swap_width_and_height(self):
        for orientation in (5, 6, 7, 8):
            with self.subTest(orientation=orientation):
                self.assertEqual(sers.rotate_image(jpeg_with_orientation(orientation)).size, (20, 40))

    def test_rotate_image_flips_and_half_turns_keep_the_size(self):
        for orientation in (2, 3, 4):
            with self.subTest(orientation=orientation):
                self.assertEqual(sers.rotate_image(jpeg_with_orientation(orientation)).size, (40, 20))

    def test_convert_image_reads_the_file_and_marks_it_jpeg(self):
        image = sers.convert_image(io.BytesIO(png_bytes()))
        self.assertEqual(image.format, "jpeg")
        self.assertEqual(image.size, (40, 20))

    def test_make_thumbnail_produces_a_square_of_the_requested_size(self):
        image = Image.open(io.BytesIO(png_bytes((60, 30))))
        content, name, content_type, size = sers._make_thumbnail(FakeUpload(), image, 24)

        self.assertEqual(Image.open(io.BytesIO(content.read())).size, (24, 24))
        self.assertTrue(name.endswith(".png"))
        self.assertEqual(len(name.split(".")[0]), 32)  # md5 hex digest
        self.assertEqual(content_type, "image/png")
        self.assertEqual(size, 10)

    def test_make_thumbnail_names_files_by_their_content(self):
        first = sers._make_thumbnail(FakeUpload(), Image.open(io.BytesIO(png_bytes())), 24)
        second = sers._make_thumbnail(FakeUpload(), Image.open(io.BytesIO(png_bytes())), 24)
        other = sers._make_thumbnail(FakeUpload(), Image.open(io.BytesIO(png_bytes(color="green"))), 24)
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
        data = {"registration_photo": SimpleUploadedFile("me.png", png_bytes(), "image/png")}

        sers._add_missing_thumbnails(data)

        big = Image.open(data["registration_photo_thumbnail1"])
        small = Image.open(data["registration_photo_thumbnail2"])
        self.assertEqual(big.size, (sers.BIG_THUMBNAIL_SIZE, sers.BIG_THUMBNAIL_SIZE))
        self.assertEqual(small.size, (sers.SMALL_THUMBNAIL_SIZE, sers.SMALL_THUMBNAIL_SIZE))
        self.assertIn("registration_photo", data)

    def test_add_missing_thumbnails_keeps_thumbnails_already_supplied(self):
        existing = object()
        data = {
            "registration_photo": SimpleUploadedFile("me.png", png_bytes(), "image/png"),
            "registration_photo_thumbnail1": existing,
            "registration_photo_thumbnail2": existing,
        }

        sers._add_missing_thumbnails(data)

        self.assertIs(data["registration_photo_thumbnail1"], existing)
        self.assertIs(data["registration_photo_thumbnail2"], existing)


class DashboardDataSerializerTests(SimpleTestCase):
    def test_accepts_monthly_and_weekly(self):
        for scale in ("monthly", "weekly"):
            with self.subTest(scale=scale):
                self.assertTrue(sers.DashboardDataSerializer(data={"scale": scale}).is_valid())

    def test_rejects_other_scales(self):
        serializer = sers.DashboardDataSerializer(data={"scale": "daily"})
        self.assertFalse(serializer.is_valid())
        self.assertIn("scale", serializer.errors)

    def test_scale_is_required_and_offset_is_optional(self):
        self.assertFalse(sers.DashboardDataSerializer(data={}).is_valid())
        self.assertTrue(sers.DashboardDataSerializer(data={"scale": "weekly", "offset": "2"}).is_valid())


class PasswordRulesTests(SimpleTestCase):
    def check(self, password, confirm=None):
        serializer = sers.PasswordResetConfirmSerializer()
        return serializer.validate({"password": password, "password_confirm": confirm or password})

    def test_accepts_a_strong_password(self):
        self.assertEqual(self.check("Abcdef1!")["password"], "Abcdef1!")

    def test_rejects_mismatched_confirmation(self):
        with self.assertRaises(ValidationError):
            self.check("Abcdef1!", "Abcdef1?")

    def test_rejects_short_passwords(self):
        with self.assertRaises(ValidationError):
            self.check("Ab1!")

    def test_rejects_passwords_missing_most_character_kinds(self):
        for password in ("abcdefgh", "ABCDEFGH", "12345678"):
            with self.subTest(password=password):
                with self.assertRaises(ValidationError):
                    self.check(password)


class PasswordFlowTests(BaseTestCase):
    @classmethod
    def setUpTestData(cls):
        today = datetime.date.today()
        cls.company = Company.objects.create(name="Acme", from_date=today, volume=10,
                                             to_date=today.replace(year=today.year + 1))
        cls.user = cls.create_user("Pat", "Reset", cls.company)

    def refreshed(self):
        self.user.refresh_from_db()
        return self.user

    def reset_payload(self, **overrides):
        payload = {
            "userid": str(self.user.uuid),
            "token": TokenGenerator().make_token(self.user),
            "password": "Newpass1!",
            "password_confirm": "Newpass1!",
        }
        payload.update(overrides)
        return payload

    def test_reset_confirm_sets_the_password_and_unlocks_the_account(self):
        self.user.no_login_attempt = 5
        self.user.lock_status = "LOCKED"
        self.user.save()

        serializer = sers.PasswordResetConfirmSerializer(data=self.reset_payload())
        self.assertTrue(serializer.is_valid(), serializer.errors)
        serializer.save()

        user = self.refreshed()
        self.assertTrue(user.check_password("Newpass1!"))
        self.assertEqual(user.no_login_attempt, 0)
        self.assertEqual(user.lock_status, "UNLOCKED")

    def test_reset_confirm_rejects_an_unknown_user(self):
        serializer = sers.PasswordResetConfirmSerializer(
            data=self.reset_payload(userid="00000000-0000-0000-0000-000000000000"))
        self.assertFalse(serializer.is_valid())
        self.assertIn("userid", serializer.errors)

    def test_reset_confirm_rejects_a_malformed_user_id(self):
        serializer = sers.PasswordResetConfirmSerializer(data=self.reset_payload(userid="nope"))
        self.assertFalse(serializer.is_valid())
        self.assertIn("userid", serializer.errors)

    def test_reset_confirm_rejects_an_inactive_user(self):
        other = self.create_user("Ina", "Active", self.company)
        other.is_activated = "not_yet_active"
        other.save()
        serializer = sers.PasswordResetConfirmSerializer(data={
            "userid": str(other.uuid), "token": "x", "password": "Newpass1!", "password_confirm": "Newpass1!"})
        self.assertFalse(serializer.is_valid())
        self.assertIn("userid", serializer.errors)

    def test_reset_confirm_rejects_a_bad_token(self):
        serializer = sers.PasswordResetConfirmSerializer(data=self.reset_payload(token="bad-token"))
        self.assertFalse(serializer.is_valid())
        self.assertIn("token", serializer.errors)

    def test_reset_confirm_rejects_a_token_after_the_password_changed(self):
        payload = self.reset_payload()
        self.user.set_password("Different1!")
        self.user.save()
        serializer = sers.PasswordResetConfirmSerializer(data=payload)
        self.assertFalse(serializer.is_valid())
        self.assertIn("token", serializer.errors)

    def test_password_change_requires_the_correct_old_password(self):
        request = SimpleNamespace(user=self.user)
        serializer = sers.PasswordChangeSerializer(
            data={"old_password": "wrong", "password": "Newpass1!", "password_confirm": "Newpass1!"},
            context={"request": request})
        self.assertFalse(serializer.is_valid())
        self.assertIn("old_password", serializer.errors)

    def test_password_change_updates_the_password(self):
        request = SimpleNamespace(user=self.user)
        serializer = sers.PasswordChangeSerializer(
            data={"old_password": "test1234", "password": "Newpass1!", "password_confirm": "Newpass1!"},
            context={"request": request})
        self.assertTrue(serializer.is_valid(), serializer.errors)
        serializer.save()
        self.assertTrue(self.refreshed().check_password("Newpass1!"))

    def test_password_change_enforces_the_same_strength_rules(self):
        request = SimpleNamespace(user=self.user)
        serializer = sers.PasswordChangeSerializer(
            data={"old_password": "test1234", "password": "short", "password_confirm": "short"},
            context={"request": request})
        self.assertFalse(serializer.is_valid())


class PasswordResetRequestTests(BaseTestCase):
    @classmethod
    def setUpTestData(cls):
        today = datetime.date.today()
        cls.company = Company.objects.create(name="Acme", from_date=today, volume=10,
                                             to_date=today.replace(year=today.year + 1))
        cls.user = cls.create_user("Rita", "Request", cls.company)

    def serializer(self, cls=sers.PasswordResetSerializer, **meta):
        request = RequestFactory().get("/", **meta)
        return cls(context={"request": request})

    def test_finds_the_user_regardless_of_email_case(self):
        serializer = self.serializer()
        self.assertEqual(serializer.validate_email(self.user.email.upper()), self.user.email.upper())
        self.assertEqual(serializer.user, self.user)

    def test_rejects_an_unknown_email(self):
        with self.assertRaises(ValidationError):
            self.serializer().validate_email("nobody@example.test")

    def test_rejects_a_user_who_is_not_active(self):
        other = self.create_user("Nia", "Nonactive", self.company)
        other.is_activated = "not_yet_active"
        other.save()
        with self.assertRaises(ValidationError):
            self.serializer().validate_email(other.email)

    def test_rejects_an_expired_company(self):
        company = Company.objects.create(name="Old", from_date=datetime.date(2020, 1, 1), volume=1,
                                         to_date=datetime.date(2020, 12, 31))
        expired = self.create_user("Eli", "Expired", company)
        with self.assertRaises(PermissionDenied) as ctx:
            self.serializer().validate_email(expired.email)
        self.assertIn("company_error", ctx.exception.detail)

    def test_rejects_requests_from_addresses_outside_the_company_whitelist(self):
        CompanyIpList.objects.create(company=self.company, ip_address="10.0.0.1")
        with self.assertRaises(PermissionDenied) as ctx:
            self.serializer(REMOTE_ADDR="10.0.0.2").validate_email(self.user.email)
        self.assertIn("ip_message", ctx.exception.detail)

    def test_allows_requests_from_a_whitelisted_address(self):
        CompanyIpList.objects.create(company=self.company, ip_address="10.0.0.1")
        email = self.serializer(REMOTE_ADDR="10.0.0.1").validate_email(self.user.email)
        self.assertEqual(email, self.user.email)

    def test_unlock_reset_rejects_unknown_and_inactive_users(self):
        other = self.create_user("Uma", "Unlock", self.company)
        other.is_activated = "not_yet_active"
        other.save()
        for email in ("nobody@example.test", other.email):
            with self.subTest(email=email):
                with self.assertRaises(ValidationError):
                    self.serializer(sers.UnlockPasswordResetSerializer).validate_email(email)

    def test_unlock_reset_accepts_an_active_user(self):
        serializer = self.serializer(sers.UnlockPasswordResetSerializer)
        self.assertEqual(serializer.validate_email(self.user.email), self.user.email)
        self.assertEqual(serializer.user, self.user)


class CheckIpTests(BaseTestCase):
    @classmethod
    def setUpTestData(cls):
        cls.company = Company.objects.create(name="Acme", from_date=datetime.date.today(), volume=10)

    def request(self, **meta):
        return RequestFactory().get("/", **meta)

    def test_allows_everyone_when_no_company_is_given(self):
        self.assertTrue(sers.check_ip(None, None, self.request()))

    def test_allows_everyone_when_the_company_has_no_whitelist(self):
        self.assertTrue(sers.check_ip(None, self.company.id, self.request(REMOTE_ADDR="9.9.9.9")))

    def test_blocks_addresses_not_on_the_whitelist(self):
        CompanyIpList.objects.create(company=self.company, ip_address="10.0.0.1")
        self.assertFalse(sers.check_ip(None, self.company.id, self.request(REMOTE_ADDR="9.9.9.9")))

    def test_allows_addresses_on_the_whitelist(self):
        CompanyIpList.objects.create(company=self.company, ip_address="10.0.0.1")
        self.assertTrue(sers.check_ip(None, self.company.id, self.request(REMOTE_ADDR="10.0.0.1")))

    def test_uses_the_first_forwarded_address_when_present(self):
        CompanyIpList.objects.create(company=self.company, ip_address="10.0.0.1")
        request = self.request(REMOTE_ADDR="9.9.9.9", HTTP_X_FORWARDED_FOR="10.0.0.1, 172.16.0.1")
        self.assertTrue(sers.check_ip(None, self.company.id, request))

    def test_whitelist_of_another_company_does_not_apply(self):
        other = Company.objects.create(name="Other", from_date=datetime.date.today(), volume=1)
        CompanyIpList.objects.create(company=other, ip_address="10.0.0.1")
        self.assertTrue(sers.check_ip(None, self.company.id, self.request(REMOTE_ADDR="9.9.9.9")))


class CompanyIpListSerializerTests(BaseTestCase):
    @classmethod
    def setUpTestData(cls):
        cls.company = Company.objects.create(name="Acme", from_date=datetime.date.today(), volume=10)

    def validate(self, method):
        serializer = sers.CompanyIpListSerializer(context={"request": SimpleNamespace(method=method)})
        return serializer.validate({"company": self.company})

    def test_post_is_allowed_below_the_limit(self):
        with self.settings(IP_WHITELIST_COUNT=2):
            CompanyIpList.objects.create(company=self.company, ip_address="10.0.0.1")
            self.assertEqual(self.validate("POST"), {"company": self.company})

    def test_post_is_rejected_at_the_limit(self):
        with self.settings(IP_WHITELIST_COUNT=1):
            CompanyIpList.objects.create(company=self.company, ip_address="10.0.0.1")
            with self.assertRaises(ValidationError):
                self.validate("POST")

    def test_other_methods_are_not_limited(self):
        with self.settings(IP_WHITELIST_COUNT=1):
            CompanyIpList.objects.create(company=self.company, ip_address="10.0.0.1")
            self.assertEqual(self.validate("PUT"), {"company": self.company})


class HierarchyAndSessionTests(BaseTestCase):
    @classmethod
    def setUpTestData(cls):
        cls.company = Company.objects.create(name="Acme", from_date=datetime.date.today(), volume=10)
        cls.manager = cls.create_user("Mia", "Manager", cls.company)
        cls.sub = cls.create_user("Sam", "Sub", cls.company)

    def ctx(self, user, **extra):
        return {"request": SimpleNamespace(user=user), **extra}

    # RequestSerializer
    def test_a_subordinate_asking_for_a_manager_creates_a_sent_request(self):
        obj = sers.RequestSerializer(context=self.ctx(self.sub)).create({"manager": self.manager})
        self.assertEqual((obj.manager, obj.subordinate, obj.requester, obj.status),
                         (self.manager, self.sub, self.sub, "sent"))

    def test_a_manager_asking_for_a_subordinate_creates_a_sent_request(self):
        obj = sers.RequestSerializer(context=self.ctx(self.manager)).create({"subordinate": self.sub})
        self.assertEqual((obj.manager, obj.subordinate, obj.requester), (self.manager, self.sub, self.manager))

    def test_a_second_request_while_one_is_pending_is_rejected(self):
        serializer = sers.RequestSerializer(context=self.ctx(self.sub))
        serializer.create({"manager": self.manager})
        with self.assertRaises(ValidationError):
            serializer.create({"manager": self.manager})
        self.assertEqual(Hierarchy.objects.count(), 1)

    def test_a_pending_request_in_the_other_direction_also_blocks(self):
        sers.RequestSerializer(context=self.ctx(self.sub)).create({"manager": self.manager})
        with self.assertRaises(ValidationError):
            sers.RequestSerializer(context=self.ctx(self.manager)).create({"subordinate": self.sub})

    def test_a_request_after_approval_is_rejected(self):
        sers.RequestSerializer(context=self.ctx(self.sub)).create({"manager": self.manager})
        Hierarchy.objects.update(status="approved")
        with self.assertRaises(ValidationError):
            sers.RequestSerializer(context=self.ctx(self.sub)).create({"manager": self.manager})

    def test_a_new_request_is_allowed_after_a_rejection(self):
        sers.RequestSerializer(context=self.ctx(self.sub)).create({"manager": self.manager})
        Hierarchy.objects.update(status="rejected")
        obj = sers.RequestSerializer(context=self.ctx(self.sub)).create({"manager": self.manager})
        self.assertEqual(obj.status, "sent")

    # DynamicSerializer
    def test_dynamic_serializer_keeps_only_the_requested_fields_writable(self):
        serializer = sers.RequestSerializer(fields=["manager"])
        self.assertFalse(serializer.fields["manager"].read_only)
        self.assertTrue(serializer.fields["subordinate"].read_only)

    # UpdateProfileStatus
    def test_status_update_accepts_approved_and_rejected(self):
        for status in ("approved", "rejected"):
            with self.subTest(status=status):
                self.assertTrue(sers.UpdateProfileStatus(data={"status": status}).is_valid())

    def test_status_update_rejects_other_values(self):
        serializer = sers.UpdateProfileStatus(data={"status": "sent"})
        self.assertFalse(serializer.is_valid())
        self.assertIn("status", serializer.errors)

    def test_status_update_saves_the_new_status(self):
        obj = Hierarchy.objects.create(manager=self.manager, subordinate=self.sub, requester=self.sub,
                                       status="sent")
        serializer = sers.UpdateProfileStatus(obj, data={"status": "approved"})
        self.assertTrue(serializer.is_valid())
        serializer.save()
        obj.refresh_from_db()
        self.assertEqual(obj.status, "approved")

    # SessionSerializer.validate
    def test_creating_a_session_with_both_sides_is_rejected(self):
        serializer = sers.SessionSerializer(context={**self.ctx(self.sub), "is_create": True})
        with self.assertRaises(ValidationError):
            serializer.validate({"subordinate_id": self.sub, "manager_id": self.manager})

    def test_creating_a_session_with_neither_side_is_rejected(self):
        serializer = sers.SessionSerializer(context={**self.ctx(self.sub), "is_create": True})
        with self.assertRaises(ValidationError):
            serializer.validate({})

    def test_creating_a_session_with_only_a_manager_makes_the_requester_the_subordinate(self):
        serializer = sers.SessionSerializer(context={**self.ctx(self.sub), "is_create": True})
        data = serializer.validate({"manager_id": self.manager})
        self.assertEqual(data["subordinate_id"], self.sub)

    def test_creating_a_session_with_only_a_subordinate_makes_the_requester_the_manager(self):
        serializer = sers.SessionSerializer(context={**self.ctx(self.manager), "is_create": True})
        data = serializer.validate({"subordinate_id": self.sub})
        self.assertEqual(data["manager_id"], self.manager)

    def test_validate_does_not_check_sides_when_not_creating(self):
        serializer = sers.SessionSerializer(context=self.ctx(self.sub))
        data = {"subordinate_id": self.sub, "manager_id": self.manager}
        self.assertEqual(serializer.validate(data), data)

    # SessionUpdateSerializer.update
    def make_session(self, rating=None):
        return Session.objects.create(subordinate_id=self.sub, manager_id=self.manager,
                                      date="2030-01-01T10:00:00Z", length=30, subordinate_rating=rating)

    def update_session(self, session, **overrides):
        data = {"subordinate_id": self.sub, "manager_id": self.manager,
                "date": datetime.datetime(2030, 2, 2, 9, 0, tzinfo=datetime.timezone.utc), "length": 45}
        data.update(overrides)
        request = RequestFactory().get("/")
        serializer = sers.SessionUpdateSerializer(context={"request": request})
        with mock.patch.object(sers, "MailAdapter") as adapter:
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
        self.assertEqual(adapter.return_value.send_mail.call_args.kwargs["email"], self.manager.email)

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
        cls.company = Company.objects.create(name="Acme", from_date=datetime.date.today(), volume=10)
        cls.user = cls.create_user("Lena", "Lang", cls.company)

    def test_language_accepts_configured_languages_only(self):
        valid = settings.LANGUAGES[0][0]
        self.assertTrue(sers.LanguageSerializer(data={"language": valid}).is_valid())
        self.assertFalse(sers.LanguageSerializer(data={"language": "xx"}).is_valid())

    def test_language_update_saves_to_the_user(self):
        language = settings.LANGUAGES[-1][0]
        serializer = sers.LanguageSerializer(self.user, data={"language": language})
        self.assertTrue(serializer.is_valid())
        serializer.save()
        self.user.refresh_from_db()
        self.assertEqual(self.user.language, language)

    def test_company_used_licenses_counts_only_active_users(self):
        data = sers.CompanySerializer(self.company).data
        self.assertEqual(int(data["used_licenses"]), 1)

        pending = self.create_user("Ned", "Pending", self.company)
        pending.is_activated = "not_yet_active"
        pending.save()
        self.assertEqual(int(sers.CompanySerializer(self.company).data["used_licenses"]), 1)

    def test_company_used_licenses_is_zero_without_active_users(self):
        empty = Company.objects.create(name="Empty", from_date=datetime.date.today(), volume=1)
        self.assertEqual(int(sers.CompanySerializer(empty).data["used_licenses"]), 0)

    def test_file_serializer_adds_only_the_groups_marked_y(self):
        serializer = sers.FileSerializer()
        serializer.assign_group({"hr_user": "Y", "dashboard_user": "n"}, self.user)
        names = set(self.user.groups.values_list("name", flat=True))
        self.assertIn("hr_user", names)
        self.assertNotIn("dashboard_user", names)

    def test_file_serializer_group_flag_is_case_insensitive(self):
        sers.FileSerializer().assign_group({"dashboard_user": "y"}, self.user)
        self.assertTrue(self.user.groups.filter(name="dashboard_user").exists())

    def test_file_serializer_fails_for_an_unknown_group(self):
        with self.assertRaises(Group.DoesNotExist):
            sers.FileSerializer().assign_group({"ghost": "y"}, self.user)


class BulkListSerializerTests(BaseTestCase):
    @classmethod
    def setUpTestData(cls):
        today = datetime.date.today()
        cls.a = Company.objects.create(name="A", from_date=today, volume=1)
        cls.b = Company.objects.create(name="B", from_date=today, volume=1)

    def payload(self, company, **overrides):
        data = {"uuid": str(company.uuid), "name": company.name,
                "from_date": str(company.from_date), "volume": company.volume}
        data.update(overrides)
        return data

    def serializer(self, data, instance=None):
        instance = Company.objects.all() if instance is None else instance
        return sers.CompanyBulkDeleteSerializer(instance, data=data, many=True)

    def test_rejects_data_that_is_not_a_list(self):
        serializer = self.serializer({"uuid": str(self.a.uuid)})
        self.assertFalse(serializer.is_valid())

    def test_empty_list_is_valid_by_default_and_rejected_when_disallowed(self):
        self.assertTrue(self.serializer([]).is_valid())
        strict = sers.CompanyBulkDeleteSerializer(Company.objects.all(), data=[], many=True, allow_empty=False)
        self.assertFalse(strict.is_valid())

    def test_collects_errors_per_item_and_keeps_positions(self):
        serializer = self.serializer([self.payload(self.a), self.payload(self.b, volume="many")])
        self.assertFalse(serializer.is_valid())
        self.assertEqual(serializer.errors[0], {})
        self.assertIn("volume", serializer.errors[1])

    def test_updates_every_listed_object(self):
        serializer = self.serializer([self.payload(self.a, volume=7), self.payload(self.b, volume=9)])
        self.assertTrue(serializer.is_valid(), serializer.errors)
        serializer.save()
        self.a.refresh_from_db()
        self.b.refresh_from_db()
        self.assertEqual((self.a.volume, self.b.volume), (7, 9))

    def test_fails_when_an_object_cannot_be_found(self):
        serializer = self.serializer([self.payload(self.a)])
        self.assertTrue(serializer.is_valid(), serializer.errors)
        missing = [{"uuid": "00000000-0000-0000-0000-000000000000", "name": "x", "volume": 1}]
        with self.assertRaises(ValidationError):
            serializer.update(Company.objects.all(), missing)
