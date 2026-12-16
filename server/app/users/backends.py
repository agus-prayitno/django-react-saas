from django.conf import settings
from django.contrib.auth.models import update_last_login
from django.utils.translation import activate
from rest_framework_simplejwt.authentication import JWTAuthentication


class CustomJWTAuthentication(JWTAuthentication):
    """
    An authentication plugin that authenticates requests through a JSON web
    token provided in a request header.
    """

    www_authenticate_realm = 'api'

    def authenticate(self, request):
        header = self.get_header(request)
        if header is None:
            return None

        raw_token = self.get_raw_token(header)
        if raw_token is None:
            return None

        validated_token = self.get_validated_token(raw_token)

        user = self.get_user(validated_token)

        if user:
            update_last_login(None, user)
            self.set_user_language(user)

        return user, None

    def set_user_language(self, user):
        if user.language and user.language in dict(settings.LANGUAGES):
            activate(user.language)
