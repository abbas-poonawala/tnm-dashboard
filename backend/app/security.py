"""Access control for the API.

Set TNM_BASIC_AUTH_USER and TNM_BASIC_AUTH_PASSWORD to require HTTP Basic
authentication on every /api route (except /api/health and the cron route).
Browsers show a native login prompt for same-origin requests and then reuse
the credentials. The daily cron route instead requires CRON_SECRET as a
Bearer token on Vercel; local manual runs may omit it.

When neither is set the API is open, which is only appropriate for local
development. If the app detects it is running on Vercel with no credentials
configured, it refuses requests (HTTP 503) instead of exposing business data.
"""
import base64
import hmac
import os

from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send

PUBLIC_PATHS = {"/", "/api/health"}
CRON_PATH = "/api/cron/daily-summary"


def _configured() -> tuple[str, str] | None:
    user = os.getenv("TNM_BASIC_AUTH_USER", "")
    password = os.getenv("TNM_BASIC_AUTH_PASSWORD", "")
    if user and password:
        return user, password
    return None


def cron_authorized(header: str) -> bool:
    """Accept local manual runs, but require Vercel's bearer secret in production."""
    secret = os.getenv("CRON_SECRET", "")
    if not secret:
        return not bool(os.getenv("VERCEL"))
    scheme, _, token = header.partition(" ")
    return scheme.lower() == "bearer" and hmac.compare_digest(token.encode(), secret.encode())


def _credentials_match(header: str, expected: tuple[str, str]) -> bool:
    scheme, _, token = header.partition(" ")
    if scheme.lower() != "basic" or not token:
        return False
    try:
        decoded = base64.b64decode(token, validate=True).decode("utf-8")
    except Exception:
        return False
    user, _, password = decoded.partition(":")
    # Evaluate both comparisons so timing does not reveal which was wrong.
    user_ok = hmac.compare_digest(user.encode(), expected[0].encode())
    password_ok = hmac.compare_digest(password.encode(), expected[1].encode())
    return user_ok and password_ok


class AuthMiddleware:
    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        # Let CORS preflight requests through; they carry no credentials.
        if scope["method"] == "OPTIONS" or scope["path"] in PUBLIC_PATHS:
            await self.app(scope, receive, send)
            return

        headers = dict(scope["headers"])
        supplied = headers.get(b"authorization", b"").decode("latin-1")
        if scope["path"] == CRON_PATH:
            secret = os.getenv("CRON_SECRET", "")
            if secret:
                if cron_authorized(supplied):
                    await self.app(scope, receive, send)
                    return
                response = JSONResponse(
                    {"detail": "Invalid cron credentials."}, status_code=401,
                )
            elif os.getenv("VERCEL"):
                response = JSONResponse(
                    {"detail": "Cron authentication is not configured."},
                    status_code=503,
                )
            else:
                # Self-hosted local runs may use Basic auth when it is configured.
                basic = _configured()
                if basic is None or _credentials_match(supplied, basic):
                    await self.app(scope, receive, send)
                    return
                response = JSONResponse(
                    {"detail": "Authentication required."},
                    status_code=401,
                    headers={"WWW-Authenticate": 'Basic realm="TNM Dashboard"'},
                )
            await response(scope, receive, send)
            return

        expected = _configured()
        if expected is None:
            if os.getenv("VERCEL"):
                response = JSONResponse(
                    {"detail": "Server authentication is not configured."},
                    status_code=503,
                )
                await response(scope, receive, send)
                return
            await self.app(scope, receive, send)
            return

        if _credentials_match(supplied, expected):
            await self.app(scope, receive, send)
            return

        response = JSONResponse(
            {"detail": "Authentication required."},
            status_code=401,
            headers={"WWW-Authenticate": 'Basic realm="TNM Dashboard"'},
        )
        await response(scope, receive, send)
