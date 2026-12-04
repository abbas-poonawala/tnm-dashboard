import asyncio
import base64
import os
import unittest
from unittest.mock import patch

from app.security import AuthMiddleware


async def _ok_app(scope, receive, send):
    await send({"type": "http.response.start", "status": 200, "headers": []})
    await send({"type": "http.response.body", "body": b"ok"})


def call(path="/api/customers", method="GET", auth=None):
    headers = []
    if auth:
        headers.append((b"authorization", auth.encode()))
    scope = {"type": "http", "method": method, "path": path, "headers": headers}
    sent = []

    async def receive():
        return {"type": "http.request", "body": b""}

    async def send(message):
        sent.append(message)

    asyncio.run(AuthMiddleware(_ok_app)(scope, receive, send))
    return sent[0]["status"]


def basic(user, password):
    return "Basic " + base64.b64encode(f"{user}:{password}".encode()).decode()


class AuthMiddlewareTests(unittest.TestCase):
    def test_open_when_unconfigured_locally(self):
        with patch.dict(os.environ, {}, clear=True):
            self.assertEqual(call(), 200)

    def test_fails_closed_on_vercel_without_credentials(self):
        with patch.dict(os.environ, {"VERCEL": "1"}, clear=True):
            self.assertEqual(call(), 503)
            self.assertEqual(call("/api/health"), 200)

    def test_requires_valid_credentials_when_configured(self):
        env = {"TNM_BASIC_AUTH_USER": "tnm", "TNM_BASIC_AUTH_PASSWORD": "s3cret"}
        with patch.dict(os.environ, env, clear=True):
            self.assertEqual(call(), 401)
            self.assertEqual(call(auth=basic("tnm", "wrong")), 401)
            self.assertEqual(call(auth="Basic !!!"), 401)
            self.assertEqual(call(auth=basic("tnm", "s3cret")), 200)
            self.assertEqual(call("/api/data/refresh", "POST"), 401)
            self.assertEqual(call("/api/health"), 200)
            self.assertEqual(call(method="OPTIONS"), 200)


if __name__ == "__main__":
    unittest.main()
