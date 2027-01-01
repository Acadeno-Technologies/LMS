from urllib.parse import parse_qs

from channels.db import database_sync_to_async
from channels.middleware import BaseMiddleware
from django.contrib.auth import get_user_model
from django.contrib.auth.models import AnonymousUser
from django.db import close_old_connections
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError
from rest_framework_simplejwt.tokens import AccessToken

User = get_user_model()


@database_sync_to_async
def get_user_from_token(raw_token: str):
    """Validate JWT access token and return active User or AnonymousUser."""
    if not raw_token:
        return AnonymousUser()
    close_old_connections()
    try:
        validated = AccessToken(raw_token)
        user_id = validated.get('user_id')
        if not user_id:
            return AnonymousUser()
        user = User.objects.only('id', 'username', 'role', 'is_active', 'is_staff', 'is_superuser').filter(
            id=user_id, is_active=True
        ).first()
        return user if user else AnonymousUser()
    except (InvalidToken, TokenError, Exception):
        return AnonymousUser()


class JWTAuthMiddleware(BaseMiddleware):
    """
    Channels ASGI middleware that authenticates WebSocket connections
    using a JWT AccessToken passed via `?token=<jwt>` query parameter
    or `Authorization: Bearer <jwt>` header.
    """

    async def __call__(self, scope, receive, send):
        raw_token = None

        # 1. Check WebSocket subprotocols (['acadeno-jwt', '<jwt>']) so token never appears in URL/console
        headers = dict(scope.get('headers', []))
        subprotocols = list(scope.get('subprotocols') or [])
        if not subprotocols:
            subprotocol_header = headers.get(b'sec-websocket-protocol', b'').decode('utf-8')
            if subprotocol_header:
                subprotocols = [p.strip() for p in subprotocol_header.split(',') if p.strip()]
        if len(subprotocols) >= 2 and subprotocols[0] == 'acadeno-jwt':
            raw_token = subprotocols[1]
            scope['ws_subprotocol'] = 'acadeno-jwt'

        # 2. Fallback to Authorization header if provided
        if not raw_token:
            auth_header = headers.get(b'authorization', b'').decode('utf-8')
            if auth_header.lower().startswith('bearer '):
                raw_token = auth_header.split(' ', 1)[1].strip()

        # 3. Legacy query string ?token=... fallback
        if not raw_token:
            query_string = scope.get('query_string', b'').decode('utf-8')
            params = parse_qs(query_string)
            if 'token' in params and params['token']:
                raw_token = params['token'][0]

        scope['user'] = await get_user_from_token(raw_token)
        return await super().__call__(scope, receive, send)
