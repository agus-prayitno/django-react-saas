from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import permissions

from users.models import Session

class CommentsPermission(permissions.BasePermission):

    def has_object_permission(self, request, view, obj):
        if view.action in ['retrieve']:
            if obj.manager_id_id == request.user.id or obj.subordinate_id_id == request.user.id:
                return True
            return False
        else:
            return False



class CommentPermission(permissions.BasePermission):

    def part_of_the_session(self, session, request):
        if session and (request.user.id == session.subordinate_id_id
                        or request.user.id == session.manager_id_id):
            return True
        else:
            return False

    def has_permission(self, request, view):
        if view.action == 'create':
            if bool(request.data):
                try:
                    session = Session.objects.get(uuid=request.data.get("session"))
                except (Session.DoesNotExist, DjangoValidationError, ValueError):
                    return False
                return self.part_of_the_session(session, request)
            else:
                return True
        else:
            return True

    def has_object_permission(self, request, view, obj):
        if view.action in ['retrieve', 'partial_update', 'destroy']:
            return request.user == obj.user
        else:
            return False


class DemoAdminSuggestionPermission(permissions.BasePermission):
    def has_permission(self, request, view):
        if request.user.groups.filter(name='demo_admin').exists():
            return True
        else:
            return False