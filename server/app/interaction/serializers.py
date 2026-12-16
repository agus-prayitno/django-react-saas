from django.contrib.contenttypes.models import ContentType
from rest_framework import serializers

from interaction.models import SessionComment, Suggestion
from interaction.utils import TaggitSerializer, TagListSerializerField
from users.models import Session
from users.tasks import send_session_comment_notification_mail


class RecursiveField(serializers.Serializer):
    def to_representation(self, value):
        serializer = self.parent.parent.__class__(value, context=self.context)
        return serializer.data


# GET
class CommentSerializer(TaggitSerializer, serializers.ModelSerializer):
    children = RecursiveField(many=True, read_only=True)
    session = serializers.SlugRelatedField(many=False, slug_field='uuid', read_only=True)
    parent = serializers.SlugRelatedField(
        read_only=True,
        slug_field='uuid',
        many=False,
        allow_null=True,
        allow_empty=True,
        required=False,
    )
    user = serializers.SerializerMethodField()
    tags = TagListSerializerField(required=False)

    def get_user(self, obj):
        if obj.user:
            return str(obj.user.uuid)

    class Meta:
        model = SessionComment
        fields = (
            'comment',
            'uuid',
            'children',
            'parent',
            'created_at',
            'updated_at',
            'user',
            'tags',
            'session',
            'last_child',
            'depth',
        )
        read_only_fields = (
            'uuid',
            'user_email',
            'usercreated_at',
            'updated_at',
            'depth',
            'last_child',
        )


# post
class CommentSerializerCreate(CommentSerializer):
    session = serializers.SlugRelatedField(
        queryset=Session.objects.all(), slug_field='uuid', many=False, required=True
    )
    parent = serializers.SlugRelatedField(
        queryset=SessionComment.objects.all(),
        slug_field='uuid',
        many=False,
        allow_null=True,
        allow_empty=True,
        required=False,
    )

    def create(self, validated_data):
        to_be_tagged, validated_data = self._pop_tags(validated_data)

        content = ContentType.objects.get(model='session', app_label='users').pk
        comment = SessionComment.objects.create(
            content_type_id=content, site_id=1, user=self.context['request'].user, **validated_data
        )
        if comment.session.manager_id != comment.user:
            recipient_user_id = comment.session.manager_id.id
        else:
            recipient_user_id = comment.session.subordinate_id.id
        send_session_comment_notification_mail.apply_async(
            [comment.user.id, recipient_user_id, comment.session.uuid, comment.comment]
        )
        return self._save_tags(comment, to_be_tagged)


class SuggestionSerializer(serializers.ModelSerializer):
    class Meta:
        model = Suggestion
        fields = ('suggestion', 'language', 'uuid')
        extra_kwargs = {'language': {'write_only': True}}
        read_only_fields = ('uuid',)
