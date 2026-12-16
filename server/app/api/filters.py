import uuid

from django.contrib.auth import get_user_model
from django_filters.rest_framework import Filter, FilterSet, filters
from rest_framework.exceptions import ValidationError

from users.models import Session

from .models import Company


class ListFilter(Filter):
    def filter(self, qs, value):
        if not value:
            return qs
        self.lookup_expr = 'in'
        values = value.split(',')
        for item in values:
            try:
                uuid.UUID(item)
            except ValueError as err:
                raise ValidationError(
                    {self.field_name: [f'"{item}" is not a valid UUID.']}
                ) from err
        return super().filter(qs, values)


class CompanyIdFilter(FilterSet):
    uuid = ListFilter()

    class Meta:
        model = Company
        fields = [
            'uuid',
        ]


class UserIdFilter(FilterSet):
    uuid = ListFilter()

    class Meta:
        model = get_user_model()
        fields = [
            'uuid',
        ]


class SessionFilter(FilterSet):
    manager_id__uuid = filters.UUIDFilter(field_name='manager_id__uuid', method='manager_id_method')
    subordinate_id__uuid = filters.UUIDFilter(
        field_name='subordinate_id__uuid', method='subordinate_id_method'
    )

    def manager_id_method(self, queryset, name, value):
        return queryset.filter(**{name: value, 'subordinate_id': self.request.user})

    def subordinate_id_method(self, queryset, name, value):
        return queryset.filter(**{name: value, 'manager_id': self.request.user})

    class Meta:
        model = Session
        fields = ['manager_id__uuid', 'subordinate_id__uuid']
