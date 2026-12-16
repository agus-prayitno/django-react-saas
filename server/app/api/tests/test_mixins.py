import datetime
import uuid
from types import SimpleNamespace

from django.test import TestCase
from rest_framework import serializers
from rest_framework.exceptions import ValidationError
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import AllowAny, BasePermission
from rest_framework.response import Response
from rest_framework.test import APIRequestFactory

from api import mixins
from api.models import Company


def make_company(name, volume=1):
    return Company.objects.create(name=name, from_date=datetime.date.today(), volume=volume)


class CompanyBulkSerializer(mixins.BulkSerializerMixin, serializers.ModelSerializer):
    uuid = serializers.UUIDField()

    class Meta:
        model = Company
        fields = ('uuid', 'name', 'volume', 'from_date')
        list_serializer_class = mixins.BulkListSerializer


class BulkSerializerMixinTests(TestCase):
    def payload(self, company):
        return {
            'uuid': str(company.uuid),
            'name': company.name,
            'volume': 4,
            'from_date': str(company.from_date),
        }

    def validated(self, method, company):
        view = SimpleNamespace(request=SimpleNamespace(method=method))
        serializer = CompanyBulkSerializer(
            data=[self.payload(company)], many=True, context={'view': view}
        )
        self.assertTrue(serializer.is_valid(), serializer.errors)
        return serializer.validated_data[0]

    def test_a_put_keeps_the_identifier_as_it_was_sent(self):
        company = make_company('A')
        self.assertEqual(self.validated('PUT', company)['uuid'], str(company.uuid))

    def test_a_patch_keeps_the_identifier_as_it_was_sent(self):
        company = make_company('A')
        self.assertEqual(self.validated('PATCH', company)['uuid'], str(company.uuid))

    def test_a_post_uses_the_normal_validated_identifier(self):
        company = make_company('A')
        self.assertEqual(self.validated('POST', company)['uuid'], company.uuid)


class BulkListSerializerTests(TestCase):
    def serializer(self):
        return CompanyBulkSerializer(many=True)

    def test_update_changes_every_listed_object(self):
        a, b = make_company('A'), make_company('B')
        result = self.serializer().update(
            Company.objects.all(),
            [
                {'uuid': a.uuid, 'volume': 5},
                {'uuid': b.uuid, 'volume': 6},
            ],
        )
        self.assertEqual(len(result), 2)
        a.refresh_from_db()
        b.refresh_from_db()
        self.assertEqual((a.volume, b.volume), (5, 6))

    def test_update_finds_objects_when_the_identifier_is_a_string(self):
        a = make_company('A')
        self.serializer().update(Company.objects.all(), [{'uuid': str(a.uuid), 'volume': 5}])
        a.refresh_from_db()
        self.assertEqual(a.volume, 5)

    def test_update_rejects_an_empty_identifier(self):
        with self.assertRaises(ValidationError):
            self.serializer().update(Company.objects.all(), [{'uuid': '', 'volume': 5}])

    def test_update_rejects_an_object_that_cannot_be_found(self):
        a = make_company('A')
        items = [{'uuid': a.uuid, 'volume': 5}, {'uuid': uuid.uuid4(), 'volume': 6}]
        with self.assertRaises(ValidationError):
            self.serializer().update(Company.objects.all(), items)
        a.refresh_from_db()
        self.assertEqual(a.volume, 1)


class OnlyFirst(mixins.BulkUpdateModelMixin, GenericAPIView):
    queryset = Company.objects.all()
    serializer_class = CompanyBulkSerializer
    permission_classes = [AllowAny]  # test only view, no login needed
    authentication_classes = []

    def put(self, request, *args, **kwargs):
        return self.bulk_update(request, *args, **kwargs)

    def patch(self, request, *args, **kwargs):
        return self.partial_bulk_update(request, *args, **kwargs)


class BulkUpdateModelMixinTests(TestCase):
    def setUp(self):
        self.factory = APIRequestFactory()
        self.view = OnlyFirst.as_view()

    def test_a_request_without_a_lookup_value_has_no_single_object(self):
        view = OnlyFirst()
        view.kwargs = {}
        self.assertIsNone(view.get_object())

    def test_a_request_with_a_lookup_value_finds_that_object(self):
        company = make_company('A')
        view = OnlyFirst()
        view.kwargs = {'pk': company.pk}
        view.request = self.factory.get('/')
        self.assertEqual(view.get_object(), company)

    def test_perform_bulk_update_saves_the_serializer(self):
        class Saved:
            def save(self):
                return 'saved'

        self.assertEqual(OnlyFirst().perform_bulk_update(Saved()), 'saved')

    def test_a_full_bulk_update_saves_the_new_values_and_returns_200(self):
        company = make_company('A')
        body = [
            {
                'uuid': str(company.uuid),
                'name': 'A2',
                'volume': 8,
                'from_date': str(company.from_date),
            }
        ]
        response = self.view(self.factory.put('/', body, format='json'))
        self.assertEqual(response.status_code, 200, response.data)
        company.refresh_from_db()
        self.assertEqual((company.name, company.volume), ('A2', 8))

    def test_a_partial_bulk_update_changes_only_the_sent_fields_and_returns_200(self):
        company = make_company('A')
        body = [{'uuid': str(company.uuid), 'volume': 9}]
        response = self.view(self.factory.patch('/', body, format='json'))
        self.assertEqual(response.status_code, 200, response.data)
        company.refresh_from_db()
        self.assertEqual((company.name, company.volume), ('A', 9))

    def test_a_bulk_update_changes_several_objects_at_once(self):
        a, b = make_company('A'), make_company('B')
        body = [{'uuid': str(a.uuid), 'volume': 5}, {'uuid': str(b.uuid), 'volume': 6}]
        response = self.view(self.factory.patch('/', body, format='json'))
        self.assertEqual(response.status_code, 200, response.data)
        a.refresh_from_db()
        b.refresh_from_db()
        self.assertEqual((a.volume, b.volume), (5, 6))

    def test_invalid_data_is_rejected_with_400(self):
        company = make_company('A')
        body = [
            {
                'uuid': str(company.uuid),
                'name': 'A',
                'volume': 'many',
                'from_date': str(company.from_date),
            }
        ]
        response = self.view(self.factory.put('/', body, format='json'))
        self.assertEqual(response.status_code, 400)


class NarrowToFirst:
    def filter_queryset(self, request, queryset, view):
        return queryset.filter(name='A')


class DenyEverything(BasePermission):
    def has_permission(self, request, view):
        return True

    def has_object_permission(self, request, view, obj):
        return False


class UnfilteredDestroyView(mixins.BulkDestroyModelMixin):
    queryset = Company.objects.all()
    permission_classes = [AllowAny]  # test only view, no login needed
    authentication_classes = []

    def delete(self, request, *args, **kwargs):
        return self.bulk_destroy(request, *args, **kwargs)


class FilteredDestroyView(UnfilteredDestroyView):
    filter_backends = [NarrowToFirst]


class GuardedDestroyView(FilteredDestroyView):
    permission_classes = [DenyEverything]


class BulkDestroyModelMixinTests(TestCase):
    def setUp(self):
        self.factory = APIRequestFactory()
        self.a = make_company('A')
        self.b = make_company('B')

    def delete(self, view):
        return view.as_view()(self.factory.delete('/'))

    def test_nothing_is_deleted_when_no_filter_narrowed_the_list(self):
        response = self.delete(UnfilteredDestroyView)
        self.assertEqual(response.status_code, 400)
        self.assertEqual(Company.objects.count(), 2)

    def test_only_the_filtered_objects_are_deleted(self):
        response = self.delete(FilteredDestroyView)
        self.assertEqual(response.status_code, 204)
        self.assertEqual(list(Company.objects.values_list('name', flat=True)), ['B'])

    def test_object_permissions_are_checked_before_each_delete(self):
        response = self.delete(GuardedDestroyView)
        self.assertEqual(response.status_code, 403)
        self.assertEqual(Company.objects.count(), 2)


class FindOrNothingView(mixins.GetUserOrEmptyMixing):
    queryset = Company.objects.all()
    lookup_field = 'uuid'
    permission_classes = [AllowAny]  # test only view, no login needed
    authentication_classes = []

    def get(self, request, uuid):
        obj = self.get_object()
        return Response({'found': obj is not None})


class GetUserOrEmptyMixingTests(TestCase):
    def get(self, value):
        request = APIRequestFactory().get('/')
        return FindOrNothingView.as_view()(request, uuid=value)

    def test_an_existing_object_is_found(self):
        company = make_company('A')
        self.assertTrue(self.get(str(company.uuid)).data['found'])

    def test_an_unknown_object_gives_nothing_instead_of_an_error(self):
        response = self.get(str(uuid.uuid4()))
        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.data['found'])

    def test_a_malformed_identifier_gives_nothing_instead_of_an_error(self):
        response = self.get('not-a-uuid')
        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.data['found'])
