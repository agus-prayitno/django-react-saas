from django.contrib.auth.models import AnonymousUser
from threading import local

_thread_locals = local()


def _please_do_set_current_user(user_function):
    setattr(_thread_locals, "_current_user", user_function.__get__(user_function, local))

def _set_current_user(user=None):
    _please_do_set_current_user(lambda self: user)

class ThreadUserMiddleware(object):

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        _please_do_set_current_user(lambda self: getattr(request, 'user', None))
        response = self.get_response(request)
        return response

def get_current_user():
    current_user = getattr(_thread_locals, "_current_user", None)
    if callable(current_user):
        return current_user()
    return current_user


def get_current_authenticated_user():
    current_user = get_current_user()
    if isinstance(current_user, AnonymousUser):
        return None
    return current_user
