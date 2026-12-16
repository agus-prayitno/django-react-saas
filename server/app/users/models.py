import os
import uuid as uuid

from django.conf import settings
from django.contrib.auth.models import AbstractUser
from django.contrib.auth.validators import UnicodeUsernameValidator
from django.core.files.storage import default_storage
from django.db import models
from django.utils.translation import gettext_lazy as _
from rest_framework.exceptions import ValidationError

from api.models import Company, SoftDeleteModel

photos_storage = default_storage


def upload_to_original(instance, filename):
    return os.path.join('', os.path.join('original', filename))


def upload_to_thumbnail_big(instance, filename):
    return os.path.join('', os.path.join('thumbnail_big', filename))


def upload_to_thumbnail_small(instance, filename):
    return os.path.join('', os.path.join('thumbnail_small', filename))


def image_file_validator(file):
    valid = ['.gif', '.png', '.jpg', '.jpeg', '.heic']
    extension = os.path.splitext(file.name)[1].lower()
    if extension not in valid:
        raise ValidationError(
            'Upload a valid image. The file you uploaded was either not an image or a corrupted image.'
        )


USER_STATUS_NOT_YET_ACTIVE = 'not_yet_active'
USER_STATUS_ACTIVE = 'active'
USER_STATUS_DEACTIVATED = 'deactivated'


class AuthUser(SoftDeleteModel, AbstractUser):
    GENDER_CHOICES = (
        ('M', _('Male')),
        ('F', _('Female')),
    )

    ACTIVATION_CHOICES = (
        (USER_STATUS_NOT_YET_ACTIVE, _('Not Yet Activated')),
        (USER_STATUS_ACTIVE, _('Activated')),
        (USER_STATUS_DEACTIVATED, _('Deactivated')),
    )

    LOCK_CHOICES = (('LOCKED', _('Account Locked')), ('UNLOCKED', _('Account Unlocked')))

    password = models.CharField(_('Password'), max_length=128, blank=True, null=True)
    company = models.ForeignKey(
        Company, on_delete=models.SET_NULL, related_name='employees', null=True
    )
    username_validator = UnicodeUsernameValidator()
    uuid = models.UUIDField(default=uuid.uuid4, editable=False)
    username = models.CharField(
        _('Username'),
        max_length=254,
        unique=True,
        help_text=_('Required. 254 characters or fewer. Letters, digits and @/./+/-/_ only.'),
        validators=[username_validator],
        error_messages={'unique': _('A user with that username already exists.')},
        blank=True,
    )

    email = models.EmailField(
        _('Email'),
        unique=True,
        error_messages={'unique': _('A user with that email already exists.')},
    )
    employee_id = models.CharField(_('Employee ID'), max_length=25, blank=True, null=True)
    first_name_kana = models.CharField(_('First Name'), max_length=50, blank=True, null=True)
    last_name_kana = models.CharField(_('Last Name'), max_length=50, blank=True, null=True)
    timezone = models.CharField(_('Timezone'), max_length=100, default='Asia/Tokyo')
    language = models.CharField(
        _('Language'), max_length=50, choices=settings.LANGUAGES, blank=True, null=False
    )

    gender = models.CharField(
        _('Gender'), max_length=1, choices=GENDER_CHOICES, blank=True, null=True
    )
    department = models.CharField(
        _('Department'),
        max_length=150,
        blank=True,
        null=True,
    )
    job_title = models.CharField(
        _('Job Title'),
        max_length=100,
        blank=True,
        null=True,
    )
    birth_date = models.DateField(
        _('Birth Date'),
        blank=True,
        null=True,
    )
    hiring_date = models.DateField(
        _('Hiring Date'),
        blank=True,
        null=True,
    )
    memo = models.TextField(
        _('Memo'),
        blank=True,
        null=True,
    )
    registration_photo = models.FileField(
        _('Registration Photo'),
        blank=True,
        null=True,
        storage=photos_storage,
        upload_to=upload_to_original,
        validators=[image_file_validator],
    )
    registration_photo_thumbnail1 = models.FileField(
        _('Registration Photo Thumbnail 1'),
        blank=True,
        null=True,
        storage=photos_storage,
        upload_to=upload_to_thumbnail_big,
        validators=[image_file_validator],
    )
    registration_photo_thumbnail2 = models.FileField(
        _('Registration Photo Thumbnail 2'),
        blank=True,
        null=True,
        storage=photos_storage,
        upload_to=upload_to_thumbnail_small,
        validators=[image_file_validator],
    )
    is_activated = models.CharField(
        choices=ACTIVATION_CHOICES, max_length=20, default=USER_STATUS_NOT_YET_ACTIVE
    )
    old_email = models.EmailField(null=True, blank=True)
    no_login_attempt = models.IntegerField(_('Number of login attempts'), default=0)
    lock_status = models.CharField(
        _('Account lock status'), max_length=10, choices=LOCK_CHOICES, default='UNLOCKED'
    )

    def __str__(self):
        if self.last_name and self.first_name:
            return self.last_name + ' ' + self.first_name
        else:
            return self.username

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=['employee_id', 'company'], name='unique_employee_id_in_company'
            )
        ]


class BaseModel(models.Model):
    created_date = models.DateTimeField(auto_now_add=True)
    modified_date = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True


class Hierarchy(BaseModel):  # noqa: DJ008 (no __str__ yet, none of the code or admin displays this model)
    STATUSES = (
        ('sent', _('Sent')),
        ('approved', _('Approved')),
        ('rejected', _('Rejected')),
    )
    manager = models.ForeignKey(
        AuthUser, blank=True, null=True, on_delete=models.PROTECT, related_name='hierarchy_manager'
    )
    subordinate = models.ForeignKey(
        AuthUser,
        blank=True,
        null=True,
        on_delete=models.PROTECT,
        related_name='hierarchy_subordinate',
    )
    requester = models.ForeignKey(
        AuthUser, blank=True, null=True, on_delete=models.PROTECT, related_name='hierarchy_status'
    )
    status = models.CharField(choices=STATUSES, max_length=10)
    uuid = models.UUIDField(default=uuid.uuid4, editable=False)

    class Meta:
        permissions = (
            ('change_status', 'Change status'),
            ('reject_request', 'Reject request'),
            ('approve_request', 'Approve request'),
        )


class Session(models.Model):  # noqa: DJ008 (no __str__ yet, none of the code or admin displays this model)
    RATING_CHOICES = (
        (1, 1),
        (2, 2),
        (3, 3),
        (4, 4),
        (5, 5),
    )
    subordinate_id = models.ForeignKey(
        AuthUser,
        on_delete=models.CASCADE,
        related_name='subordinate_sessions',
        null=True,
        blank=True,
    )
    manager_id = models.ForeignKey(
        AuthUser, on_delete=models.CASCADE, related_name='manager_sessions', null=True, blank=True
    )
    date = models.DateTimeField(
        _('Date'),
    )
    length = models.IntegerField(
        _('Session Length'),
        null=True,
        blank=True,
    )
    subordinate_rating = models.IntegerField(
        _('Subordinate Rating'), choices=RATING_CHOICES, null=True, blank=True
    )
    uuid = models.UUIDField(default=uuid.uuid4, editable=False)


class SessionMemo(models.Model):  # noqa: DJ008 (no __str__ yet, none of the code or admin displays this model)
    session = models.ForeignKey(Session, related_name='memo_session', on_delete=models.CASCADE)
    user = models.ForeignKey(AuthUser, related_name='memo_user', on_delete=models.DO_NOTHING)
    memo = models.TextField(
        max_length=10000000, null=True, blank=True
    )  # max for postgresql is 10.485.761
    uuid = models.UUIDField(default=uuid.uuid4, editable=False)

    class Meta:
        unique_together = ['user', 'session']
