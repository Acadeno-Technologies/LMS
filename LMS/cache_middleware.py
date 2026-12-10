from django.core.cache import cache
from django.http import HttpResponse
from rest_framework_simplejwt.tokens import AccessToken


CACHEABLE_PREFIXES = (
    '/api/admin/dashboard/',
    '/api/dashboard/mentor/',
    '/api/dashboard/student/',
    '/api/admin/tasks/',
    '/api/trainer/tasks/',
    '/api/students/',
    '/api/trainer/students/',
    '/api/admin/students/',
    '/api/admin/courses/',
    '/api/trainers/',
    '/api/admin/trainers/',
    '/api/trainer/attendance/',
    '/api/admin/attendance/',
    '/api/calendar/',
)
CACHE_VERSION_KEY = 'lms:api_cache_version'
CACHE_TTL_SECONDS = 300


def _get_jwt_user_id(request):
    auth = request.META.get('HTTP_AUTHORIZATION', '')
    if not auth.lower().startswith('bearer '):
        return None
    raw_token = auth.split(' ', 1)[1].strip()
    if not raw_token:
        return None
    try:
        return AccessToken(raw_token).get('user_id')
    except Exception:
        return None


def _get_cache_version():
    try:
        ver = cache.get(CACHE_VERSION_KEY)
        if ver is None:
            cache.set(CACHE_VERSION_KEY, 1, timeout=None)
            return 1
        return ver
    except Exception:
        return None


def _bump_cache_version():
    try:
        try:
            cache.incr(CACHE_VERSION_KEY)
        except ValueError:
            cache.set(CACHE_VERSION_KEY, 2, timeout=None)
    except Exception:
        pass


class APIRedisCacheMiddleware:
    """
    Caches per-user GET responses for read-heavy API endpoints in Redis (30s TTL)
    and invalidates via an O(1) version bump on any successful API mutation.
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        path = request.path

        # On any API write, execute normally then bump cache version
        if path.startswith('/api/') and request.method in ('POST', 'PUT', 'PATCH', 'DELETE'):
            response = self.get_response(request)
            if 200 <= response.status_code < 400:
                _bump_cache_version()
            return response

        # Only cache authenticated GETs for allowlisted endpoints
        if request.method == 'GET' and path.startswith(CACHEABLE_PREFIXES):
            user_id = _get_jwt_user_id(request)
            if user_id is not None:
                ver = _get_cache_version()
                if ver is not None:
                    cache_key = f"lms:api:v{ver}:u{user_id}:{request.get_full_path()}"
                    try:
                        cached = cache.get(cache_key)
                    except Exception:
                        cached = None
                    if cached is not None:
                        body, content_type, status_code = cached
                        resp = HttpResponse(body, content_type=content_type, status=status_code)
                        resp['X-Cache'] = 'HIT'
                        return resp

                    response = self.get_response(request)
                    if response.status_code == 200 and not getattr(response, 'streaming', False):
                        try:
                            if hasattr(response, 'render') and not getattr(response, 'is_rendered', True):
                                response.render()
                            content_type = response.get('Content-Type', 'application/json')
                            cache.set(
                                cache_key,
                                (response.content, content_type, response.status_code),
                                timeout=CACHE_TTL_SECONDS,
                            )
                            response['X-Cache'] = 'MISS'
                        except Exception:
                            pass
                    return response

        return self.get_response(request)
