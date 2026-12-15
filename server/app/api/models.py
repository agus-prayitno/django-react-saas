import uuid as uuid

from django.db import models
from django.db import (router, transaction)
from django.db.models.signals import pre_save
from django.utils.translation import gettext_lazy as _
from rest_framework.exceptions import ValidationError
from simple_history.models import HistoricalRecords

from api.utils import SafeDeleteHelper
from users.managers import SoftDeleteUserManager
from django.core.validators import validate_ipv4_address,validate_ipv6_address

def ip_validator(ip):
    try:
        validate_ipv4_address(ip)
    except ValidationError:
        try:
            validate_ipv6_address(ip)
        except ValidationError:
            raise ValidationError(_('Enter a valid IPv4 or IPv6 address.'), code='invalid')

class SoftDeleteModel(models.Model):
    is_deleted = models.BooleanField(default=False)
    objects = SoftDeleteUserManager()
    all_objects = SoftDeleteUserManager(deleted_also=True)

    @transaction.atomic
    def delete(self, using=None, keep_parents=False):
        using = using or router.db_for_write(self.__class__, instance=self)
        helper = SafeDeleteHelper(using=using, delete_type='soft_delete')
        return helper.execute([self])

    @transaction.atomic
    def undelete(self, using=None):
        using = using or router.db_for_write(self.__class__, instance=self)
        helper = SafeDeleteHelper(using=using, delete_type='soft_undelete')
        return helper.execute([self])

    @transaction.atomic
    def hard_delete(self, using=None):
        using = using or router.db_for_write(self.__class__, instance=self)
        helper = SafeDeleteHelper(using=using, delete_type='hard_delete')
        return helper.execute([self])

    class Meta:
        abstract = True


class Company(SoftDeleteModel):
    name = models.CharField(_('Company Name'), max_length=150, )
    from_date = models.DateField(_('Start Date'), )
    to_date = models.DateField(_('Expiration Date'), null=True, blank=True)
    volume = models.IntegerField(_('Number of User'), )
    order_id = models.TextField(_('Sales Manager Order ID'), null=False, blank=True)
    uuid = models.UUIDField(default=uuid.uuid4, editable=False)
    skip_update_mail = models.BooleanField(default=False)
    history = HistoricalRecords()
    enable_login_uuid = models.BooleanField(default=False)

    def validate_remaining_licences(self, extra_employees=0):
        current_employees = self.employees.filter(is_activated='active').count()
        if current_employees + extra_employees > self.volume:
            raise ValidationError({"details": _("Account maximum of {volume} exceeded").format(volume=self.volume)})
        return self.volume - current_employees

    def __str__(self):
        return self.name

    def pre_save(sender, instance, **kwargs):
        if instance.id:
            volume = Company.all_objects.get(id=instance.id).volume
            return volume
        else:
            return instance.volume

class CompanyIpList(models.Model):
    company = models.ForeignKey(Company, on_delete=models.SET_NULL, related_name='ip_list', null=True)
    ip_address = models.CharField(_('Ip _address'), max_length=15, validators=[ip_validator] )

    class Meta:
        unique_together = ['company', 'ip_address']

pre_save.connect(Company.pre_save, Company, dispatch_uid="api.models.Company")
