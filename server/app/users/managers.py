from django.contrib.auth.models import UserManager

from .queryset import SoftDeleteQuerySet

class SoftDeleteUserManager(UserManager):
    def __init__(self, *args, **kwargs):
        self.deleted_also = kwargs.pop('deleted_also', False)
        super(SoftDeleteUserManager, self).__init__(*args, **kwargs)

    def get_queryset(self):
        if self.deleted_also:
            return SoftDeleteQuerySet(self.model)
        return SoftDeleteQuerySet(self.model).filter(is_deleted=False)

    def only_deleted(self):
        if self.deleted_also:
            return self.exclude(is_deleted=False)
        raise ValueError('only_deleted can only be called with all_objects')




