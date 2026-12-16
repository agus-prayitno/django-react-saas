import copy
import datetime
import hashlib
import inspect
import io
import ipaddress
import json
import string
import uuid
from enum import Enum
from io import BytesIO

import piexif
import pytz
from celery import chain
from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.contrib.sites.shortcuts import get_current_site
from django.core.exceptions import MultipleObjectsReturned, ObjectDoesNotExist
from django.core.files.base import ContentFile
from django.core.files.uploadedfile import InMemoryUploadedFile
from django.db import transaction
from django.db.models import Q
from django.db.utils import Error, IntegrityError
from django.shortcuts import get_object_or_404
from django.utils.crypto import get_random_string
from django.utils.translation import activate, get_language, gettext
from django.utils.translation import gettext_lazy as _
from django_celery_beat.models import CrontabSchedule, PeriodicTask
from PIL import Image, ImageOps
from pillow_heif import register_heif_opener
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.fields import SkipField
from rest_framework.settings import api_settings
from rest_framework.utils import html

from api.mixins import BulkListSerializer as MixinBulkListSerializer
from api.mixins import BulkSerializerMixin
from api.parser import CsvParser
from api.utils import MailAdapter, TokenGenerator, user_pk_to_url_str
from users.models import USER_STATUS_ACTIVE, AuthUser, Hierarchy, Session, SessionMemo
from users.tasks import activate_users, send_emails, send_hr_mail, send_hr_removed_mail

from .models import Company, CompanyIpList

register_heif_opener()


FIVE_MB = 5 * 1024 * 1024
SMALL_THUMBNAIL_SIZE = 240
BIG_THUMBNAIL_SIZE = 1080


def rotate_image(img):
    if 'exif' in img.info:
        exif_dict = piexif.load(img.info['exif'])

        if piexif.ImageIFD.Orientation in exif_dict['0th']:
            orientation = exif_dict['0th'].pop(piexif.ImageIFD.Orientation)

            if orientation == 2:
                img = img.transpose(Image.FLIP_LEFT_RIGHT)
            elif orientation == 3:
                img = img.rotate(180)
            elif orientation == 4:
                img = img.rotate(180).transpose(Image.FLIP_LEFT_RIGHT)
            elif orientation == 5:
                img = img.rotate(-90, expand=True).transpose(Image.FLIP_LEFT_RIGHT)
            elif orientation == 6:
                img = img.rotate(-90, expand=True)
            elif orientation == 7:
                img = img.rotate(90, expand=True).transpose(Image.FLIP_LEFT_RIGHT)
            elif orientation == 8:
                img = img.rotate(90, expand=True)
    return img


def convert_image(image_file):
    data = image_file.read()
    new_image = Image.open(io.BytesIO(data))
    new_image.load()
    new_image.format = 'jpeg'
    return new_image


def _add_missing_thumbnails(validated_data):
    file_object = validated_data['registration_photo']

    if file_object.name.lower().endswith('.heic'):
        image = convert_image(file_object)
    else:
        image = Image.open(file_object)
    image = rotate_image(image)
    width, height = image.size
    if image.format is None:
        image.format = 'jpeg'

    content_file, name, file_object.content_type, size = _make_thumbnail(file_object, image, width)
    validated_data['registration_photo'] = InMemoryUploadedFile(
        content_file, None, name, file_object.content_type, size, None
    )

    content_file, name, file_object.content_type, size = _make_thumbnail(
        file_object, image, BIG_THUMBNAIL_SIZE
    )
    if 'registration_photo_thumbnail1' not in validated_data:
        validated_data['registration_photo_thumbnail1'] = InMemoryUploadedFile(
            content_file, None, name, file_object.content_type, size, None
        )

    content_file, name, file_object.content_type, size = _make_thumbnail(
        file_object, image, SMALL_THUMBNAIL_SIZE
    )
    if 'registration_photo_thumbnail2' not in validated_data:
        validated_data['registration_photo_thumbnail2'] = InMemoryUploadedFile(
            content_file, None, name, file_object.content_type, size, None
        )


def _make_thumbnail(file_object, image, max_size):
    size = file_object.tell()

    if size > FIVE_MB:
        raise Error(_('The file must not be bigger than 5 MB'))

    width, height = image.size

    ratio1 = min(max_size / width, max_size / height)
    fmt = image.format

    image.thumbnail(tuple(i * ratio1 for i in image.size))
    image = ImageOps.fit(image, (max_size, max_size))

    buffer = BytesIO()
    new_image_io = image
    new_image_io.save(fp=buffer, format=fmt)
    buff_val = buffer.getvalue()
    content_file = ContentFile(buff_val)

    m = hashlib.md5()
    m.update(buff_val)
    extension = file_object.name.split('.')[-1:][0]
    name = f'{m.hexdigest()}.{extension}'

    return content_file, name, file_object.content_type, size


class AuthUserPhotoSerializer(serializers.ModelSerializer):
    def create(self, validated_data):
        if 'registration_photo' not in validated_data:
            return None

        _add_missing_thumbnails(validated_data)
        try:
            user, _created = AuthUser.objects.update_or_create(
                email='',
                defaults={
                    'registration_photo': validated_data['registration_photo'],
                    'registration_photo_thumbnail1': validated_data[
                        'registration_photo_thumbnail1'
                    ],
                    'registration_photo_thumbnail2': validated_data[
                        'registration_photo_thumbnail2'
                    ],
                },
            )
        except Error as error:
            raise serializers.ValidationError(
                f'Could not save the photo. ({error.__cause__})'
            ) from error
        return user

    def update(self, instance, validated_data):
        if 'registration_photo' in validated_data:
            _add_missing_thumbnails(validated_data)
        try:
            for key, value in validated_data.items():
                setattr(instance, key, value)
            instance.save()
        except Error as error:
            raise serializers.ValidationError(
                f'Could not save the photo. ({error.__cause__})'
            ) from error
        return instance

    class Meta:
        model = AuthUser
        fields = (
            'registration_photo',
            'registration_photo_thumbnail1',
            'registration_photo_thumbnail2',
        )
        # A photo upload without a photo is a client error (400), not a crash inside create().
        extra_kwargs = {'registration_photo': {'required': True, 'allow_null': False}}


class AuthGroupSerializer(serializers.ModelSerializer):
    class Meta:
        model = Group
        fields = ('name',)


class AuthSearchUserSerializer(serializers.ModelSerializer):
    text = serializers.CharField(max_length=128, write_only=True)
    department = serializers.CharField(max_length=128, required=False)

    class Meta:
        model = AuthUser
        fields = (
            'first_name',
            'last_name',
            'email',
            'department',
            'employee_id',
            'job_title',
            'uuid',
            'registration_photo_thumbnail2',
            'id',
            'text',
        )
        read_only_fields = (
            'first_name',
            'last_name',
            'email',
            'employee_id',
            'job_title',
            'uuid',
            'registration_photo_thumbnail2',
            'id',
        )


class LowAuthUserSerializer(serializers.ModelSerializer):
    # Essentialy is used for updating the profile
    company = serializers.SlugRelatedField(slug_field='uuid', read_only=True)
    active_language = serializers.SerializerMethodField(read_only=True)

    def get_active_language(self, attrs):
        if attrs.language in dict(settings.LANGUAGES):
            return attrs.language
        else:
            return get_language()

    def update(self, instance, validated_data):
        if 'registration_photo' in validated_data:
            _add_missing_thumbnails(validated_data)
        if 'employee_id' in validated_data and validated_data['employee_id'] == '':
            validated_data['employee_id'] = None
        for key, value in validated_data.items():
            setattr(instance, key, value)
        instance.save()
        return instance

    def to_representation(self, instance):
        response = super().to_representation(instance)
        for items in instance.groups.all():
            response.update({items.name: True})
        return response

    class Meta:
        model = AuthUser
        fields = (
            'id',
            'is_activated',
            'timezone',
            'first_name',
            'last_name',
            'email',
            'last_login',
            'date_joined',
            'company',
            'employee_id',
            'first_name_kana',
            'last_name_kana',
            'language',
            'gender',
            'department',
            'job_title',
            'birth_date',
            'hiring_date',
            'memo',
            'registration_photo',
            'registration_photo_thumbnail1',
            'registration_photo_thumbnail2',
            'active_language',
            'uuid',
            'password',
            'lock_status',
        )
        read_only_fields = [
            'id',
            'is_activated',
            'last_login',
            'date_joined',
            'company',
            'active_language',
            'uuid',
        ]


class HrAuthUserSerializer(LowAuthUserSerializer):
    hr_user = serializers.BooleanField(required=False)
    dashboard_user = serializers.BooleanField(required=False)

    def validate_email(self, email):
        if not self.instance:  # check only on create
            user_model = get_user_model()
            try:
                user_model.objects.get(email__iexact=email.lower())
            except user_model.DoesNotExist:
                return email
            except user_model.MultipleObjectsReturned as err:
                raise ValidationError(
                    _('This email already exists to many times in database')
                ) from err
            raise ValidationError(_('This email already exists.'))
        return email

    def validate_dashboard_user(self, dashboard_user):
        dashboard_group = get_object_or_404(Group, name='dashboard_user')
        if dashboard_user:
            return {'object': dashboard_group, 'value': True}
        else:
            return {'object': dashboard_group, 'value': False}

    def validate_hr_user(self, hr_user):
        hr_group = get_object_or_404(Group, name='hr_user')
        if hr_user:
            return {'object': hr_group, 'value': True}
        else:
            return {'object': hr_group, 'value': False}

    def validate(self, data):
        if 'email' in data:
            data['username'] = data['email']
        if (
            'hr_user' in data
            and 'email' in data
            and data['email'] == self.context['request'].user.email
        ):
            raise ValidationError(_('Cant change hr user access for the logged in account'))
        if (
            'dashboard_user' in data
            and 'email' in data
            and data['email'] == self.context['request'].user.email
        ):
            raise ValidationError(_('Cant change dashboard user access for the logged in account'))
        if 'registration_photo' in data:
            _add_missing_thumbnails(data)
        if not ('company' in data and data['company']):
            data['company'] = self.context['request'].user.company

        return data

    def create(self, validated_data):
        lang = get_language()
        try:
            groups = []
            if 'hr_user' in validated_data:
                groups.append(validated_data.pop('hr_user'))
            if 'dashboard_user' in validated_data:
                groups.append(validated_data.pop('dashboard_user'))

            user = AuthUser.objects.create_user(**validated_data)
            user.set_unusable_password()
            if user.language:
                activate(user.language)
            else:
                activate('ja')
            for items in groups:
                if items['value']:
                    user.groups.add(items['object'])
                # if items["object"].name == "hr_user":
                #     send_hr_mail(user.email)

            return user
        except IntegrityError as err:
            # The only database rule a valid request can break here is the unique employee ID per company.
            raise ValidationError(
                {'detail': _('Employee ID is already being used within the company')}
            ) from err
        finally:
            activate(lang)

    def update(self, instance, validated_data):
        lang = get_language()
        try:
            groups = []
            if 'hr_user' in validated_data:
                groups.append(validated_data.pop('hr_user'))
            if 'dashboard_user' in validated_data:
                groups.append(validated_data.pop('dashboard_user'))
            if 'employee_id' in validated_data and validated_data['employee_id'] == '':
                validated_data['employee_id'] = None
            for k, v in validated_data.items():
                setattr(instance, k, v)
            if instance.language:
                activate(instance.language)
            else:
                activate('ja')
            current_groups = instance.groups.all()
            for items in groups:
                if items['object'].name == 'hr_user':
                    if items['object'] in current_groups and not items['value']:
                        if instance.is_activated == 'active':
                            send_hr_removed_mail(instance.email)
                        instance.groups.remove(items['object'])
                    elif items['object'] not in current_groups and items['value']:
                        if instance.is_activated == 'active':
                            send_hr_mail(instance.email)
                        instance.groups.add(items['object'])
                if items['object'].name == 'dashboard_user':
                    if items['object'] in current_groups and not items['value']:
                        instance.groups.remove(items['object'])
                    elif items['object'] not in current_groups and items['value']:
                        instance.groups.add(items['object'])
            instance.save()
            return instance
        except IntegrityError as err:
            raise ValidationError(
                {'detail': _('Employee ID is already being used within the company')}
            ) from err
        finally:
            activate(lang)

    class Meta:
        fields = (
            'id',
            'is_activated',
            'timezone',
            'first_name',
            'last_name',
            'email',
            'last_login',
            'date_joined',
            'company',
            'employee_id',
            'first_name_kana',
            'last_name_kana',
            'language',
            'gender',
            'department',
            'job_title',
            'birth_date',
            'hiring_date',
            'memo',
            'registration_photo',
            'registration_photo_thumbnail1',
            'registration_photo_thumbnail2',
            'hr_user',
            'dashboard_user',
            'active_language',
            'uuid',
            'lock_status',
        )
        model = AuthUser
        read_only_fields = [
            'id',
            'last_login',
            'date_joined',
            'company',
            'active_language',
            'uuid',
        ]


class AdminAuthUserSerializer(HrAuthUserSerializer):
    company = serializers.SlugRelatedField(
        slug_field='uuid', queryset=Company.objects.all(), read_only=False, required=False
    )

    def validate(self, attrs):
        attrs = super().validate(attrs)
        employee_id = attrs.get('employee_id', self.instance.employee_id if self.instance else None)
        company = attrs.get('company', self.instance.company if self.instance else None)
        if employee_id is not None and company is not None:
            users = AuthUser.objects.filter(employee_id=employee_id, company=company)
            if self.instance:
                users = users.exclude(pk=self.instance.pk)
            if users.exists():
                raise ValidationError(
                    {'employee_id': _('This employee ID is already used in this company.')}
                )
        return attrs

    class Meta:
        model = AuthUser
        validators = []
        fields = (
            'id',
            'is_activated',
            'timezone',
            'first_name',
            'last_name',
            'email',
            'last_login',
            'date_joined',
            'company',
            'employee_id',
            'first_name_kana',
            'last_name_kana',
            'language',
            'gender',
            'department',
            'job_title',
            'birth_date',
            'hiring_date',
            'memo',
            'registration_photo',
            'registration_photo_thumbnail1',
            'registration_photo_thumbnail2',
            'hr_user',
            'dashboard_user',
            'active_language',
            'uuid',
            'lock_status',
        )


class LoginSerializer(serializers.ModelSerializer):
    class Meta:
        model = AuthUser
        fields = ('password', 'email')
        extra_kwargs = {
            'email': {
                'validators': [],  # Override validators with empty list to avoid unique check
            }
        }


class CompanySerializer(serializers.ModelSerializer):
    used_licenses = serializers.SerializerMethodField(read_only=True)

    def get_used_licenses(self, attrs):
        active_user_count = AuthUser.objects.filter(
            company_id=attrs.id, is_activated=USER_STATUS_ACTIVE
        ).count()
        if active_user_count:
            return active_user_count
        else:
            return '0'

    class Meta:
        model = Company
        fields = (
            'id',
            'name',
            'from_date',
            'to_date',
            'volume',
            'order_id',
            'used_licenses',
            'uuid',
            'skip_update_mail',
            'enable_login_uuid',
        )


class PasswordResetSerializer(serializers.Serializer):
    """
    Serializer for requesting a password reset e-mail.
    """

    email = serializers.EmailField()
    user = {}

    def validate_email(self, value):
        try:
            self.user = get_user_model().objects.get(email__iexact=value.lower())
        except (ObjectDoesNotExist, MultipleObjectsReturned) as err:
            raise ValidationError(
                _('The e-mail address is not assigned to any user account')
            ) from err
        if not self.user.is_activated == USER_STATUS_ACTIVE:
            raise ValidationError(_('User is not activated, cannot reset password'))
        request = self.context.get('request')
        if self.user and not check_ip(self, self.user.company_id, request):
            raise PermissionDenied(
                {
                    'ip_message': _(
                        'Access from your current environment is being restricted by system administrator'
                    )
                }
            )
        if self.user.company.to_date and self.user.company.to_date < datetime.date.today():
            raise PermissionDenied({'company_error': _('Company Expired')})
        return value

    def save(self, **kwargs):
        request = self.context.get('request')
        current_site = get_current_site(request)
        # dummy password, we need this or else the reset pasword mechanism doesn't work.
        # You can't use it to login though.
        self.user.password = get_random_string(length=12)
        self.user.save()

        if self.user.language and self.user.language in dict(settings.LANGUAGES):
            activate(self.user.language)
        else:
            activate('ja')

        passwordObject = TokenGenerator()
        token = passwordObject.make_token(self.user)

        cripted = user_pk_to_url_str(self.user)
        url = (
            settings.HR_ADMIN_URL
            if self.context['request'].data['bounceback_url'] == 'admin'
            else settings.FRONTEND_URL
        )
        url += '/reset_confirm/' + str(cripted) + '/' + str(token)
        if self.user.language:
            url = url + '?language=' + self.user.language
        context = {
            'current_site': current_site,
            'user': self.user,
            'password_reset_url': url,
            'request': request,
        }
        subject = gettext('Password Reset')

        adapter = MailAdapter(request)
        adapter.send_mail(
            template='emails/lost_password_email.html',
            subject=subject,
            email=self.validated_data['email'],
            context=context,
        )


class UnlockPasswordResetSerializer(serializers.Serializer):
    """
    Serializer for requesting a password reset e-mail.
    """

    email = serializers.EmailField()
    user = {}

    def validate_email(self, value):
        try:
            self.user = get_user_model().objects.get(email__iexact=value.lower())
        except (ObjectDoesNotExist, MultipleObjectsReturned) as err:
            raise ValidationError(
                _('The e-mail address is not assigned to any user account')
            ) from err
        if not self.user.is_activated == USER_STATUS_ACTIVE:
            raise ValidationError(_('User is not activated, cannot reset password'))
        return value

    def save(self, **kwargs):
        request = self.context.get('request')
        current_site = get_current_site(request)
        # dummy password, we need this or else the reset pasword mechanism doesn't work.
        # You can't use it to login though.
        self.user.password = get_random_string(length=12)
        self.user.save()

        if self.user.language and self.user.language in dict(settings.LANGUAGES):
            activate(self.user.language)
        else:
            activate('ja')

        passwordObject = TokenGenerator()
        token = passwordObject.make_token(self.user)

        cripted = user_pk_to_url_str(self.user)
        url = (
            settings.HR_ADMIN_URL
            if self.context['request'].data['bounceback_url'] == 'admin'
            else settings.FRONTEND_URL
        )
        url += '/reset_confirm/' + str(cripted) + '/' + str(token)

        context = {
            'current_site': current_site,
            'user': self.user,
            'password_reset_url': url,
            'request': request,
        }
        subject = gettext('Your account has been locked')

        adapter = MailAdapter(request)
        adapter.send_mail(
            template='emails/password_reset_email.html',
            subject=subject,
            email=self.validated_data['email'],
            context=context,
        )


class LoginWithEmpIdSerializer(serializers.Serializer):
    employee_id = serializers.CharField(max_length=50)
    password = serializers.CharField(max_length=150)

    def get_company_employees(self, company_uuid):
        company = Company.objects.get(uuid=company_uuid)
        employees = AuthUser.objects.filter(company=company)
        return employees


class DjangoTokenSerializer(serializers.Serializer):
    userid = serializers.CharField(max_length=128)
    token = serializers.CharField(max_length=128)

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.request = self.context.get('request')
        self.user = {}

    def validate_userid(self, attrs):
        try:
            self.user = get_user_model().objects.get(uuid=uuid.UUID(attrs))
        except (ValueError, ObjectDoesNotExist) as err:
            raise ValidationError(_('UUid invalid, user not found')) from err
        if not self.user.is_activated == USER_STATUS_ACTIVE:
            raise ValidationError(_('User is not activated, cannot reset password'))
        return attrs

    def validate_token(self, attrs):
        passwordObject = TokenGenerator()
        token = passwordObject.check_token(user=self.user, token=attrs)
        if not token:
            raise ValidationError(_('Token no longer valid'))
        return attrs


class PasswordResetConfirmSerializer(DjangoTokenSerializer):
    password = serializers.CharField(max_length=128)
    password_confirm = serializers.CharField(max_length=128)
    userid = serializers.CharField(max_length=128)
    token = serializers.CharField(max_length=128)

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.request = self.context.get('request')
        self.min_length = 8
        self.user = {}

    def validate(self, attrs):

        if attrs['password'] != attrs['password_confirm']:
            raise ValidationError(_('New password does not match'))

        if len(attrs['password']) < self.min_length:
            raise ValidationError(_('The new password must be at least 8 characters long.'))

        upper = any(x.isupper() for x in attrs['password'])
        alpha = any(x.isalpha() for x in attrs['password'])
        lower = any(x.islower() for x in attrs['password'])
        symbol = any([x for x in attrs['password'] if x in string.punctuation])

        complexity_password_conditions = (upper, lower, alpha, symbol)

        iterator = iter(complexity_password_conditions)

        if not all(any(iterator) for dummy in range(3)):
            raise ValidationError(
                _(
                    'The new password must contain at least one letter and at least one digit or'
                    ' punctuation character.'
                )
            )

        return attrs

    def save(self):
        self.user.set_password(self.validated_data['password'])
        self.user.no_login_attempt = 0
        self.user.lock_status = 'UNLOCKED'
        self.user.save()


class PasswordChangeSerializer(PasswordResetConfirmSerializer):
    old_password = serializers.CharField(max_length=128)
    userid = None
    token = None

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.request = self.context.get('request')
        self.user = getattr(self.request, 'user', None)
        self.min_length = 8

    def validate_old_password(self, value):
        invalid_password_conditions = (self.user, not self.user.check_password(value))
        if all(invalid_password_conditions):
            raise ValidationError(_('Old password does not match'))
        return value


class LanguageSerializer(serializers.Serializer):
    language = serializers.ChoiceField(choices=settings.LANGUAGES)

    def validated_language(self, attrs):
        return attrs

    class Meta:
        fields = ('language',)

    def update(self, instance, validated_data):
        instance.language = validated_data['language']
        instance.save()
        return instance


class ManagerSubProfileSerializer(LowAuthUserSerializer):
    status = serializers.SerializerMethodField(read_only=True)
    requester_id = serializers.SerializerMethodField(read_only=True)

    def get_status(self, attrs):
        if self.context['role'] == 'subordinate':
            obj = Hierarchy.objects.exclude(status='rejected').get(
                subordinate=attrs, manager=self.context['request'].user
            )
            return obj.status
        else:
            obj = Hierarchy.objects.exclude(status='rejected').get(
                manager=attrs, subordinate=self.context['request'].user
            )
            return obj.status

    # FIXME: Should be in the same call as above, or something. Calin will fix :)
    def get_requester_id(self, attrs):
        if self.context['role'] == 'subordinate':
            obj = Hierarchy.objects.exclude(status='rejected').get(
                subordinate=attrs, manager=self.context['request'].user
            )
            return obj.requester_id
        else:
            obj = Hierarchy.objects.exclude(status='rejected').get(
                manager=attrs, subordinate=self.context['request'].user
            )
            return obj.requester_id

    class Meta:
        model = AuthUser
        exclude = ('password', 'user_permissions')


class ProfileSerializer(serializers.ModelSerializer):
    manager = serializers.SerializerMethodField(read_only=True)
    subordinate = serializers.SerializerMethodField(read_only=True)
    profile = serializers.SerializerMethodField(read_only=True)

    def get_manager(self, instance):
        managers = (
            Hierarchy.objects.filter(subordinate=self.context['request'].user)
            .exclude(status='rejected')
            .values_list('manager', flat=True)
        )
        return ManagerSubProfileSerializer(
            AuthUser.objects.filter(id__in=managers).order_by('last_name'),
            context={'request': self.context['request'], 'role': 'manager'},
            many=True,
        ).data

    def get_subordinate(self, instance):
        subordinate = (
            Hierarchy.objects.filter(manager=self.context['request'].user)
            .exclude(status='rejected')
            .values_list('subordinate', flat=True)
        )
        return ManagerSubProfileSerializer(
            AuthUser.objects.filter(id__in=subordinate).order_by('last_name'),
            context={'request': self.context['request'], 'role': 'subordinate'},
            many=True,
        ).data

    def get_profile(self, instance):
        return LowAuthUserSerializer(self.context['request'].user, context=self.context).data

    class Meta:
        model = Hierarchy
        fields = ('subordinate', 'manager', 'profile')


class DynamicSerializer(serializers.ModelSerializer):
    def __init__(self, *args, **kwargs):
        fields = kwargs.pop('fields', None)
        super().__init__(*args, **kwargs)
        if fields is not None:
            allowed = set(fields)
            existing = set(self.fields)
            for field_name in existing - allowed:
                self.fields[field_name] = serializers.PrimaryKeyRelatedField(read_only=True)


class RequestSerializer(DynamicSerializer):
    class Meta:
        model = Hierarchy
        fields = ('manager', 'subordinate')

    def validate(self, attrs):
        return attrs

    def create(self, validated_data):
        request = self.context['request']

        if 'manager' in validated_data:
            subordinate = request.user
            manager = validated_data['manager']
        else:
            subordinate = validated_data['subordinate']
            manager = request.user

        defaults = {
            'requester': request.user,
            'manager': manager,
            'subordinate': subordinate,
            'status': 'sent',
        }

        obj = Hierarchy.objects.filter(
            Q(manager=manager, subordinate=subordinate)
            | Q(manager=subordinate, subordinate=manager)
        )

        if obj.filter(status='sent').exists():
            raise ValidationError(
                {'detail': _('Another request is currently in progress can not create')}
            )
        if obj.filter(status='approved').exists():
            raise ValidationError({'detail': _('This request was already accepted')})
        else:
            new_values = {'manager': manager, 'subordinate': subordinate}
            new_values.update(defaults)
            obj = Hierarchy(**new_values)
            obj.save()
        return obj


class UpdateProfileStatus(serializers.ModelSerializer):
    status = serializers.CharField(required=True)

    class Meta:
        model = Hierarchy
        fields = ('status',)

    def validate_status(self, attrs):
        if attrs != 'approved' and attrs != 'rejected':
            raise ValidationError(
                {'detail': _('Wrong status, status can only be approved or rejected)')}
            )
        return attrs

    def update(self, instance, validated_data):
        if 'status' in validated_data:
            instance.status = validated_data['status']
            instance.save()
        return instance


class UserSearchSerializer(serializers.Serializer):
    text = serializers.CharField(max_length=128)
    department = serializers.CharField(max_length=128, required=False)


class SessionListSerializer(serializers.ModelSerializer):
    class Meta:
        model = Session
        fields = ('subordinate_id', 'manager_id')


class SessionSerializer(serializers.ModelSerializer):
    SUBORDINATE_FIELD = 'subordinate_id'
    MANAGER_FIELD = 'manager_id'

    def validate(self, data):
        if self.context.get('is_create'):
            if 'subordinate_id' in data and 'manager_id' in data:
                raise ValidationError(_('Please send only one post param(manager or subordinate)'))
            elif 'subordinate_id' not in data and 'manager_id' not in data:
                raise ValidationError(_('Please send at least one param(manager or subordinate)'))
            elif 'subordinate_id' not in data:
                data['subordinate_id'] = self.context['request'].user
            else:
                data['manager_id'] = self.context['request'].user
        return data

    class Meta:
        model = Session
        fields = (
            'id',
            'subordinate_id',
            'manager_id',
            'date',
            'length',
            'subordinate_rating',
            'uuid',
        )


class SessionUpdateSerializer(SessionSerializer):
    def update(self, instance, validated_data):
        request = self.context.get('request')
        current_site = get_current_site(request)
        subordinate = validated_data['subordinate_id']
        manager = validated_data['manager_id']
        instance.date = validated_data['date']
        instance.length = validated_data['length']
        instance.save()

        if manager.language and manager.language in dict(settings.LANGUAGES):
            activate(manager.language)
        else:
            activate('ja')

        url = settings.FRONTEND_URL + '/session/' + str(subordinate.uuid)
        context = {
            'current_site': current_site,
            'url_to_session': url,
            'first_name': subordinate.first_name,
            'last_name': subordinate.last_name,
        }
        subject = gettext('Session evaluation was registered')

        if (
            'subordinate_rating' in validated_data
            and instance.subordinate_rating != validated_data['subordinate_rating']
        ):
            instance.subordinate_rating = validated_data['subordinate_rating']
            instance.save()
            adapter = MailAdapter(request)
            adapter.send_mail(
                template='emails/session_evaluation_email.html',
                subject=subject,
                email=manager.email,
                context=context,
            )
        return instance

    class Meta:
        model = Session
        fields = (
            'id',
            'subordinate_id',
            'manager_id',
            'date',
            'length',
            'subordinate_rating',
            'uuid',
        )


class FileSerializer(serializers.Serializer):
    file = serializers.FileField(write_only=True, required=True)

    def validate_file(self, attrs):
        parser = CsvParser()
        attrs = parser(attrs)
        return attrs

    def assign_group(self, groups, obj):
        for k, v in groups.items():
            if v.lower() == 'y':
                group = Group.objects.get(name=k)
                obj.groups.add(group)
        return obj

    @transaction.atomic
    def create(self, validated_data):
        file = self.validated_data['file']

        user_ids = []
        company = Company.objects.get(uuid=self.context['uuid'])
        for _index, items in enumerate(file):
            groups = {}
            if 'dashboard_user' in items:
                groups['dashboard_user'] = items.pop('dashboard_user')
            if 'hr_user' in items:
                groups['hr_user'] = items.pop('hr_user')

            obj, created = AuthUser.objects.get_or_create(
                username=items['email'],
                company=company,
                defaults={**items, 'is_activated': 'not_yet_active', 'is_active': True},
            )
            for attr, value in items.items():
                setattr(obj, attr, value)
            obj = self.assign_group(groups, obj)

            obj.save()
            user_ids.append(obj.uuid)
        return user_ids

    class Meta:
        fields = ('file',)
        extra_kwargs = {
            'file': {'write_only': True},
        }


class AuthUserIdSerialiezer(serializers.ModelSerializer):
    class Meta:
        model = AuthUser
        fields = ('id',)


class AuthUserEmailSerialiezer(serializers.ModelSerializer):
    class Meta:
        model = AuthUser
        fields = ('email',)


class BulkListSerializer(MixinBulkListSerializer):
    """The shared bulk update from api.mixins, plus a per item validation that looks up each instance."""

    def to_internal_value(self, data):
        ret = []
        errors = []

        if html.is_html_input(data):
            data = html.parse_html_list(data)

        if not isinstance(data, list):
            message = self.error_messages['not_a_list'].format(input_type=type(data).__name__)
            raise ValidationError({api_settings.NON_FIELD_ERRORS_KEY: [message]}, code='not_a_list')

        if not self.allow_empty and len(data) == 0:
            if self.parent and self.partial:
                raise SkipField()

            message = self.error_messages['empty']
            raise ValidationError({api_settings.NON_FIELD_ERRORS_KEY: [message]}, code='empty')

        for item in data:
            try:
                self.child.instance = (
                    self.instance.get(uuid=item['uuid']) if self.instance else None
                )
                self.child.initial_data = item
                validated = self.child.run_validation(item)
            except Exception as exc:
                errors.append(exc)
            else:
                ret.append(validated)
                errors.append({})

        if any(errors):
            raise ValidationError(errors)
        return ret


class TaskBulkListSerializer(BulkListSerializer):
    def update(self, queryset, all_validated_data):
        while {} in all_validated_data:
            all_validated_data.remove({})
        id_attr = getattr(self.child.Meta, 'update_lookup_field', 'uuid')
        all_validated_data_by_id = {str(i.pop(id_attr)): i for i in all_validated_data}
        if not all(bool(i) and not inspect.isclass(i) for i in all_validated_data_by_id):
            raise ValidationError('')
        objects_to_update = queryset.filter(
            **{
                f'{id_attr}__in': all_validated_data_by_id.keys(),
            }
        )

        # Check this first: with no matching users there is no company user to read below.
        if len(all_validated_data_by_id) != objects_to_update.count():
            raise ValidationError({'details': gettext('Could not find all objects to update.')})

        company_user = objects_to_update.first()
        # check if all users are activated if not place different in list which will make the set.count different than 1
        lista = set([x['is_activated'] for x in all_validated_data])
        if USER_STATUS_ACTIVE in lista and len(lista) == 1:
            company_user.company.validate_remaining_licences(objects_to_update.count())

        all_validated_data_by_id_for_email = copy.deepcopy(all_validated_data_by_id)
        for items in objects_to_update:
            all_validated_data_by_id_for_email[str(items.uuid)]['previous_is_activated'] = (
                items.is_activated
            )
        responses = {}

        if 'activation_date' in self.context:
            res = activate_users.apply_async([all_validated_data_by_id])
            responses['user_response'] = res.get()
            da = self.context['activation_date']
            crontab, created = CrontabSchedule.objects.get_or_create(
                minute=da.minute,
                hour=da.hour,
                day_of_month=da.day,
                month_of_year=da.month,
                timezone=pytz.timezone('UTC'),
            )

            task, created = PeriodicTask.objects.get_or_create(
                name='crontab' + str(crontab.id),
                defaults={
                    'crontab': crontab,
                    'task': 'users.tasks.send_emails',
                    'one_off': True,
                    'expires': da + datetime.timedelta(days=30),
                    'args': (json.dumps([all_validated_data_by_id_for_email])),
                },
            )
            if created:
                responses['email_response'] = 'Email scheduled for sending'

            # FIXME integrate with rabbit mq by provind queue, exchange and routing key in option ... can be done later
        else:
            res = chain(
                activate_users.s(all_validated_data_by_id),
                send_emails.si(all_validated_data_by_id_for_email),
            )()
            email_response = res.get()
            user_response = res.parent.get()
            responses['user_response'] = user_response
            responses['email_response'] = email_response

        return responses


class UserActivationSerializer(serializers.ModelSerializer, BulkSerializerMixin):
    uuid = serializers.UUIDField()

    def validate(self, data):
        # Skip the logged in user's own entry, so nobody can change their own activation.
        if self.context['request'].user.uuid == data.get('uuid'):
            return {}
        return data

    class Meta:
        model = AuthUser
        exclude = ('password',)
        list_serializer_class = TaskBulkListSerializer


class CompanyBulkDeleteSerializer(serializers.ModelSerializer, BulkSerializerMixin):
    uuid = serializers.UUIDField()

    class Meta:
        model = Company
        fields = '__all__'
        list_serializer_class = BulkListSerializer


class DashboardScale(Enum):
    Monthly = 'monthly'
    Weekly = 'weekly'


class DashboardDataSerializer(serializers.Serializer):
    scale = serializers.CharField(max_length=10)
    offset = serializers.CharField(max_length=32, required=False)
    scales = [DashboardScale.Monthly.value, DashboardScale.Weekly.value]

    def validate_scale(self, value):
        if value not in self.scales:
            raise ValidationError('Invalid scale query parameter.')
        return value


class ContactSerializer(serializers.Serializer):
    contactContent = serializers.CharField()


class CompanyHistoryInner(serializers.ModelSerializer):
    def __init__(self, model, *args, fields='__all__', **kwargs):
        self.Meta.model = model
        self.Meta.fields = fields
        super().__init__()

    class Meta:
        pass


class TimeZoneSerializer(serializers.Serializer):
    timezone = serializers.CharField(max_length=100)
    closest_city = serializers.CharField(max_length=40)
    gmt = serializers.CharField(max_length=100)


class SessionMemoSerializer(serializers.ModelSerializer):
    session = serializers.SlugRelatedField(queryset=Session.objects.all(), slug_field='uuid')

    class Meta:
        model = SessionMemo
        fields = ('user', 'session', 'memo')
        read_only_fields = ['user']

    def validate(self, data):
        data['user'] = self.context['request'].user
        return data

    def get_or_create(self):
        data = self.validated_data.copy()
        search = {}
        search['session'] = data.pop('session')
        search['user'] = self.context['request'].user

        return SessionMemo.objects.get_or_create(**search, defaults=data)


class CompanyIpListSerializer(serializers.ModelSerializer):
    company = serializers.SlugRelatedField(
        slug_field='uuid', queryset=Company.objects.all(), read_only=False, required=False
    )

    def validate(self, value):
        ip_count = CompanyIpList.objects.filter(company__uuid=value['company'].uuid).count()
        if self.context['request'].method == 'POST' and ip_count >= settings.IP_WHITELIST_COUNT:
            raise ValidationError(_('IP whitelist count exceeded limit.'), code='invalid')
        return value

    class Meta:
        model = CompanyIpList
        fields = (
            'id',
            'company',
            'company_id',
            'ip_address',
        )


def _normalize_ip(value):
    """Return a comparable form of an IP text, so IPv6 spellings of one address match.

    "2001:DB8:0:0:0:0:0:1" and "2001:db8::1" give the same result, and an IPv4 mapped
    address such as "::ffff:10.0.0.1" matches "10.0.0.1". Text that is not an IP
    address is returned as is, so it only matches an identical entry.
    """
    text = (value or '').strip()
    try:
        address = ipaddress.ip_address(text)
    except ValueError:
        return text
    if address.version == 6 and address.ipv4_mapped:
        return str(address.ipv4_mapped)
    return str(address)


def check_ip(self, company_id, request):
    if company_id:
        company_ip_list = CompanyIpList.objects.filter(company_id=company_id).values_list(
            'ip_address', flat=True
        )
        x_forwarded_for = request.META.get('HTTP_X_FORWARDED_FOR')
        ip = x_forwarded_for.split(',')[0] if x_forwarded_for else request.META.get('REMOTE_ADDR')
        allowed = {_normalize_ip(item) for item in company_ip_list}
        if len(allowed) != 0 and _normalize_ip(ip) not in allowed:
            return False
    return True


# class CreateSessionMemoSerializer(serializers.ModelSerializer):
#     session__uuid = serializers.UUIDField()
#
#     def validate(self,data):
#         if "user" not in data:
#             data["user"] = self.context["request"].user
#         if "session" not in data:
#             session = Session.objects.get(uuid=self.context["lookup"])
#             data["session"] = session
#         return data
#
#     class Meta:
#         model = SessionMemo
#         fields = ("session__uuid", "user", "memo")
#         read_only_fields = ["user",]
#
#     def create(self, validated_data):
#         instance = self.Meta.model.objects.create(user= self.context["request"].user, **validated_data)
#         return instance
#
#
