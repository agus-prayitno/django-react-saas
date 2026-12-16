import codecs
import csv
import datetime
import operator
import uuid
from collections import Counter

import pytz
from babel.dates import get_timezone, get_timezone_gmt, get_timezone_location
from dateutil.relativedelta import relativedelta
from django.conf import settings
from django.contrib.auth.admin import sensitive_post_parameters_m
from django.db import transaction
from django.db.models import Q
from django.db.models.functions import Concat
from django.http import Http404, HttpRequest, HttpResponse
from django.shortcuts import get_object_or_404, render
from django.template.defaultfilters import date
from django.utils.timezone import localtime
from django.utils.translation import activate, get_language, ngettext
from django.utils.translation import gettext as _
from django.utils.translation.trans_real import DjangoTranslation
from django.views.i18n import JavaScriptCatalog, JSONCatalog
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import generics, mixins, status
from rest_framework.exceptions import ValidationError
from rest_framework.filters import OrderingFilter, SearchFilter
from rest_framework.generics import (
    CreateAPIView,
    GenericAPIView,
    ListAPIView,
    ListCreateAPIView,
    RetrieveAPIView,
    RetrieveUpdateAPIView,
    RetrieveUpdateDestroyAPIView,
    UpdateAPIView,
)
from rest_framework.pagination import PageNumberPagination
from rest_framework.parsers import JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.settings import api_settings
from rest_framework.views import APIView
from rest_framework.viewsets import GenericViewSet
from rest_framework_simplejwt.exceptions import InvalidToken
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from api.filters import CompanyIdFilter, SessionFilter, UserIdFilter
from api.mixins import BulkUpdateModelMixin, FilterRequiredBulkDestroyMixin
from api.parser import CsvParser
from api.utils import MailAdapter, request_user
from users.models import USER_STATUS_ACTIVE, AuthUser, Hierarchy, Session, SessionMemo
from users.tasks import send_contact_mail, send_emails, send_relationship_approval_mail

from .models import Company, CompanyIpList
from .permissions import (
    CompanyDetailPermission,
    CompanyIpListPermission,
    CompanyPermission,
    CompanyUsersPermission,
    CsvCreatePermission,
    DashboardDefaultPermission,
    HierarchyPermission,
    IpCreatePermission,
    RelationshipPermission,
    SessionMemoPermission,
    SessionPermissionDetail,
    SessionPermissionList,
    StatisticsDataPermission,
    UserBulkActionPermission,
    UserCreatePermission,
    UserDetailPermission,
)
from .serializers import (
    AdminAuthUserSerializer,
    AuthSearchUserSerializer,
    AuthUserPhotoSerializer,
    CompanyBulkDeleteSerializer,
    CompanyHistoryInner,
    CompanyIpListSerializer,
    CompanySerializer,
    ContactSerializer,
    DashboardDataSerializer,
    DashboardScale,
    DjangoTokenSerializer,
    FileSerializer,
    HrAuthUserSerializer,
    LanguageSerializer,
    LoginSerializer,
    LoginWithEmpIdSerializer,
    LowAuthUserSerializer,
    PasswordChangeSerializer,
    PasswordResetConfirmSerializer,
    PasswordResetSerializer,
    ProfileSerializer,
    RequestSerializer,
    SessionMemoSerializer,
    SessionSerializer,
    SessionUpdateSerializer,
    TimeZoneSerializer,
    UnlockPasswordResetSerializer,
    UpdateProfileStatus,
    UserActivationSerializer,
    check_ip,
)


def get_user_or_404(pk):
    """A user by primary key; an unknown or malformed id is a 404, not a crash."""
    try:
        return get_object_or_404(AuthUser, pk=pk)
    except (ValueError, TypeError) as err:
        raise Http404 from err


class CompanyUsersResultsSetPagination(PageNumberPagination):
    page_size = 10
    max_page_size = 100
    page_query_param = 'page_number'
    page_size_query_param = 'results_per_page'


class CompanyIpResultsSetPagination(PageNumberPagination):
    page_size = 20
    max_page_size = 100
    page_query_param = 'page_number'
    page_size_query_param = 'results_per_page'


class CompanyUsers(FilterRequiredBulkDestroyMixin, RetrieveAPIView):
    """Class Based View API for retrieving list of users of a specific company"""

    lookup_field = 'uuid'
    filter_backends = (SearchFilter, OrderingFilter, DjangoFilterBackend)
    ordering = 'employee_id'
    filterset_class = UserIdFilter
    permission_classes = (IsAuthenticated, CompanyUsersPermission)
    pagination_class = CompanyUsersResultsSetPagination
    search_fields = ('first_name', 'last_name', 'email', 'department', 'employee_id')

    def get_serializer_class(self):
        if request_user(self.request).groups.filter(name='demo_admin').exists():
            return AdminAuthUserSerializer
        elif request_user(self.request).groups.filter(name='hr_user').exists():
            return HrAuthUserSerializer
        else:
            return LowAuthUserSerializer

    def get_object(self):
        lookup_url_kwarg = self.lookup_url_kwarg or self.lookup_field
        filter_kwargs = {self.lookup_field: self.kwargs[lookup_url_kwarg]}
        obj = get_object_or_404(Company.objects.all(), **filter_kwargs)
        self.check_object_permissions(self.request, obj)
        return obj

    def get_queryset(self):
        return AuthUser.objects.filter(company=self.get_object())

    def get(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        is_activated = self.request.query_params.get('is_activated', None)

        if is_activated:
            queryset = queryset.filter(is_activated=is_activated)

        page = self.paginate_queryset(queryset)

        if page is not None:
            serializer = self.get_serializer(page, many=True)
            return self.get_paginated_response(serializer.data)

        serializer = self.get_serializer(page, many=True)
        return Response(serializer.data)

    def delete(self, request, *args, **kwargs):
        return self.bulk_destroy(request, *args, **kwargs)

    # we cant delete our own user
    def allow_delete_current_user(self, filtered):
        return self.request.user not in filtered

    def bulk_destroy(self, request, *args, **kwargs):
        qs = self.get_queryset()
        filtered = self.filter_queryset(qs)
        if not self.allow_bulk_destroy(qs, filtered):
            return Response(
                {'message': _('Cant delete unfiltered qs')}, status=status.HTTP_400_BAD_REQUEST
            )
        if not self.allow_delete_current_user(filtered):
            filtered = filtered.exclude(id=request.user.id)
            self.perform_bulk_destroy(request, filtered)

            data = {
                'first_name': str(request.user.first_name),
                'last_name': str(request.user.last_name),
                'uuid': str(request.user.uuid),
            }
            return Response(data, status=status.HTTP_403_FORBIDDEN)
        self.perform_bulk_destroy(request, filtered)
        return Response(status=status.HTTP_204_NO_CONTENT)

    def perform_bulk_destroy(self, request, objects):
        for obj in objects:
            self.perform_destroy(obj)


class AuthUserCreate(CreateAPIView):
    """Class Based View API for retrieving list of users, and creating user"""

    queryset = AuthUser.objects.all()
    parser_classes = (
        MultiPartParser,
        JSONParser,
    )
    permission_classes = (IsAuthenticated, UserCreatePermission)

    def get_serializer_class(self):
        if request_user(self.request).groups.filter(name='demo_admin').exists():
            return AdminAuthUserSerializer
        elif request_user(self.request).groups.filter(name='hr_user').exists():
            return HrAuthUserSerializer
        else:
            return LowAuthUserSerializer


class AuthUserDetail(RetrieveUpdateAPIView):
    """Class Based View API for retrieving/updating/deleting specific user data"""

    lookup_field = 'uuid'
    queryset = AuthUser.objects.all()
    permission_classes = (IsAuthenticated, UserDetailPermission)
    lookup_field = 'uuid'

    def get_serializer_class(self):
        if request_user(self.request).groups.filter(name='demo_admin').exists():
            return AdminAuthUserSerializer
        elif request_user(self.request).groups.filter(name='hr_user').exists():
            return HrAuthUserSerializer
        else:
            return LowAuthUserSerializer


class AuthUserPhoto(CreateAPIView, UpdateAPIView):
    """Class Based View API for retrieving/updating/deleting user photo data"""

    queryset = AuthUser.objects.all()
    serializer_class = AuthUserPhotoSerializer
    parser_classes = (MultiPartParser,)


class Login(GenericAPIView):
    """Class Based View API for user authentication"""

    PASSWORD_FIELD = 'password'
    EMAIL_FIELD = 'email'

    serializer_class = LoginSerializer
    permission_classes = (AllowAny,)  # this API should be callable without JWT token

    def send_password_reset(self, request, user):
        if request.data['isAdmin']:
            data = {'email': user.email, 'bounceback_url': 'admin'}
        else:
            data = {'email': user.email, 'bounceback_url': 'client'}
        pwd_rqst = HttpRequest()
        pwd_rqst.META = request.META
        pwd_rqst.data = data
        pwdreset = UnlockPasswordResetSerializer(data=data)
        pwdreset.context['request'] = pwd_rqst
        pwdreset.is_valid()
        pwdreset.save()

    def post(self, request, *args, **kwargs):
        """Authenticate an user using email address and password
        :param password: raw (text based) password value
        :param email: registered email address
        :return: JSON value containing access and refresh JWT token
        """
        user = None
        serializer = self.get_serializer(data=request.data)

        try:
            serializer.is_valid(raise_exception=True)
            today = datetime.datetime.now()
            timezone = pytz.timezone('Asia/Tokyo')
            today_aware = timezone.localize(today)
            qs = (
                AuthUser.objects.filter(email=serializer.validated_data[self.EMAIL_FIELD])
                .exclude(company__is_deleted=True)
                .exclude(company__to_date__lt=today_aware)
            )
            if qs[0].company and not check_ip(self, qs[0].company.id, request):
                return Response('Invalid Ip address', status=status.HTTP_403_FORBIDDEN)

            user = generics.get_object_or_404(queryset=qs)
            if user.company is not None and user.company.enable_login_uuid:
                raise InvalidToken(
                    {
                        'detail': _('No active account found with the given credentials'),
                        'code': 'token_not_valid',
                    }
                )
            if user.is_activated != 'active':
                raise ValidationError(
                    {'detail': _('User is not activated,cannot login'), 'code': 'inactive'}
                )
            if user.lock_status != 'UNLOCKED':
                raise InvalidToken(
                    {
                        'detail': _('No active account found with the given credentials'),
                        'code': 'token_not_valid',
                    }
                )
            data = TokenObtainPairSerializer().validate(
                {
                    user.__class__.USERNAME_FIELD: user.username,
                    self.PASSWORD_FIELD: serializer.validated_data[self.PASSWORD_FIELD],
                }
            )
            if data:
                user.no_login_attempt = 0
                user.save()
        except Exception as e:
            if user is not None and user.no_login_attempt < 4 and user.lock_status == 'UNLOCKED':
                user.no_login_attempt += 1
                user.save()
            elif user is not None and user.no_login_attempt == 4 and user.lock_status == 'UNLOCKED':
                user.lock_status = 'LOCKED'
                user.no_login_attempt += 1
                user.save()
                self.send_password_reset(request=request, user=user)
                raise InvalidToken(
                    {
                        'detail': _('No active account found with the given credentials'),
                        'code': 'token_not_valid',
                    }
                ) from e

            raise InvalidToken(e.args[0]) from e

        return Response(data, status=status.HTTP_200_OK)


class LoginWithEmployeeId(GenericAPIView):
    """Class Based View API for user authentication"""

    PASSWORD_FIELD = 'password'
    EMPID_FIELD = 'employee_id'

    lookup_field = 'uuid'
    queryset = AuthUser.objects.all()
    serializer_class = LoginWithEmpIdSerializer
    permission_classes = (AllowAny,)  # this API should be callable without JWT token

    def send_password_reset(self, request, user):
        if request.data['isAdmin']:
            data = {'email': user.email, 'bounceback_url': 'admin'}
        else:
            data = {'email': user.email, 'bounceback_url': 'client'}
        pwd_rqst = HttpRequest()
        pwd_rqst.META = request.META
        pwd_rqst.data = data
        pwdreset = UnlockPasswordResetSerializer(data=data)
        pwdreset.context['request'] = pwd_rqst
        pwdreset.is_valid()
        pwdreset.save()

    def post(self, request, *args, **kwargs):
        """Authenticate an user using company uuid, employee id and password
        :param password: raw (text based) password value
        :param company_uuid: company id of the user
        :param employee_id: employee id of the user
        :return: JSON value containing access and refresh JWT token
        """
        user = None
        serializer = self.get_serializer(data=request.data)
        COMPANY_UUID_FIELD = self.kwargs.get('uuid', None)
        if COMPANY_UUID_FIELD is None:
            raise ValidationError(_('Company UUID is not given'))
        try:
            serializer.is_valid(raise_exception=True)
            today = datetime.datetime.now()
            timezone = pytz.timezone('Asia/Tokyo')
            today_aware = timezone.localize(today)
            employees = serializer.get_company_employees(COMPANY_UUID_FIELD)
            qs = (
                employees.filter(employee_id=request.data[self.EMPID_FIELD])
                .exclude(company__is_deleted=True)
                .exclude(company__to_date__lt=today_aware)
            )
            user = generics.get_object_or_404(queryset=qs)
            if user.company is not None and not user.company.enable_login_uuid:
                raise InvalidToken(
                    {
                        'detail': _('No active account found with the given credentials'),
                        'code': 'token_not_valid',
                    }
                )
            if user.is_activated != 'active':
                raise ValidationError(
                    {'detail': _('User is not activated,cannot login'), 'code': 'inactive'}
                )
            if user.lock_status != 'UNLOCKED':
                raise InvalidToken(
                    {
                        'detail': _('No active account found with the given credentials'),
                        'code': 'token_not_valid',
                    }
                )
            data = TokenObtainPairSerializer().validate(
                {
                    user.__class__.USERNAME_FIELD: user.username,
                    self.PASSWORD_FIELD: serializer.validated_data[self.PASSWORD_FIELD],
                }
            )
            if data:
                user.no_login_attempt = 0
                user.save()
        except Exception as e:
            if user is not None and user.no_login_attempt < 4 and user.lock_status == 'UNLOCKED':
                user.no_login_attempt += 1
                user.save()
            elif user is not None and user.no_login_attempt == 4 and user.lock_status == 'UNLOCKED':
                user.lock_status = 'LOCKED'
                user.no_login_attempt += 1
                user.save()
                self.send_password_reset(request=request, user=user)
                raise InvalidToken(
                    {
                        'detail': _('No active account found with the given credentials'),
                        'code': 'token_not_valid',
                    }
                ) from e

            raise InvalidToken(e.args[0]) from e

        return Response(data, status=status.HTTP_200_OK)


class CompanyView(ListCreateAPIView):
    """Class Based View API for retrieving list of companies"""

    queryset = Company.objects.all()
    serializer_class = CompanySerializer
    permission_classes = (IsAuthenticated, CompanyPermission)


class CompanyDetailView(RetrieveUpdateDestroyAPIView):
    """Class Based View API for retrieving/updating/deleting company data"""

    lookup_field = 'uuid'
    queryset = Company.objects.all()
    serializer_class = CompanySerializer
    permission_classes = (IsAuthenticated, CompanyDetailPermission)


class PasswordResetView(GenericAPIView):
    """
    Sends an email with token if the email is valid
    Accepts the following POST parameters: email
    Returns the success/fail message.
    """

    serializer_class = PasswordResetSerializer
    permission_classes = (AllowAny,)

    def post(self, request, *args, **kwargs):
        # Create a serializer with request.data
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        # Return the success message with OK HTTP status
        return Response(
            {'detail': _('Password reset e-mail has been sent.')}, status=status.HTTP_200_OK
        )


class PasswordChangeView(GenericAPIView):
    """
    Changes the password of a given user if the user is logged
    Accepts the following POST parameters: new_password1, new_password2
    Returns the success/fail message.
    """

    serializer_class = PasswordChangeSerializer
    permission_classes = (IsAuthenticated,)

    @sensitive_post_parameters_m
    def dispatch(self, *args, **kwargs):
        return super().dispatch(*args, **kwargs)

    def post(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response({'detail': _('New password has been saved.')})


class PasswordResetConfirmView(GenericAPIView):
    """
    Password reset e-mail link is confirmed, therefore
    this resets the user's password.
    Accepts the following POST parameters: token,
        new_password1, new_password2
    Returns the success/fail message.
    """

    serializer_class = PasswordResetConfirmSerializer
    permission_classes = (AllowAny,)

    @sensitive_post_parameters_m
    def dispatch(self, *args, **kwargs):
        return super().dispatch(*args, **kwargs)

    def post(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        refresh = TokenObtainPairSerializer.get_token(serializer.user)
        data = {}
        data['refresh'] = str(refresh)
        data['access'] = str(refresh.access_token)
        return Response(data)


class ChangeLanguageView(UpdateAPIView):
    serializer_class = LanguageSerializer

    def get_object(self):
        return self.request.user

    def patch(self, request, *args, **kwargs):
        instance = self.get_object()
        serializer = self.get_serializer(instance, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        response = serializer.save()

        'since we are updating we need to invalidated the instance cache '
        if getattr(instance, '_prefetched_objects_cache', None):
            instance._prefetched_objects_cache = {}
        return Response(
            {
                'detail': _('Language has been changed to %(language)s')
                % {'language': response.language}
            }
        )


class ProfileDetail(ListAPIView):
    """
    Accepts a token that is used to authenticate and get user
    Returns a dictionary of params:
    profile dict, list of manager dict and list of subordinates dict
    Each dictionary will have a status and each list will be ordered by surname
    """

    serializer_class = ProfileSerializer
    queryset = Hierarchy.objects.all()
    permission_classes = (IsAuthenticated, UserDetailPermission)

    def get_queryset(self):
        queryset = Hierarchy.objects.all()
        return queryset

    def list(self, request, *args, **kwargs):
        queryset = Hierarchy.objects.filter(
            Q(manager=request.user) | Q(subordinate=request.user)
        ).exclude(status='rejected')
        if queryset.exists():
            serializer = self.get_serializer(queryset, many=True)
            return Response(serializer.data[0])
        else:
            serializer = self.get_serializer(self.request.user)
            return Response(serializer.data)


class ChangeStatus(UpdateAPIView):
    """
    Changes the status of a hierarchy row to either rejected or approved
    Accepts the status param from a patch call that can either be rejected or approved

    Create a request between two user, one user is specified as post data(manager or subordinate)
    the other is taken from the token using the request
    :param status: is the status to be change -> valid statuses include (approved,rejected)
    :return Status has been changed to -> approved,rejected,sent
    :except Request does not exist
    :raises Cannot change status request does not exist
    :except Multiple send or accepted status found in database for manager subordinate relationship
    :raises Database integrity error, we can not determine the status since we have more than one request"
    :except Sending anythin else than approved or rejected as status param
    :raises Wrong status, status can only be approved or rejected"
    """

    serializer_class = UpdateProfileStatus
    queryset = Hierarchy.objects.all()
    permission_classes = (IsAuthenticated, RelationshipPermission)

    # TO-DO This get object is implemented because we are sending user_id as pk on Hierarchy detail instead of sending
    # Hierarchy pk(the normal way). We can store it on the frontend after creating a Hierarchy, not sure why we are
    # not doing that.
    # For the time being this is the implementation.If we do it correct we can remove get_object and put the
    # validations in a serializer validation
    # This also makes us do a complex query for the relationship instead of just searching it by id
    def get_object(self):
        lookup_url_kwarg = self.lookup_url_kwarg or self.lookup_field
        post_user = get_user_or_404(self.kwargs[lookup_url_kwarg])
        try:
            obj = Hierarchy.objects.exclude(status='rejected').get(
                Q(manager=self.request.user, subordinate=post_user)
                | Q(manager=post_user, subordinate=self.request.user)
            )
            self.check_object_permissions(self.request, obj)
            return obj
        except Hierarchy.MultipleObjectsReturned as err:
            raise ValidationError(
                {
                    'detail': _(
                        'Database integrity error we can not determine '
                        'status since we have more than one request'
                    )
                }
            ) from err
        except Hierarchy.DoesNotExist as err:
            raise ValidationError(
                {'detail': _('Cannot change status request does not exist')}
            ) from err

    def patch(self, request, *args, **kwargs):
        instance = self.get_object()
        serializer = self.get_serializer(instance, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        response = serializer.save()

        'since we are updating we need to invalidated the instance cache '
        if getattr(instance, '_prefetched_objects_cache', None):
            instance._prefetched_objects_cache = {}

        if response.status == 'approved':
            if instance.manager != request.user:
                recipient_id = instance.manager.id
            else:
                recipient_id = instance.subordinate.id
            send_relationship_approval_mail.apply_async([request.user.id, recipient_id])

        return Response(
            {'detail': _('Status has been changed to %(status)s') % {'status': response.status}}
        )


def send_request_mail(mail_type, requestor, requestee):

    if requestee.language and requestee.language in dict(settings.LANGUAGES):
        activate(requestee.language)
    else:
        activate('ja')

    if mail_type == 'manager':
        mail_template = 'emails/manager_request.html'
        mail_subject = _('{first_name} {last_name} has requested to be your manager').format(
            first_name=requestor.first_name, last_name=requestor.last_name
        )
    else:
        mail_template = 'emails/subordinate_request.html'
        mail_subject = _('{first_name} {last_name} has requested to be your subordinate').format(
            first_name=requestor.first_name, last_name=requestor.last_name
        )

    email_context = {
        'url': settings.FRONTEND_URL + '/home',
        'last_name': requestor.last_name,
        'first_name': requestor.first_name,
    }

    # Then we send the mail
    adapter = MailAdapter(request=None)
    adapter.send_mail(
        template=mail_template, subject=mail_subject, email=requestee.email, context=email_context
    )


class CreateHierarchyRequest(CreateAPIView):
    """
    Create a request between two user, one user is specified as post data(manager or subordinate)
    the other is taken from the token using the request
    :param manager: is the manager id
    :param subordinate: is the subordinate id
    :return Returns Json with a list of manager,a list of subordinate and a profile
    :except Sending both subordinate and manager
    :raises Please send only one post param(manager or subordinate)
    :except Not sending a manager or subordinate
    :raises Manager or subordinate param required
    :except More than 1 send request exists for a combination of manager subordinate
    :raises Another request is currently in progress can not create
    :except More than 1 accepted request exists for a combination of manager subordinate
    :raises This request was already accepted
    """

    serializer_class = RequestSerializer
    queryset = Hierarchy.objects.all()
    permission_classes = (IsAuthenticated, HierarchyPermission)

    def post(self, request, *args, **kwargs):

        if 'manager' in request.data and 'subordinate' in request.data:
            raise ValidationError(
                {'detail': _('Please send only one post param(manager or subordinate)')}
            )
        elif 'manager' in request.data:
            # You are requesting to be someone's subordinate
            mail_type = 'subordinate'
            requestor = request.user
            requestee = get_user_or_404(request.data['manager'])
            serializer = self.get_serializer(data=request.data, fields=['manager'])
        elif 'subordinate' in request.data:
            # You are requesting to be someone's manager
            mail_type = 'manager'
            requestor = request.user
            requestee = get_user_or_404(request.data['subordinate'])
            serializer = self.get_serializer(data=request.data, fields=['subordinate'])
        else:
            raise ValidationError({'detail': _('Manager or subordinate param required')})

        serializer.is_valid(raise_exception=True)
        serializer.save()

        send_request_mail(mail_type, requestor, requestee)

        headers = self.get_success_headers(serializer.data)
        return Response(serializer.data, status=status.HTTP_201_CREATED, headers=headers)

    def get_success_headers(self, data):
        try:
            return {'Location': str(data[api_settings.URL_FIELD_NAME])}
        except TypeError, KeyError:
            return {}


class ResendInvite(APIView):
    def get_object(self, pk):
        post_user = get_user_or_404(pk)
        try:
            obj = Hierarchy.objects.exclude(status='rejected').get(
                Q(manager=self.request.user, subordinate=post_user)
                | Q(manager=post_user, subordinate=self.request.user)
            )
            return obj
        except Hierarchy.MultipleObjectsReturned as err:
            raise ValidationError(
                {
                    'detail': _(
                        'Database integrity error we can not determine '
                        'status since we have more than one request'
                    )
                }
            ) from err
        except Hierarchy.DoesNotExist as err:
            raise ValidationError({'detail': _('Request does not exist')}) from err

    def patch(self, request, *args, **kwargs):
        obj = self.get_object(kwargs['pk'])

        requestor = self.request.user
        if obj.manager == self.request.user:
            # Requestor is manager, requestee is subordinate.
            requestee = obj.subordinate
            mail_type = 'manager'
        else:
            # Requestor is subordinate, requestee is manager.
            requestee = obj.manager
            mail_type = 'subordinate'

        send_request_mail(mail_type, requestor, requestee)

        return Response({'detail': _('Request email resent')})


class UserSearchResultsSetPagination(PageNumberPagination):
    COUNT_RESPONSE_FIELD = 'result_count'
    RESULTS_RESPONSE_FIELD = 'results'
    DEPARTMENTS_RESPONSE_FIELD = 'departments'

    page_size = 30
    max_page_size = 100
    page_query_param = 'page_number'
    page_size_query_param = 'results_per_page'

    def get_paginated_response(self, data):
        return Response(
            {
                self.COUNT_RESPONSE_FIELD: self.page.paginator.count,
                self.RESULTS_RESPONSE_FIELD: data[self.RESULTS_RESPONSE_FIELD],
                self.DEPARTMENTS_RESPONSE_FIELD: data[self.DEPARTMENTS_RESPONSE_FIELD],
            }
        )


class UserSearch(generics.GenericAPIView):
    """Class Based View API for user search"""

    DEPARTMENT_FIELD = 'department'
    FIRSTNAME_FIELD = 'first_name'
    LASTNAME_FIELD = 'last_name'
    TEXT_FIELD = 'text'

    serializer_class = AuthSearchUserSerializer
    pagination_class = UserSearchResultsSetPagination

    def get_queryset(self):
        user = self.request.user
        # annotate first: post() filters on full_name even when the result is empty
        qs = AuthUser.objects.annotate(full_name=Concat('last_name', 'first_name')).annotate(
            full_name_kana=Concat('first_name_kana', 'last_name_kana')
        )
        if user.company_id:
            return qs.filter(company_id=user.company_id, is_activated=USER_STATUS_ACTIVE).exclude(
                pk=user.pk
            )
        return qs.none()

    def post(self, request, *args, **kwargs):
        """
        Search users based on text in parameter from Auth User model
        using first name, last name, email, department and employee id fields as search target,
        and the results will be ordered based on last name and first name fields.
        :param text: text data as search keyword
        :param department: department name for filtering search results
        :return: JSON value containing user data in paginated response
        """
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        term_string = serializer.validated_data[self.TEXT_FIELD]
        term_string = term_string.replace('　', ' ')

        qs = self.get_queryset()

        for term in term_string.split(' '):
            qs = qs.filter(
                Q(first_name__icontains=term)
                | Q(last_name__icontains=term)
                | Q(email__icontains=term)
                | Q(department__icontains=term)
                | Q(employee_id__icontains=term)
                | Q(full_name__icontains=term)
                | Q(first_name_kana__icontains=term)
                | Q(last_name_kana__icontains=term)
                | Q(full_name_kana__icontains=term)
            )

        # We want to get the department list, BEFORE doing the extra filtering based
        # on department.  The reason is because the department list should be based on
        # the term only.  Otherwise the departments listed in the popup wouldn't contain
        # the correct values.
        qs_department = qs.values(self.DEPARTMENT_FIELD).distinct()
        departments = set()
        for element in qs_department:
            departments.add(element[self.DEPARTMENT_FIELD])

        data = {}
        data[self.pagination_class.DEPARTMENTS_RESPONSE_FIELD] = list(departments)

        if self.DEPARTMENT_FIELD in serializer.validated_data:
            qs = qs.filter(department=serializer.validated_data[self.DEPARTMENT_FIELD])
        qs = qs.order_by(self.LASTNAME_FIELD, self.FIRSTNAME_FIELD)

        paginator = self.pagination_class()
        page = paginator.paginate_queryset(qs, request)
        serializer = self.serializer_class(page, context={'request': request}, many=True)
        data[self.pagination_class.RESULTS_RESPONSE_FIELD] = serializer.data
        return paginator.get_paginated_response(data)


class TranslationScript(JavaScriptCatalog):
    """Returns a python translation script"""

    def get(self, request, *args, **kwargs):
        self.translation = DjangoTranslation(
            'en',
            domain='no_trans',
        )
        context = self.get_context_data(**kwargs)
        return self.render_to_response(context)


class TranslationData(JSONCatalog, RetrieveAPIView):
    """Returns a translation catalog for the detected language
    Accepts token to identify language, if token is not found we get
    the language fromm Accept-Language Header
    Return a dictionary with catalog and data formats for that language
    """

    # public on purpose: the login screen loads its translations before anyone has a token
    permission_classes = ()

    def get(self, request, *args, **kwargs):
        locale = request.GET.get('language', None)
        if not [item for item in settings.LANGUAGES if locale in item]:
            locale = get_language()

        domain = kwargs.get('domain', self.domain)
        # If packages are not provided, default to all installed packages, as
        # DjangoTranslation without localedirs harvests them all.
        packages = kwargs.get('packages', '')
        packages = packages.split('+') if packages else self.packages
        paths = self.get_paths(packages) if packages else None
        self.translation = DjangoTranslation(locale, domain=domain, localedirs=paths)
        context = self.get_context_data(**kwargs)
        return self.render_to_response(context)


class LanguageList(APIView):
    def get(self, request):
        return Response(dict(settings.LANGUAGES))


class SessionList(generics.ListCreateAPIView):
    """Class Based View API for retrieving list of sessions"""

    SESSION_RESPONSE_FIELD = 'sessions'

    serializer_class = SessionSerializer
    permission_classes = (IsAuthenticated, SessionPermissionList)
    queryset = Session.objects.all()
    filter_backends = (DjangoFilterBackend, OrderingFilter)
    filterset_class = SessionFilter
    ordering = ('-date',)

    def get(self, request, *args, **kwargs):
        """
        Retrieve list of team sessions belong to the request sender
        and manager/subordinate whose uuid is included in request parameter
        :param subordinate_id: subordinate uuid
        :param manager_id: manager uuid
        :return: JSON value containing team session list
        """
        queryset = self.filter_queryset(self.get_queryset())
        for items in queryset:
            self.check_object_permissions(request, items)
        serializer = self.get_serializer(queryset, many=True)
        if 'subordinate_id__uuid' in request.query_params and (
            not serializer.data
            and str(request.user.uuid) == request.query_params['subordinate_id__uuid']
        ):
            raise ValidationError(
                {'detail': _('No session available with self'), 'code': 'invalid_input'}
            )
        if 'manager_id__uuid' in request.query_params and (
            not serializer.data
            and str(request.user.uuid) == request.query_params['manager_id__uuid']
        ):
            raise ValidationError(
                {'detail': _('No session available with self'), 'code': 'invalid_input'}
            )
        return Response({self.SESSION_RESPONSE_FIELD: serializer.data})

    def post(self, request, *args, **kwargs):
        """
        Create a team session, pass either subordinate id or manager id
        :param subordinate_id: subordinate id
        :param manager_id: manager id
        :param date: Date when team session was done
        :param length: How long the team session was in minutes
        :param subordinate_rating: Rate value (1 to 5) given by subordinate for this team session
        """
        context = self.get_serializer_context()
        context['is_create'] = True
        serializer = SessionSerializer(data=self.request.data, context=context)
        serializer.is_valid(raise_exception=True)
        self.perform_create(serializer)
        headers = self.get_success_headers(serializer.data)
        return Response(serializer.data, status=status.HTTP_201_CREATED, headers=headers)


class SessionDetail(RetrieveUpdateDestroyAPIView):
    """Class Based View API for retrieving/updating/deleting session data"""

    permission_classes = (IsAuthenticated, SessionPermissionDetail)
    lookup_field = 'uuid'
    queryset = Session.objects.all()
    serializer_class = SessionUpdateSerializer


class SampleCsv(APIView):
    def get(self, request):
        sample_content = (
            ','.join([str(header['name']) for header in CsvParser(get_language()).HEADERS])
            + '\n'
            + ','.join([str(header['default']) for header in CsvParser(get_language()).HEADERS])
        )
        response = HttpResponse(content_type='text/csv')
        response.write(codecs.BOM_UTF8)
        response.write(sample_content)
        return response


# TO-DO refactor according to CompanyUsers its more django friendly
class DownloadCsv(GenericAPIView):
    filter_backends = (SearchFilter, OrderingFilter)
    permission_classes = (IsAuthenticated,)
    search_fields = ('first_name', 'last_name', 'email', 'department', 'employee_id')
    queryset = Company.objects.all()
    lookup_field = 'uuid'
    ordering = 'employee_id'
    ordering_fields = (
        'first_name',
        'last_name',
        'email',
        'is_activated',
        'company',
        'employee_id',
        'first_name_kana',
        'last_name_kana',
        'gender',
        'department',
        'job_title',
        'birth_date',
    )

    def get_object(self):
        queryset = self.get_queryset()
        lookup_url_kwarg = self.lookup_url_kwarg or self.lookup_field
        filter_kwargs = {self.lookup_field: self.kwargs[lookup_url_kwarg]}
        obj = get_object_or_404(queryset, **filter_kwargs)
        self.check_object_permissions(self.request, obj)
        return obj

    """we check the permission by getting the unfiltered company object"""

    # TO-DO Maybe move this to permission file
    def check_object_permissions(self, request, obj):
        if not (
            (request.user.company == obj and request_user(request).groups.filter(name='hr_user'))
            or (request_user(request).groups.filter(name='demo_admin'))
        ):
            self.permission_denied(
                request, message=_('Error: you do not have permission to download this CSV file')
            )

    def filter_queryset(self, queryset):
        for backend in list(self.filter_backends):
            queryset = backend().filter_queryset(self.request, queryset, self)
        return queryset

    def get_inside_queryset(self):
        return AuthUser.objects.filter(company=self.get_object())

    def get(self, request, *args, **kwargs):
        rows = []
        if (
            request.user
            and request.user.is_authenticated
            and request.user.language
            and request.user.language in dict(settings.LANGUAGES)
        ):
            activate(request.user.language)
        headers = CsvParser(get_language()).HEADERS_DOWNLOAD
        rows.append([header['name'] for header in headers])
        for u in self.filter_queryset(self.get_inside_queryset()):
            values = []
            for header in headers:
                if header['field'] == 'dashboard_user' or header['field'] == 'hr_user':
                    values.append(
                        'Y' if header['field'] in u.groups.values_list('name', flat=True) else 'N'
                    )
                else:
                    if 'related' in header and header['related']:
                        if 'merge' in header and header['merge']:
                            if 'filter' in header:
                                if 'require_user' in header and header['require_user']:
                                    values.append(
                                        getattr(u, header['field1'])
                                        .filter(**header['filter'])
                                        .union(
                                            getattr(u, header['field2']).filter(
                                                requester_id=self.request.user.id,
                                                **header['filter'],
                                            )
                                        )
                                        .count()
                                    )
                                else:
                                    values.append(
                                        getattr(u, header['field1'])
                                        .filter(**header['filter'])
                                        .union(
                                            getattr(u, header['field2']).filter(**header['filter'])
                                        )
                                        .count()
                                    )
                            elif 'values' in header and 'order_by' in header:
                                value = (
                                    getattr(u, header['field1'])
                                    .union(getattr(u, header['field2']).all())
                                    .values_list(header['values'], flat=True)
                                    .order_by(header['order_by'])
                                    .first()
                                )
                                if value and 'format' in header:
                                    if isinstance(value, datetime.datetime):
                                        values.append(
                                            localtime(value).strftime(format=header['format'])
                                        )
                                    else:
                                        values.append(value.strftime(format=header['format']))
                                else:
                                    values.append(value)
                        else:
                            if 'filter' in header:
                                values.append(
                                    getattr(u, header['field']).filter(**header['filter']).count()
                                )
                    else:
                        value = getattr(u, header['field'])
                        if value and 'format' in header:
                            if isinstance(value, datetime.datetime):
                                values.append(localtime(value).strftime(format=header['format']))
                            else:
                                values.append(value.strftime(format=header['format']))
                        else:
                            values.append(value)

            rows.append(values)

        response = HttpResponse(content_type='text/csv')
        response.write(codecs.BOM_UTF8)
        writer = csv.writer(response)
        for row in rows:
            writer.writerow(row)
        return response


class UploadCsv(generics.CreateAPIView):
    serializer_class = FileSerializer
    queryset = AuthUser.objects.all()
    permission_classes = (IsAuthenticated, CsvCreatePermission)

    def post(self, request, uuid, *args, **kwargs):
        serializer = FileSerializer(data=request.data, context={'uuid': uuid})
        serializer.is_valid(raise_exception=True)
        user_ids = serializer.save()
        return Response({'user_ids': user_ids})


class ActivateUsers(GenericAPIView, BulkUpdateModelMixin):
    queryset = AuthUser.objects.all()
    serializer_class = UserActivationSerializer
    permission_classes = (IsAuthenticated, UserBulkActionPermission)

    def get_queryset(self):
        # an hr_user can only touch users of their own company
        if request_user(self.request).groups.filter(name='demo_admin').exists():
            return super().get_queryset()
        return super().get_queryset().filter(company=self.request.user.company)

    def get_serializer_context(self):
        context = super().get_serializer_context()
        if 'activation_date' in self.request.data:
            time = self.request.data.pop('activation_date')
            parsed_time = datetime.datetime.fromisoformat(time).astimezone(pytz.utc)
            context['activation_date'] = parsed_time
        return context

    def bulk_update(self, request, *args, **kwargs):
        partial = kwargs.pop('partial', False)
        # Only reading the "users" param can mean it is missing or malformed. Errors from the
        # serializer and the update below must keep their own message.
        try:
            post_data = self.request.data.pop('users')
            user_uuid = str(self.request.user.uuid)
            current_user = next(filter(lambda x: x['uuid'] == user_uuid, post_data), None)
        except (KeyError, TypeError, AttributeError) as err:
            raise ValidationError(
                _('Users param is required please consult documentation')
            ) from err

        if current_user and current_user.get('is_activated') == 'deactivated':
            post_data.remove(current_user)
            serializer = self.get_serializer(
                self.filter_queryset(self.get_queryset()),
                data=post_data,
                many=True,
                partial=partial,
            )
            serializer.is_valid(raise_exception=True)
            self.perform_bulk_update(serializer)
            data = {
                'first_name': str(request.user.first_name),
                'last_name': str(request.user.last_name),
                'uuid': str(request.user.uuid),
            }
            return Response(data, status=status.HTTP_403_FORBIDDEN)

        serializer = self.get_serializer(
            self.filter_queryset(self.get_queryset()),
            data=post_data,
            many=True,
            partial=partial,
        )

        serializer.is_valid(raise_exception=True)
        response = self.perform_bulk_update(serializer)
        return Response({'details': response}, status=status.HTTP_200_OK)

    def patch(self, request, *args, **kwargs):
        return self.partial_bulk_update(request, *args, **kwargs)


class CompanyBulkDestroyAPIView(FilterRequiredBulkDestroyMixin):
    queryset = Company.objects.all()
    serializer_class = CompanyBulkDeleteSerializer
    filter_backends = (DjangoFilterBackend,)
    filterset_class = CompanyIdFilter
    permission_classes = (IsAuthenticated, CompanyDetailPermission)

    # we cant delete our own company
    def allow_delete_current_company(self, filtered):
        return self.request.user.company not in filtered

    def bulk_destroy(self, request, *args, **kwargs):
        qs = self.get_queryset()
        filtered = self.filter_queryset(qs)
        if not self.allow_bulk_destroy(qs, filtered):
            return Response(status=status.HTTP_400_BAD_REQUEST)
        # CompanyDetailPermission only has an object check, so run it for every
        # company before anything is deleted (one refusal stops the whole request)
        for obj in filtered:
            self.check_object_permissions(request, obj)
        if not self.allow_delete_current_company(filtered):
            return Response(status=status.HTTP_400_BAD_REQUEST)
        with transaction.atomic():
            self.perform_bulk_destroy(request, filtered)
        return Response(status=status.HTTP_204_NO_CONTENT)

    def perform_bulk_destroy(self, request, objects):
        for obj in objects:
            self.perform_destroy(obj)

    def delete(self, request, *args, **kwargs):
        return self.bulk_destroy(request, *args, **kwargs)


class ReactivateUsers(GenericAPIView):
    filter_backends = (DjangoFilterBackend,)
    filterset_class = UserIdFilter
    permission_classes = (IsAuthenticated, UserBulkActionPermission)
    queryset = AuthUser.objects.all()

    def allow_other_company_users(self, filtered):
        # an hr_user may only reactivate users of their own company
        if request_user(self.request).groups.filter(name='demo_admin').exists():
            return True
        return not filtered.exclude(company=self.request.user.company).exists()

    def allow_send_email(self, qs, filtered):
        # the filter backend always returns a new queryset, so ask for the uuid filter itself
        return bool(self.request.query_params.get('uuid'))

    def allow_reactivate_current_user(self, qs):
        return self.request.user not in qs

    def get(self, request, *args, **kwargs):
        qs = self.get_queryset()
        filtered = self.filter_queryset(qs)
        if not self.allow_other_company_users(filtered):
            return Response(status=status.HTTP_403_FORBIDDEN)
        if not self.allow_send_email(qs, filtered):
            return Response(status=status.HTTP_400_BAD_REQUEST)
        if not self.allow_reactivate_current_user(filtered):
            return Response(
                status=status.HTTP_400_BAD_REQUEST,
            )

        email_method_formated_param = {
            str(x.uuid): {'reactivate': True, 'previous_is_activated': x.is_activated}
            for x in filtered
        }
        res = send_emails.apply_async([email_method_formated_param])
        response = res.get()
        return Response({'details': response}, status=status.HTTP_200_OK)


class DashboardData(generics.GenericAPIView):
    """Base class for implementation of API for CEO dashboard graph."""

    SCALE_PARAM_FIELD = 'scale'
    OFFSET_PARAM_FIELD = 'offset'
    DATA_RESPONSE_FIELD = 'data'
    NEXT_RESPONSE_FIELD = 'next'
    PREV_RESPONSE_FIELD = 'prev'
    OFFSET_RESPONSE_FIELD = 'offset'
    RANGE_RESPONSE_FIELD = 'range_name'
    SOURCE_RESPONSE_FIELD = 'source_name'
    LABEL_RESPONSE_FIELD = 'label'
    COUNT_RESPONSE_FIELD = 'count'
    RATING_TABLE_FIELD = 'subordinate_rating'
    START_DATE_INDEX = 0
    END_DATE_INDEX = 1
    LASTNAME_RESPONSE_FIELD = 'lastName'
    FIRSTNAME_RESPONSE_FIELD = 'firstName'
    serializer_class = DashboardDataSerializer
    permission_classes = (IsAuthenticated, DashboardDefaultPermission)

    queryset = Session.objects.all()
    user_queryset = AuthUser.objects.all()

    def _validate_request(self, request):
        serr = self.serializer_class(data=request.query_params)
        serr.is_valid(raise_exception=True)
        return serr

    def _process(self, request, user_id):
        serr = self._validate_request(request)
        qs = self._prepare_query_set(request, serr.validated_data, user_id)
        return self._create_response(qs, serr.validated_data, user_id)

    def _create_response(self, qs, validated_data, user_id):
        if qs is None:
            return Response(
                {
                    self.DATA_RESPONSE_FIELD: [],
                    self.NEXT_RESPONSE_FIELD: '',
                    self.PREV_RESPONSE_FIELD: '',
                    self.OFFSET_RESPONSE_FIELD: '',
                    self.RANGE_RESPONSE_FIELD: '',
                    self.SOURCE_RESPONSE_FIELD: '',
                },
                status=status.HTTP_200_OK,
            )

        if self.OFFSET_PARAM_FIELD in validated_data:
            offset = int(validated_data[self.OFFSET_PARAM_FIELD])
        else:
            offset = int(datetime.datetime.today().timestamp())
        scale = validated_data[self.SCALE_PARAM_FIELD]
        sessions = self._get_session_data(qs, scale, offset)

        next_page = self._create_next_offset(offset, scale, sessions, qs)
        prev_page = self._create_prev_offset(offset, scale, sessions, qs)
        range_name = self._create_range_name(scale, sessions)
        data = self._create_data(scale, sessions)

        source_name = self._create_source_name(user_id)

        return Response(
            {
                self.DATA_RESPONSE_FIELD: data,
                self.NEXT_RESPONSE_FIELD: next_page,
                self.PREV_RESPONSE_FIELD: prev_page,
                self.OFFSET_RESPONSE_FIELD: offset,
                self.RANGE_RESPONSE_FIELD: range_name,
                self.SOURCE_RESPONSE_FIELD: source_name,
            },
            status=status.HTTP_200_OK,
        )

    def _create_next_offset(self, offset, scale, sessions, qs):
        # there is not next graph page for future date
        if offset >= int(datetime.datetime.today().timestamp()):
            return None
        # find start date of last graph in the next graph page
        last_graph_start = sessions[len(sessions) - 1][self.START_DATE_INDEX]
        if scale == DashboardScale.Monthly.value:
            # monthly graph shows graph within 6 months
            next_start = datetime.date.fromordinal(last_graph_start.toordinal() + int(365 / 2) + 1)
        else:
            # weekly graph shows graph within 6 weeks (x 7 days)
            next_start = datetime.date.fromordinal(last_graph_start.toordinal() + int(7 * 6))
        return self._timestamp_from_date(next_start)

    def _create_prev_offset(self, offset, scale, sessions, qs):
        first_graph_start = sessions[0][self.START_DATE_INDEX]
        # find interval end date for prev graph page
        prev_graph_page_end = datetime.date.fromordinal(first_graph_start.toordinal() - 1)
        # there is not prev graph page if Session does not exist
        if not qs.filter(date__lte=prev_graph_page_end).exists():
            return None

        if scale == DashboardScale.Monthly.value:
            next_start = self._first_monthday(prev_graph_page_end)
        else:
            next_start = self._first_weekday(prev_graph_page_end)
        return self._timestamp_from_date(next_start)

    def _timestamp_from_date(self, date):
        return int(datetime.datetime.fromordinal(date.toordinal()).timestamp())

    def _create_range_name(self, scale, sessions):
        start = sessions[0][self.START_DATE_INDEX]
        if scale == DashboardScale.Weekly.value:
            end = sessions[len(sessions) - 1][self.START_DATE_INDEX]
            unit = _(' week')
            return (
                f'{date(start, "SHORT_DATE_FORMAT")}{unit} ~ {date(end, "SHORT_DATE_FORMAT")}{unit}'
            )
        else:
            end = sessions[len(sessions) - 1][self.END_DATE_INDEX]
            return f'{date(start, "SHORT_DATE_FORMAT")} ~ {date(end, "SHORT_DATE_FORMAT")}'

    def _create_source_name(self, user_id):
        if user_id is None:
            return None
        user = AuthUser.objects.filter(uuid=user_id)
        if not user.exists():
            return None
        user = user.get()
        return {
            self.LASTNAME_RESPONSE_FIELD: user.last_name,
            self.FIRSTNAME_RESPONSE_FIELD: user.first_name,
        }

    def _date_label_for_weekly(self, _date):
        return _date.strftime('%-m/%d~')

    def _date_label_for_monthly(self, _date):
        return date(_date, 'F')

    def _date_label_for_interval(self, _date):
        return _date.strftime(format='%Y/%m/%d')

    def _get_session_data(self, qs, scale, offset):
        """Return a list of tuples, each tuple contains the following data in order: \n
        start date, end date, corresponding Session data within those range date
        """
        if scale == DashboardScale.Monthly.value:
            sessions = self._get_monthly_session_data(qs, offset)
        else:
            sessions = self._get_weekly_session_data(qs, offset)
        return sessions

    def _get_monthly_session_data(self, qs, offset):
        offset_date = self._offset_date(offset)
        start = self._first_monthday(offset_date)
        end = self._last_monthday(offset_date)
        results = list()
        count = 6

        while count > 0:
            data = (start, end, self._get_session_data_in_range(qs, start, end))
            results.append(data)
            count -= 1
            if count > 0:
                # find end date of previous month from current start date
                end = datetime.date.fromordinal(start.toordinal() - 1)
                start = self._first_monthday(end)
        results.reverse()
        return results

    def _get_weekly_session_data(self, qs, offset):
        offset_date = self._offset_date(offset)
        start = self._first_weekday(offset_date)
        end = self._last_weekday(offset_date)
        results = list()
        count = 6

        while count > 0:
            data = (start, end, self._get_session_data_in_range(qs, start, end))
            results.append(data)
            count -= 1
            if count > 0:
                # find end date of previous week from current start date
                end = datetime.date.fromordinal(start.toordinal() - 1)
                start = self._first_weekday(end)
        results.reverse()
        return results

    def _get_session_data_in_range(self, qs, start_date, end_date):
        # calculate time different between user timezone and UTC (timezone of DB data)
        time_diff = self._get_time_diff(self.request.user.timezone)
        # return Session data after considering user timezone
        return qs.filter(date__range=[start_date + time_diff, end_date + time_diff])

    def _get_time_diff(self, timezone):
        utc_now = pytz.utc.localize(datetime.datetime.utcnow())
        utc = utc_now.replace(tzinfo=None)
        here = utc_now.astimezone(pytz.timezone(timezone)).replace(tzinfo=None)
        return relativedelta(utc, here)

    def _offset_date(self, offset):
        return datetime.datetime.fromtimestamp(offset).date()

    def _collect_user_id_in_company(self, company_id):
        users = AuthUser.objects.filter(company_id=company_id)
        ids = set()
        for item in users.values_list('id'):
            ids.add(item[0])
        return ids

    def _first_weekday(self, date):
        delta = date.isoweekday() - 1
        day = date if delta == 0 else date.fromordinal(date.toordinal() - delta)
        return datetime.datetime.fromordinal(day.toordinal())

    def _last_weekday(self, date):
        delta = 7 - date.isoweekday()
        day = date if delta == 0 else date.fromordinal(date.toordinal() + delta)
        return datetime.datetime.fromordinal(day.toordinal()).replace(hour=23, minute=59, second=59)

    def _first_monthday(self, date):
        return datetime.datetime(date.year, date.month, 1)

    def _last_monthday(self, date):
        month = date.month + 1
        if month > 12:
            next_month_first_day = datetime.datetime(date.year + 1, month - 12, 1)
        else:
            next_month_first_day = datetime.datetime(date.year, month, 1)
        return next_month_first_day.fromordinal(next_month_first_day.toordinal() - 1).replace(
            hour=23, minute=59, second=59
        )


class StatisticsData(DashboardData):
    """Class Based View API for returning ratings data in CEO dashboard.
    The response data is paginated JSON data which has the following fields:
    data: dictionary data containing label and ratings
    next: timestamp (in second) of date for last graph in the next graph page
    if the offset is not specified or it's future date, next value is null
    if there is no Session data afterwards, next value is also null
    prev: timestamp (in second) of date for last graph in the previous graph page
    if Session data does not exist for the previous graph page, prev value is null
    range_name: date interval of the results in the following format
    YYYY/MM/DD ~ YYYY/MM/DD
    source_name: null if the data is whole company data, otherwise name of the specified user
    """

    RATING_RESPONSE_FIELD = 'rating'
    permission_classes = (IsAuthenticated, StatisticsDataPermission)

    def get(self, request, *args, **kwargs):
        """
        Retrieve list of team sessions belong to the manager
        whose id is included in request parameter (if exists).
        If user id is not found, all sessions of users in the same company.
        :param userId: user id of manager (optional)
        if not specified, all Session of users in the same company is collected.
        :param offset: timestamp (in seconds) of date within interval of rightmost graph (optional)
        if not specified, timestamp of the current date is used
        :param scale: only accepts 2 options; 'monthly' or 'weekly'
        :return: Statistics data in JSON format
        """
        uuid = self.kwargs.get('uuid', None)
        return self._process(request, uuid)

    def _prepare_query_set(self, request, validated_data, user_id):
        qs = self.get_queryset()
        if user_id is not None:
            try:
                uuid.UUID(user_id)
                manager = self.user_queryset.filter(uuid=user_id)
            except ValueError:
                manager = self.user_queryset.none()

            if not manager.exists():
                return None
            else:
                manager = manager.get()
                qs = qs.filter(manager_id=manager.id)
        elif request.user.company_id:
            user_ids = self._collect_user_id_in_company(request.user.company_id)
            qs = qs.filter(manager_id__in=user_ids)
        else:
            qs = Session.objects.none()
        return qs

    def _create_data(self, scale, sessions):
        results = list()
        for start, _end, qs in sessions:
            total = 0
            count = 0
            for val in qs.values_list(self.RATING_TABLE_FIELD):
                if val[0]:
                    total += val[0]
                    count += 1
            rating = round(total / count, 1) if count != 0 else 0
            label = (
                self._date_label_for_weekly(start)
                if scale == DashboardScale.Weekly.value
                else self._date_label_for_monthly(start)
            )
            results.append(
                {
                    self.COUNT_RESPONSE_FIELD: len(qs),
                    self.LABEL_RESPONSE_FIELD: label,
                    self.RATING_RESPONSE_FIELD: rating,
                }
            )
        return results


class RatingsData(DashboardData):
    """Class Based View API for returning ratings data in CEO dashboard.
    The response data is paginated JSON data which has the following fields:
    data: dictionary data containing label and ratings
    next: timestamp (in second) of date for last graph in the next graph page
    if the offset is not specified or it's future date, next value is null
    if there is no Session data afterwards, next value is also null
    prev: timestamp (in second) of date for last graph in the previous graph page
    if Session data does not exist for the previous graph page, prev value is null
    range_name: date interval of the results in the following format
    YYYY/MM/DD ~ YYYY/MM/DD
    source_name: null (currently the value is unused)
    """

    RATINGS_RESPONSE_FIELD = 'ratings'

    def get(self, request, *args, **kwargs):
        """Retrieve ratio list of ratings for team sessions in the same company.
        The ratio list contains ratio of each ratings (from 1 to 5) for all sessions in specified time.
        :param offset: timestamp (in seconds) of date within interval of rightmost graph (optional) \n
        if not specified, timestamp of the current date is used
        :param scale: only accepts 2 options; 'monthly' or 'weekly'
        :return: Ratings data in JSON format
        """
        return self._process(request, None)

    def _prepare_query_set(self, request, validated_data, user_id):
        qs = self.get_queryset()
        if request.user.company_id:
            user_ids = self._collect_user_id_in_company(request.user.company_id)
            qs = qs.filter(manager_id__in=user_ids)
        else:
            qs = Session.objects.none()
        return qs

    def _create_source_name(self, user_id):
        return None

    def _create_data(self, scale, sessions):
        results = list()
        for start, _end, qs in sessions:
            ratings = [0, 0, 0, 0, 0]
            count = 0
            for val in qs.values_list(self.RATING_TABLE_FIELD):
                if val[0]:
                    ratings[val[0] - 1] += 1
                    count += 1
            for idx, rate in enumerate(ratings):
                if count > 0:
                    ratings[idx] = round(rate * 100 / count, 1)
            ratings.reverse()
            label = (
                self._date_label_for_weekly(start)
                if scale == DashboardScale.Weekly.value
                else self._date_label_for_monthly(start)
            )
            results.append(
                {
                    self.LABEL_RESPONSE_FIELD: label,
                    self.RATINGS_RESPONSE_FIELD: ratings,
                }
            )
        return results


class HeadCountsData(DashboardData):
    """Class Based View API for returning head count data in CEO dashboard.
    The response data is paginated JSON data which has the following fields:
    data: dictionary data containing label and count
    next: timestamp (in second) of date for last graph in the next graph page
    if the offset is not specified or it's future date, next value is null
    if there is no Session data afterwards, next value is also null
    prev: timestamp (in second) of date for last graph in the previous graph page
    if Session data does not exist for the previous graph page, prev value is null
    range_name: date interval of the results in the following format
    YYYY/MM/DD ~ YYYY/MM/DD
    source_name: null (currently the value is unused)
    """

    def get(self, request, *args, **kwargs):
        """Retrieve head count for completed team sessions in the same company.
        The head count contains number of persons who completed sessions (once, twice... more than 5 times).
        The head count also contains number of persons who do not attend team session in the specified time.
        :param offset: timestamp (in seconds) of date within interval of rightmost graph (optional) \n
        if not specified, timestamp of the current date is used
        :param scale: only accepts 2 options; 'monthly' or 'weekly'
        :return: Head counts data in JSON format
        """
        return self._process(request, None)

    def _prepare_query_set(self, request, validated_data, user_id):
        scale = validated_data[self.SCALE_PARAM_FIELD]
        if scale == DashboardScale.Weekly.value:
            detail = {'scale': ['Invalid scale query parameter.']}
            raise ValidationError(detail=detail)

        qs = self.get_queryset()
        if request.user.company_id:
            user_ids = self._collect_user_id_in_company(request.user.company_id)
            qs = qs.filter(manager_id__in=user_ids)
        else:
            qs = Session.objects.none()
        return qs

    def _create_source_name(self, user_id):
        return None

    def _create_range_name(self, scale, sessions):
        start = sessions[0][self.START_DATE_INDEX]
        return date(start, 'YEAR_MONTH_FORMAT')

    def _create_data(self, scale, sessions):
        results = list()
        for _start, _end, qs in sessions:
            session_count_per_user = self._create_session_count_list(qs)
            for i in range(6):
                results.append(self._create_counter_data(session_count_per_user, i))
        return results

    def _create_session_count_list(self, qs):
        if qs:
            employees = AuthUser.objects.filter(company=qs.last().manager_id.company)
        elif self.request.user.company is not None:
            employees = AuthUser.objects.filter(company=self.request.user.company)
        else:
            employees = []
        counter = Counter()
        # init counter with all users in company
        for employee in employees:
            counter[employee] = 0
        session_users = list()
        # create list of users who attended session (subordinates only, else there is a double count.)
        for session in qs:
            session_users.append(session.subordinate_id)
        # use the user list to update session count
        counter.update(session_users)
        return counter.values()

    def _create_counter_data(self, session_counts, frequency):
        label = ngettext('{n} time', '{n} times', frequency).format(n=frequency)
        if frequency < 5:
            # count number of users who have session numbers the same as frequency
            count = len(list(filter(lambda x: x == frequency, session_counts)))
        else:
            # count number of users who have session numbers the same or more than frequency
            count = len(list(filter(lambda x: x >= frequency, session_counts)))
            label += _(' or more')
        data = {
            self.LABEL_RESPONSE_FIELD: label,
            self.COUNT_RESPONSE_FIELD: count,
        }
        return data

    def _get_monthly_session_data(self, qs, offset):
        offset_date = self._offset_date(offset)
        start = self._first_monthday(offset_date)
        end = self._last_monthday(offset_date)
        results = list()
        data = (start, end, self._get_session_data_in_range(qs, start, end))
        results.append(data)
        return results

    def _create_next_offset(self, offset, scale, sessions, qs):
        # there is not next graph page for future date
        if offset >= int(datetime.datetime.today().timestamp()):
            return None
        # there is not next graph page if Session does not exist after last graph's end date
        last_graph_end = sessions[len(sessions) - 1][self.END_DATE_INDEX]
        next_page_first_date = datetime.date.fromordinal(last_graph_end.toordinal() + 1)
        # if qs.filter(date__gte=next_page_first_date).exists() == False:
        #     return None

        # find end date of the next graph page
        next_start = self._last_monthday(next_page_first_date)
        return self._timestamp_from_date(next_start)


def licenses(request):
    return render(request, 'licenses.html')


class Contact(APIView):
    serializer_class = ContactSerializer
    permission_classes = (IsAuthenticated,)

    def post(self, request):
        serializer = self.serializer_class(data=self.request.data)
        serializer.is_valid(raise_exception=True)
        self.send_email(serializer.data)
        return Response({'details': _('Email has been sent')})

    def send_email(self, data):
        send_contact_mail(data, request=self.request)


class CompanyHistory(RetrieveAPIView):
    queryset = Company.objects.all()
    permission_classes = (IsAuthenticated, CompanyDetailPermission)
    serializer_class = CompanyHistoryInner
    lookup_field = 'uuid'

    def get(self, *args, **kwargs):
        instance = self.get_object()
        model = instance.history.model
        fields = [
            'history_id',
            'order_id',
            'from_date',
            'to_date',
            'volume',
            'name',
            'history_date',
            'history_user_id',
        ]
        serializer = CompanyHistoryInner(
            model, instance.history.all().order_by('-history_date'), fields=fields, many=True
        )
        serializer.is_valid()
        for item in serializer.data:
            if item['history_user_id']:
                updated_by = AuthUser.objects.get(id=item['history_user_id'])
                item['updated_by'] = updated_by.last_name + ' ' + updated_by.first_name
        return Response(serializer.data)


class DjangoTokenVerify(APIView):
    serializer_class = DjangoTokenSerializer
    permission_classes = (AllowAny,)

    def post(self, request):
        serializer = self.serializer_class(data=self.request.data)
        valid = serializer.is_valid(raise_exception=False)
        return Response({'is_valid': valid})


class SessionMemoViewSet(mixins.CreateModelMixin, mixins.RetrieveModelMixin, GenericViewSet):
    queryset = SessionMemo.objects.all()
    permission_classes = (IsAuthenticated, SessionMemoPermission)
    serializer_class = SessionMemoSerializer
    lookup_field = 'session'

    def create(self, request, format=None):
        serializer = SessionMemoSerializer(data=request.data, context={'request': request})
        if serializer.is_valid():
            instance, created = serializer.get_or_create()
            if not created:
                serializer.update(instance, serializer.validated_data)
            return Response(serializer.data, status=status.HTTP_200_OK)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    def get_object(self):
        queryset = self.filter_queryset(self.get_queryset())
        lookup_url_kwarg = self.lookup_url_kwarg or self.lookup_field
        filter_kwargs = {
            self.lookup_field + '__uuid': str(self.kwargs[lookup_url_kwarg]),
            'user': self.request.user,
        }
        obj = queryset.filter(**filter_kwargs).first()
        self.check_object_permissions(self.request, obj)
        return obj

    def retrieve(self, request, *args, **kwargs):
        instance = self.get_object()
        serializer = self.get_serializer(instance)
        return Response(serializer.data)


class Timezones(APIView):
    def create_data(self, request):
        data = []
        user = request.user
        if user is not None and hasattr(user, 'language'):
            activate(user.language)
        else:
            activate('ja')

        language = get_language()
        for items in pytz.common_timezones:
            location = get_timezone_location(items, locale=language, return_city=True)
            tz = get_timezone(items)
            now = tz.localize(datetime.datetime.now())
            objectG = {
                'timezone': items,
                'closest_city': location,
                'gmt': get_timezone_gmt(now, locale=language),
            }
            data.append(objectG)
        data = [dict(t) for t in {tuple(d.items()) for d in data if (d['closest_city'] != 'GMT')}]
        data.sort(key=operator.itemgetter('closest_city'))
        data.sort(key=operator.itemgetter('gmt'))

        return data

    def get(self, request, *args, **kwargs):
        data = self.create_data(request)
        serializer = TimeZoneSerializer(data, many=True)
        return Response(serializer.data)


class IpList(CreateAPIView):
    queryset = CompanyIpList.objects.all()
    serializer_class = CompanyIpListSerializer
    permission_classes = (IsAuthenticated, IpCreatePermission)

    def get_serializer_context(self):

        return {'request': self.request, 'format': self.format_kwarg, 'view': self}

    def get_serializer(self, *args, **kwargs):
        serializer_class = self.get_serializer_class()
        kwargs['context'] = self.get_serializer_context()
        return serializer_class(*args, **kwargs)


class IpDetail(generics.RetrieveUpdateDestroyAPIView):
    queryset = CompanyIpList.objects.all()
    serializer_class = CompanyIpListSerializer
    permission_classes = (IsAuthenticated, CompanyIpListPermission)

    def get_serializer_context(self):
        return {'request': self.request, 'format': self.format_kwarg, 'view': self}

    def get_serializer(self, *args, **kwargs):

        serializer_class = self.get_serializer_class()
        kwargs['context'] = self.get_serializer_context()
        return serializer_class(*args, **kwargs)


class CompanyIpDetail(RetrieveAPIView):
    """Class Based View API for retrieving list of ip of a specific company"""

    lookup_field = 'uuid'
    filter_backends = (SearchFilter, OrderingFilter, DjangoFilterBackend)
    ordering = 'id'
    # filterset_class = CompanyIdFilter
    permission_classes = (IsAuthenticated, CompanyIpListPermission)
    pagination_class = CompanyIpResultsSetPagination
    search_fields = ('ip_address',)
    serializer_class = CompanyIpListSerializer

    def get_object(self):
        lookup_url_kwarg = self.lookup_url_kwarg or self.lookup_field
        filter_kwargs = {self.lookup_field: self.kwargs[lookup_url_kwarg]}
        obj = get_object_or_404(Company.objects.all(), **filter_kwargs)
        self.check_object_permissions(self.request, obj)
        return obj

    def get_queryset(self):
        return CompanyIpList.objects.filter(company=self.get_object())

    def get(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        page = self.paginate_queryset(queryset)

        if page is not None:
            serializer = self.get_serializer(page, many=True)
            return self.get_paginated_response(serializer.data)

        serializer = self.get_serializer(page, many=True)
        return Response(serializer.data)


class IPCheck(APIView):
    permission_classes = (IsAuthenticated,)

    def post(self, request, *args, **kwargs):
        if not check_ip(self, request.user.company_id, request):
            return Response('Invalid Ip address', status=status.HTTP_403_FORBIDDEN)
        return Response({}, status=status.HTTP_200_OK)
