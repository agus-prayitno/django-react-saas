import secrets
from collections import Counter
from operator import attrgetter
from typing import TYPE_CHECKING, cast

import six
from django.conf import settings
from django.contrib.admin.utils import NestedObjects
from django.contrib.auth import get_user_model
from django.contrib.auth.tokens import PasswordResetTokenGenerator
from django.contrib.sites.models import Site
from django.core.exceptions import FieldDoesNotExist
from django.core.mail import EmailMessage
from django.db import models, transaction
from django.db.models import signals, sql
from django.template.loader import render_to_string
from django.utils.encoding import force_str
from django.utils.http import int_to_base36

if TYPE_CHECKING:
    from users.models import AuthUser


def request_user(request) -> AuthUser:
    """The logged in user of a request, typed as AuthUser.

    django-stubs types `request.user` as `AbstractBaseUser`, which has no `groups` or `company`.
    Call this on views behind IsAuthenticated, where the user is never anonymous.
    """
    return cast('AuthUser', request.user)


class MailAdapter:
    def __init__(self, request):
        self.request = request

    def __format_email_subject(self, subject):
        site = Site.objects.get_current()
        prefix = f'[{site.name}] '
        return site.name, prefix + force_str(subject)

    def render_mail(self, template, subject, to_email, context, from_email):
        current_site, subject = self.__format_email_subject(subject)
        bodies = {}
        context['current_site'] = current_site
        bodies['html'] = render_to_string(template, context).strip()

        msg = EmailMessage(subject, bodies['html'], from_email, [to_email])
        msg.content_subtype = 'html'
        return msg

    def send_mail(
        self,
        template,
        subject,
        email,
        context,
        from_email=settings.FROM_EMAIL,
    ):
        msg = self.render_mail(template, subject, email, context, from_email)
        msg.send()


def user_pk_to_url_str(user):
    """
    This should return a string.
    """

    User = get_user_model()
    if issubclass(type(User._meta.get_field('uuid')), models.UUIDField):
        if isinstance(user.uuid, six.string_types):
            return user.uuidpk

        return user.uuid.hex

    ret = user.uuid
    if isinstance(ret, six.integer_types):
        ret = int_to_base36(user.uuid)
    return str(ret)


class SafeDeleteHelper:
    def __init__(self, using='default', delete_type='soft_delete'):
        self.using = using
        self.delete_type = delete_type

    def collect_objects(self, objs):
        collector = NestedObjects(using=self.using)
        collector.collect(objs)

        if self.delete_type == 'soft_delete':
            collector = self.get_un_soft_deleted_objects(collector)

        return collector

    def get_un_soft_deleted_objects(self, collector):

        for model, instances in collector.data.items():
            try:
                if model._meta.get_field('is_deleted'):
                    collector.data[model] = set(filter(lambda x: not x.is_deleted, instances))
            except FieldDoesNotExist:
                # if we delete it the field wont exist in model anymore so we do nothing hence the pass
                pass
        return collector

    def sort_all_objects(self, collector):
        for model, instances in collector.data.items():
            collector.data[model] = sorted(instances, key=attrgetter('pk'))
        collector.sort()

    def sql_model_wise_batch_update(self, model, instances, deleted=False):
        for instance in instances:
            query = sql.UpdateQuery(model)
            if deleted:  # if we delete
                if hasattr(instance, 'old_email') and instance.email:
                    hexkey = secrets.token_hex(5)
                    query.update_batch(
                        [instance.pk],
                        {
                            'is_deleted': deleted,
                            'email': hexkey + instance.email,
                            'username': hexkey + instance.email,
                            'old_email': instance.email,
                        },
                        self.using,
                    )
                else:
                    query.update_batch([instance.pk], {'is_deleted': deleted}, self.using)
            else:  # if we restore
                if hasattr(instance, 'old_email'):
                    query.update_batch(
                        [instance.pk],
                        {
                            'is_deleted': deleted,
                            'email': instance.old_email,
                            'username': instance.old_email,
                            'old_email': '',
                        },
                        self.using,
                    )
                else:
                    query.update_batch([instance.pk], {'is_deleted': deleted}, self.using)

    def sql_hard_delete(self, model, instances):
        query = sql.DeleteQuery(model)
        query.delete_batch([obj.pk for obj in instances], self.using)

    def send_signal(self, model, instances, signal_type):
        if not model._meta.auto_created:
            for obj in instances:
                if signal_type.__contains__('save'):
                    getattr(signals, signal_type).send(
                        sender=model, instance=obj, created=False, using=self.using
                    )
                else:
                    getattr(signals, signal_type).send(sender=model, instance=obj, using=self.using)

    @transaction.atomic
    def execute(self, objs):
        if not objs:
            return None

        collector = self.collect_objects(objs)
        self.sort_all_objects(collector)
        deleted_counter = Counter()
        if self.delete_type == 'hard_delete':
            return collector.delete()
        for model, instances in six.iteritems(collector.data):
            if self.delete_type == 'soft_delete':
                self.send_signal(model, instances, 'pre_delete')
            else:
                self.send_signal(model, instances, 'pre_save')
            try:
                if self.delete_type == 'soft_delete':
                    self.sql_model_wise_batch_update(model, instances, deleted=True)
                else:
                    self.sql_model_wise_batch_update(model, instances, deleted=False)
                deleted_counter[model._meta.model_name] += len(instances)
            except FieldDoesNotExist:
                self.sql_hard_delete(model, instances)
                deleted_counter[model._meta.model_name] += len(instances)

            if self.delete_type == 'soft_delete':
                self.send_signal(model, instances, 'post_delete')
            else:
                self.send_signal(model, instances, 'post_save')
        return sum(deleted_counter.values()), dict(deleted_counter)


class TokenGenerator(PasswordResetTokenGenerator):
    def generate_token(self, user):
        return super().make_token(user)

    def _make_hash_value(self, user, timestamp):
        email = '' if user.email is None else user.email
        return str(user.pk) + user.password + str(email) + str(timestamp)


default_token_generator = TokenGenerator()
