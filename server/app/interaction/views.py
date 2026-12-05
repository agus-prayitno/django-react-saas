from interaction.models import SessionComment
from interaction.permissions import CommentPermission, CommentsPermission
from interaction.serializers import CommentSerializer, CommentSerializerCreate
from rest_framework import mixins
from rest_framework.response import Response

from rest_framework.viewsets import GenericViewSet

from users.models import Session

from interaction.models import Suggestion
from interaction.serializers import SuggestionSerializer

from interaction.permissions import DemoAdminSuggestionPermission


class SessionCommentsViewSet(mixins.RetrieveModelMixin, GenericViewSet):
    permission_classes = (CommentsPermission,)
    queryset = Session.objects.all()
    serializer_class = CommentSerializer
    lookup_field = "uuid"

    def retrieve(self, request, *args, **kwargs):
        instance = self.get_object()
        serializer = self.get_serializer(instance.comment_session.filter(parent=None), many=True)
        return Response(serializer.data)



class CommentViewSet(mixins.CreateModelMixin, mixins.RetrieveModelMixin,
                     mixins.UpdateModelMixin, mixins.DestroyModelMixin, GenericViewSet):
    permission_classes = (CommentPermission,)
    lookup_field = "uuid"
    queryset = SessionComment.objects.all()

    def get_serializer_class(self):
        if self.action in ['create']:
            return CommentSerializerCreate
        else:
            return CommentSerializer


class SuggestionViewSet(mixins.CreateModelMixin, mixins.RetrieveModelMixin,
                     mixins.UpdateModelMixin, mixins.DestroyModelMixin, GenericViewSet):
    queryset = Suggestion.objects.all()
    serializer_class = SuggestionSerializer
    lookup_field = "uuid"
    permission_classes = (DemoAdminSuggestionPermission, )


class SuggestionByLanguageViewSet(GenericViewSet, mixins.RetrieveModelMixin):
    lookup_field = "language"
    queryset = Suggestion.objects.all()
    serializer_class = SuggestionSerializer


    def retrieve(self, request, *args, **kwargs):
        lookup_url_kwarg = self.lookup_url_kwarg or self.lookup_field
        filter_kwargs = {self.lookup_field: self.kwargs[lookup_url_kwarg]}
        queryset = self.queryset.filter( **filter_kwargs)
        queryset = queryset.order_by("?")[:5]
        serializer = self.get_serializer(queryset, many=True)
        return Response(serializer.data)
