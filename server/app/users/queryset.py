from django.db import models, transaction

from api.utils import SafeDeleteHelper


class SoftDeleteQuerySet(models.QuerySet):
    """
    I removed all implementation from queryset delete and replaced it
    with SafeDelete work so hard delete wont work anymore
    """

    # Set by SoftDeleteUserManager.get_queryset. Only querysets built from
    # all_objects may call only_deleted. In qs1 | qs2 the flag comes from qs1.
    deleted_also = False

    def _clone(self):
        clone = super()._clone()
        clone.deleted_also = self.deleted_also
        return clone

    def delete(self, using=None):

        using = using or 'default'

        assert self.query.can_filter(), "Cannot use 'limit' or 'offset' with delete."

        if self._fields is not None:
            raise TypeError('Cannot call delete() after .values() or .values_list()')

        helper_object = SafeDeleteHelper(using=using, delete_type='soft_delete')
        return helper_object.execute(self)

    def undelete(self, using=None):
        using = using or 'default'

        assert self.query.can_filter(), "Cannot use 'limit' or 'offset' with delete."

        try:
            if self._fields is not None:
                raise TypeError(
                    'Cannot call delete() after .values() or\
                                .values_list()'
                )
        except AttributeError:
            pass

        helper_object = SafeDeleteHelper(using=using, delete_type='soft_undelete')
        return helper_object.execute(self)

    @transaction.atomic
    def hard_delete(self, using=None):
        using = using or 'default'

        assert self.query.can_filter(), "Cannot use 'limit' or 'offset' with delete."

        try:
            if self._fields is not None:
                raise TypeError(
                    'Cannot call delete() after .values() or\
                                  .values_list()'
                )
        except AttributeError:
            pass
        helper = SafeDeleteHelper(using=using, delete_type='hard_delete')
        helper.execute(self)

    def only_deleted(self):
        if self.deleted_also:
            return self.exclude(is_deleted=False)
        raise ValueError('only_deleted can only be called with all_objects')
