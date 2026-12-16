from rest_framework import routers

from interaction.views import (
    CommentViewSet,
    SessionCommentsViewSet,
    SuggestionByLanguageViewSet,
    SuggestionViewSet,
)

router = routers.SimpleRouter()
router.register(r'comment', CommentViewSet, basename='CommentDetail')
router.register(r'comments', SessionCommentsViewSet, basename='SessionComments')
router.register(r'suggestions', SuggestionByLanguageViewSet, basename='SuggestionByLanguage')
router.register(r'suggestion', SuggestionViewSet, basename='Suggestion')

urlpatterns = router.urls
