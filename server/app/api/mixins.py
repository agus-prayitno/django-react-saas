import inspect

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.generics import GenericAPIView
from rest_framework.response import Response
from rest_framework.serializers import ListSerializer
from django.utils.translation import gettext as _

class BulkListSerializer(ListSerializer):
    update_lookup_field = 'uuid'

    def update(self, queryset, all_validated_data):
        id_attr = getattr(self.child.Meta, 'update_lookup_field', 'uuid')

        all_validated_data_by_id = {
            i.pop(id_attr): i
            for i in all_validated_data
        }

        if not all((bool(i) and not inspect.isclass(i)
                    for i in all_validated_data_by_id.keys())):
            raise ValidationError('')
        # A PUT or PATCH keeps the identifier as the client sent it (a string), while the objects
        # carry a UUID. Compare both as strings so every object finds its data.
        all_validated_data_by_id = {str(key): value for key, value in all_validated_data_by_id.items()}
        objects_to_update = queryset.filter(**{
            '{}__in'.format(id_attr): all_validated_data_by_id.keys(),
        })

        if len(all_validated_data_by_id) != objects_to_update.count():
            raise ValidationError(_('Could not find all objects to update.'))

        updated_objects = []

        for obj in objects_to_update:
            obj_id = getattr(obj, id_attr)
            obj_validated_data = all_validated_data_by_id.get(str(obj_id))
            updated_objects.append(self.child.update(obj, obj_validated_data))

        return updated_objects


class BulkSerializerMixin(object):
    def to_internal_value(self, data):
        ret = super(BulkSerializerMixin, self).to_internal_value(data)

        id_attr = getattr(self.Meta, 'update_lookup_field', 'uuid')
        request_method = getattr(getattr(self.context.get('view'), 'request'), 'method', '')
        if all((isinstance(self.root, BulkListSerializer), id_attr, request_method in ('PUT', 'PATCH'))):
            id_field = self.fields[id_attr]
            id_value = id_field.get_value(data)

            ret[id_attr] = id_value
        return ret

class BulkUpdateModelMixin(object):

    def get_object(self):
        lookup_url_kwarg = self.lookup_url_kwarg or self.lookup_field
        if lookup_url_kwarg in self.kwargs:
            return super(BulkUpdateModelMixin, self).get_object()
        return

    def bulk_update(self, request, *args, **kwargs):
        partial = kwargs.pop('partial', False)


        serializer = self.get_serializer(
            self.filter_queryset(self.get_queryset()),
            data=request.data,
            many=True,
            partial=partial,
        )
        serializer.is_valid(raise_exception=True)
        self.perform_bulk_update(serializer)
        return Response(serializer.data, status=status.HTTP_200_OK)

    def partial_bulk_update(self, request, *args, **kwargs):
        kwargs['partial'] = True
        return self.bulk_update(request, *args, **kwargs)

    def perform_update(self, serializer):
        return serializer.save()

    def perform_bulk_update(self, serializer):
        return self.perform_update(serializer)




class BulkDestroyModelMixin(GenericAPIView):

    def allow_bulk_destroy(self, qs, filtered):
        return qs is not filtered

    def bulk_destroy(self, request, *args, **kwargs):
        qs = self.get_queryset()
        filtered = self.filter_queryset(qs)
        if not self.allow_bulk_destroy(qs, filtered):
            return Response(status=status.HTTP_400_BAD_REQUEST)

        self.perform_bulk_destroy(request, filtered)

        return Response(status=status.HTTP_204_NO_CONTENT)

    def perform_destroy(self, instance):
        instance.delete()

    def perform_bulk_destroy(self, request, objects):
        for obj in objects:
            self.check_object_permissions(request, obj)
            self.perform_destroy(obj)

class FilterRequiredBulkDestroyMixin(BulkDestroyModelMixin):
    """Bulk destroy that refuses to run unless the request names what to delete.

    The filter backends always hand back a new queryset, so the base class check
    (`qs is not filtered`) cannot tell a filtered request from an empty one.
    """
    required_filter_param = 'uuid'

    def allow_bulk_destroy(self, qs, filtered):
        return bool(self.request.query_params.get(self.required_filter_param))


class GetUserOrEmptyMixing(GenericAPIView):
    def get_object(self):
        queryset = self.filter_queryset(self.get_queryset())
        lookup_url_kwarg = self.lookup_url_kwarg or self.lookup_field
        filter_kwargs = {self.lookup_field: self.kwargs[lookup_url_kwarg]}
        try:
            obj = queryset.filter(**filter_kwargs).first()
        except (DjangoValidationError, ValueError):
            # A malformed identifier (for example a bad UUID) means there is no such object.
            obj = None
        self.check_object_permissions(self.request, obj)
        return obj