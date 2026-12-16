import logging
import socket

from django.http import QueryDict
from django.utils.deprecation import MiddlewareMixin

logger = logging.getLogger('access_logger')
hosts = socket.gethostbyname_ex(socket.gethostname())
server = hosts[len(hosts) - 1][0]


class HttpPostTunnelingMiddleware(MiddlewareMixin):
    def process_request(self, request):
        if request.method == 'POST' and 'HTTP_X_HTTP_METHOD_OVERRIDE' in request.META:
            http_method = request.META['HTTP_X_HTTP_METHOD_OVERRIDE']
            if http_method.lower() == 'delete':
                request.method = 'DELETE'
                request.META['REQUEST_METHOD'] = 'DELETE'
                request.DELETE = QueryDict(request.body)
        return


class AccessLogMiddleware(MiddlewareMixin):
    message = f'API access log at {server}'

    def __call__(self, request):
        response = self.get_response(request)
        self.process_response(request, response)
        return response

    def process_response(self, request, response):
        x_forwarded_for = request.META.get('HTTP_X_FORWARDED_FOR')
        client_ip = (
            x_forwarded_for.split(',')[0] if x_forwarded_for else request.META.get('REMOTE_ADDR')
        )
        method = (request.method,)
        path = request.META['PATH_INFO']
        user_id = 'anonymous'
        status_code = response.status_code
        if hasattr(request, 'user') and request.user is not None:
            user_id = request.user.id if request.user.id else 'anonymous'
        logger.info(
            self.message,
            extra={
                'client_ip': client_ip,
                'user_id': user_id,
                'method': method,
                'path': path,
                'status_code': status_code,
            },
        )
        return response
