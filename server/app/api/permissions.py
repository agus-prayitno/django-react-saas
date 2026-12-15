from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import Q
from rest_framework import permissions
from rest_framework.exceptions import NotFound, APIException

from api.models import Company
from users.models import Hierarchy, Session

MANAGER_FIELD = 'manager_id'
SUBORDINATE_FIELD = 'subordinate_id'
RATING_FIELD = 'subordinate_rating'

CREATE_METHODS = {'POST'}
DELETE_METHODS = {'DELETE'}
UPDATE_METHODS = {'PATCH', 'PUT'}


class SessionPermissionList(permissions.BasePermission):
    # we can only create a session with a person from same company
    def has_session_create_view_permission(self, request):
        if request.data.get("manager_id"):
            if get_user_model().objects.get(
                    id=int(request.data.get("manager_id"))).company.id == request.user.company.id and \
                    Hierarchy.objects.filter(manager_id=request.data.get(
                        "manager_id"), subordinate_id=request.user, status="approved").exists():
                return True
        elif request.data.get("subordinate_id"):
            if request.data.get("subordinate_rating"):
                return False
            if get_user_model().objects.get(
                    id=int(request.data.get("subordinate_id"))).company.id == request.user.company.id and \
                    Hierarchy.objects.filter(subordinate_id=request.data.get(
                        "subordinate_id"), manager_id=request.user, status="approved").exists():
                return True
        else:
            return False

    def has_object_permission(self, request, view, obj):
        if request.method in permissions.SAFE_METHODS:
            if obj.manager_id_id == request.user.id or obj.subordinate_id_id == request.user.id:
                return True
            else:
                return False
        else:
            return True

    def has_permission(self, request, view):
        # we display the sessions only if there is at least one relationship otherwise we send No content
        if request.method in CREATE_METHODS:
            return self.has_session_create_view_permission(request)
        elif request.method in permissions.SAFE_METHODS:
            return True
        else:
            return False


class SessionPermissionDetail(permissions.BasePermission):
    def has_object_permission(self, request, view, obj):
        # you can delete, update, session if you are the manager or subordinate
        if request.user.id == obj.subordinate_id_id or request.user.id == obj.manager_id_id:
            if request.data.get("subordinate_rating") and obj.manager_id_id == request.user.id:
                return False
            return True
        else:
            return False



class CsvCreatePermission(permissions.BasePermission):
    def has_user_create_csv_permission(self, request, view):
        if request.user.is_anonymous:
            return False
        user = request.user
        if user.groups.filter(name='demo_admin').exists():
            return True
        elif user.groups.filter(name='hr_user').exists():
            return True
        else:
            return False

    def has_permission(self, request, view):
        if request._request.method in CREATE_METHODS:
            return self.has_user_create_csv_permission(request, view)
        return True


class UserBulkActionPermission(permissions.BasePermission):
    """Bulk activate (PATCH or PUT) and reactivate (GET) of users.

    Only demo_admin and hr_user may use these. An hr_user is limited to their
    own company: PATCH must name that company, and the views scope the users.
    """

    def has_permission(self, request, view):
        if request.user.is_anonymous:
            return False
        user = request.user
        if user.groups.filter(name='demo_admin').exists():
            return True
        if user.groups.filter(name='hr_user').exists():
            if request._request.method in UPDATE_METHODS:
                return bool(user.company) and request.data.get("company") == str(user.company.uuid)
            return True
        return False


class UserCreatePermission(permissions.BasePermission):
    def has_user_create_permission(self, request, view):
        if request.user.is_anonymous:
            return False

        user = request.user
        post_company = request.data.get("company")
        if user.groups.filter(name='demo_admin').exists():
            return True
        elif user.groups.filter(name='hr_user').exists():
            return post_company == str(user.company.uuid)
        else:
            return False

    def has_permission(self, request, view):
        if request._request.method in CREATE_METHODS:
            return self.has_user_create_permission(request, view)
        return True


class UserDetailPermission(permissions.BasePermission):

    def has_user_view_permission(self, request, obj):
        if request.user.is_anonymous:
            return False
        user = request.user
        relationship = Hierarchy.objects.filter(Q(manager=user, subordinate=obj) |
                                                Q(manager=obj, subordinate=user)).filter(status="approved").exists()
        if relationship:
            return True

        if user == obj:
            return True

        elif user.groups.filter(name='demo_admin').exists():
            return True
        elif user.groups.filter(name='hr_user').exists():
            if obj.company and user.company == obj.company:
                return True
        else:
            return False

    def has_user_edit_permission(self, request, obj):
        if request.user.is_anonymous:
            return False

        user = request.user
        if user.groups.filter(name='demo_admin').exists():
            return True
        elif user.groups.filter(name='hr_user').exists():
            if obj.company and user.company == obj.company:
                return True
        elif user == obj:
            return True
        else:
            return False

    def has_object_permission(self, request, view, obj):
        if request._request.method in permissions.SAFE_METHODS:
            return self.has_user_view_permission(request, obj)
        elif request._request.method in UPDATE_METHODS:
            return self.has_user_edit_permission(request, obj)
        else:
            return True


class CompanyPermission(permissions.BasePermission):

    def has_company_list_view_permission(self, request):
        if request.user.is_anonymous:
            return False

        user = request.user
        if user.groups.filter(name='demo_admin').exists():
            return True
        else:
            return False

    def has_company_create_permission(self, request):
        if request.user.is_anonymous:
            return False
        user = request.user

        if user.groups.filter(name='demo_admin').exists():
            return True
        else:
            return False

    def has_permission(self, request, view):
        if request._request.method in permissions.SAFE_METHODS:
            return self.has_company_list_view_permission(request)
        elif request._request.method in CREATE_METHODS:
            return self.has_company_create_permission(request)
        else:
            return True


class CompanyDetailPermission(permissions.BasePermission):

    def has_company_view_permission(self, request, obj):
        if request.user.is_anonymous:
            return False

        user = request.user
        if user.groups.filter(name='demo_admin').exists():
            return True
        elif user.company == obj:
            return True
        else:
            return False

    def has_company_edit_permission(self, request, obj):
        if request.user.is_anonymous:
            return False
        user = request.user
        if user.groups.filter(name='demo_admin').exists():
            return True
        else:
            return False

    def has_company_delete_permission(self, request, obj):
        if request.user.is_anonymous:
            return False

        user = request.user
        if user.groups.filter(name='demo_admin').exists():
            return True
        else:
            return False

    def has_object_permission(self, request, view, obj):
        if request._request.method in permissions.SAFE_METHODS:
            return self.has_company_view_permission(request, obj)
        elif request._request.method in UPDATE_METHODS:
            return self.has_company_edit_permission(request, obj)
        elif request._request.method in DELETE_METHODS:
            return self.has_company_delete_permission(request, obj)
        else:
            return False


class HierarchyPermission(permissions.BasePermission):

    @staticmethod
    def _find_user(pk):
        try:
            return get_user_model().objects.filter(pk=pk).first()
        except (ValueError, TypeError):
            return None

    def has_hierarchy_create_permission(self, request, view):
        user = request.user
        company = user.company
        request_manager = request.data.get('manager', None)
        request_subordinate = request.data.get('subordinate', None)
        if request_manager:
            manager = self._find_user(request_manager)
            # an unknown user is left to the view, which answers 404
            if manager is None:
                return True
            return manager.company == company

        elif request_subordinate:
            subordinate = self._find_user(request_subordinate)
            if subordinate is None:
                return True
            return subordinate.company == company
        else:
            return True

    def has_permission(self, request, view):
        if request._request.method in permissions.SAFE_METHODS:
            return True
        elif request._request.method in CREATE_METHODS:
            return self.has_hierarchy_create_permission(request, view)
        else:
            return True


class DashboardDefaultPermission(permissions.BasePermission):
    DASHBOARD_USER_GROUP_NAME = 'dashboard_user'

    def has_permission(self, request, view):
        if request.user.groups.exists():
            for group in request.user.groups.values_list():
                if self.DASHBOARD_USER_GROUP_NAME in group:
                    return True
        return False


class StatisticsDataPermission(DashboardDefaultPermission):
    USER_UUID_FIELD = 'uuid'

    def has_permission(self, request, view):
        uuid = view.kwargs.get(self.USER_UUID_FIELD, None)
        default_permission = super().has_permission(request, view)
        if uuid is None:
            # permission is the same with other Dashboard API
            # if the API is called without specific user
            return default_permission
        else:
            if default_permission:
                # if user belongs to dashboard group
                # the user is allowed to access dashboard of other users in the same company
                return True
            subordinate = get_user_model().objects.filter(uuid=uuid)
            # if subordinate is not found, let API to handle
            if not subordinate.exists():
                return True
            # otherwise permission depends on existing relationship hieararchy
            # between API requesting user and user in url parameter
            subordinate = subordinate.get()
            manager = request.user
            return uuid == str(manager.uuid) or \
                   Hierarchy.objects.filter(manager=manager, subordinate=subordinate).exists()


class CompanyUsersPermission(permissions.BasePermission):

    def has_user_view_delete_permission(self, request, view, obj):
        user = request.user
        if user.groups and user.groups.filter(name='demo_admin').exists():
            return True
        elif user.company == obj and user.groups.filter(name='hr_user').exists():
            return True
        else:
            return False

    def has_object_permission(self, request, view, obj):
        if request._request.method in permissions.SAFE_METHODS or request._request.method in DELETE_METHODS:
            return self.has_user_view_delete_permission(request, view, obj)
        else:
            return True


class RelationshipPermission(permissions.BasePermission):
    def has_object_permission(self, request, view, obj):
        if request.method in UPDATE_METHODS:
            if request.user.id == obj.subordinate_id or request.user.id == obj.manager_id:
                if "status" in request.data and request.data.get("status") == "approved":
                    if obj.requester_id != request.user.id:
                        return True
                    else:
                        return False
                else:
                    return True
            else:
                return False
        else:
            return True


class SessionMemoPermission(permissions.BasePermission):
    def has_object_permission(self, request, view, obj):
        if obj:
            if (request.user.uuid == obj.session.subordinate_id.uuid) or (
                    request.user.uuid == obj.session.manager_id.uuid):
                return True
            else:
                return False
        return True

    def has_permission(self, request, view):
        if view.action == "create" and "session" in request.data:
            try:
                session = Session.objects.get(uuid=request.data["session"])
                if (session.manager_id.uuid == request.user.uuid) or (session.subordinate_id.uuid == request.user.uuid):
                    return True
            except (Session.DoesNotExist, DjangoValidationError, ValueError):
                return False
            return False
        else:
            return True

class CompanyIpListPermission(permissions.BasePermission):
    @staticmethod
    def _company_of(obj):
        # IpDetail hands over an ip row (obj.company), CompanyIpDetail hands over the company itself
        return obj if isinstance(obj, Company) else obj.company

    def has_ip_view_permission(self, request, obj):
        if request.user.is_anonymous:
            return False
        user = request.user

        if user.groups.filter(name='demo_admin').exists():
            return True
        elif user.groups.filter(name='hr_user').exists():

            if self._company_of(obj) and user.company == self._company_of(obj):
                return True
        else:
            return False

    def has_ip_edit_permission(self, request, obj):
        if request.user.is_anonymous:
            return False

        user = request.user
        if user.groups.filter(name='demo_admin').exists():
            return True
        elif user.groups.filter(name='hr_user').exists():
            if self._company_of(obj) and user.company == self._company_of(obj):
                return True
        else:
            return False

    def has_object_permission(self, request, view, obj):
        if request._request.method in permissions.SAFE_METHODS:
            return self.has_ip_view_permission(request, obj)
        elif request._request.method in UPDATE_METHODS or request.method in DELETE_METHODS:
            return self.has_ip_edit_permission(request, obj)
        else:
            return True

class IpCreatePermission(permissions.BasePermission):

    def has_ip_create_permission(self, request, view):
        if request.user.is_anonymous:
            return False

        user = request.user
        post_company = request.data.get("company")
        if user.groups.filter(name='demo_admin').exists():
            return True
        elif user.groups.filter(name='hr_user').exists():
            return post_company == str(user.company.uuid)
        else:
            return False

    def has_permission(self, request, view):
        if request._request.method in CREATE_METHODS:
            return self.has_ip_create_permission(request, view)
        return True