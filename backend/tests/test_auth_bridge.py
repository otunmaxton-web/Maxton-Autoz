"""
D — Auth bridge unit test.

Validates that get_current_user() now accepts Netlify-issued access tokens
(claim shape: {typ:"access", sub, email, role, name, phone}) signed with the
same JWT_SECRET, AND auto-mirrors a brand-new email into db.users on first
hit so subsequent reads return data.

This is a self-contained pytest — does NOT need the live HTTP server, drives
the function directly with a stub Mongo so the test is deterministic.
"""
from __future__ import annotations
import asyncio
import os
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import jwt as pyjwt
import pytest

# Ensure server.py imports work — it does load_dotenv against backend/.env
ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT))

# Make sure JWT_SECRET is set before importing server (server.py reads it at import time).
os.environ.setdefault("JWT_SECRET", "test-shared-secret-for-bridge-spec")


@pytest.fixture
def server_module(monkeypatch):
    """Import a fresh copy of server.py with a stubbed Mongo."""
    # Force JWT_SECRET to a known value BEFORE import.
    monkeypatch.setenv("JWT_SECRET", "test-shared-secret-for-bridge-spec")
    monkeypatch.setenv("MONGO_URL", "mongodb://localhost:27017")
    monkeypatch.setenv("DB_NAME", "test_auth_bridge")
    if "server" in sys.modules:
        del sys.modules["server"]
    import server  # noqa: E402

    # Stub the Mongo collections used by get_current_user.
    class StubCol:
        def __init__(self):
            self.docs: list[dict] = []
        async def find_one(self, q, _proj=None):
            for d in self.docs:
                if all(d.get(k) == v for k, v in q.items()):
                    return dict(d)
            return None
        async def insert_one(self, doc):
            self.docs.append(dict(doc))

    server.db.users = StubCol()
    server.db.user_sessions = StubCol()
    return server


def _make_netlify_token(secret: str, *, email: str, sub: str = "42",
                         exp_in: int = 900, role: str = "customer", name: str = "Tope") -> str:
    """Mint a token that mirrors Netlify's lib/auth.ts issueAccessToken() output."""
    now = int(datetime.now(timezone.utc).timestamp())
    return pyjwt.encode({
        "typ": "access", "sub": sub, "email": email, "role": role,
        "name": name, "phone": "+2348012345678",
        "iat": now, "exp": now + exp_in,
    }, secret, algorithm="HS256")


def _make_legacy_token(secret: str, user_id: str) -> str:
    return pyjwt.encode({
        "user_id": user_id,
        "exp": datetime.now(timezone.utc) + timedelta(hours=1),
    }, secret, algorithm="HS256")


def test_auth_bridge_accepts_netlify_access_token(server_module):
    """A Netlify-issued access token should authenticate AND auto-mirror the user."""
    netlify_jwt = _make_netlify_token("test-shared-secret-for-bridge-spec", email="bridge@example.test", sub="42")
    user = asyncio.run(server_module.get_current_user(f"Bearer {netlify_jwt}"))
    assert user["email"] == "bridge@example.test"
    assert user["auth_source"] == "netlify_bridge"
    assert user["user_id"] == "netlify_42"


def test_auth_bridge_reuses_existing_user(server_module):
    """If a user with that email already exists locally, return it WITHOUT mirroring again."""
    asyncio.run(server_module.db.users.insert_one({
        "user_id": "legacy_abc", "email": "existing@example.test", "name": "Pre-existing", "role": "customer",
    }))
    jwt = _make_netlify_token("test-shared-secret-for-bridge-spec", email="existing@example.test")
    user = asyncio.run(server_module.get_current_user(f"Bearer {jwt}"))
    assert user["user_id"] == "legacy_abc"
    assert user.get("auth_source") != "netlify_bridge"


def test_auth_bridge_rejects_wrong_secret(server_module):
    """Anyone forging a token with a different secret must be rejected."""
    forged = _make_netlify_token("wrong-secret", email="hacker@example.test")
    from fastapi import HTTPException
    with pytest.raises(HTTPException) as exc:
        asyncio.run(server_module.get_current_user(f"Bearer {forged}"))
    assert exc.value.status_code == 401


def test_auth_bridge_legacy_token_still_works(server_module):
    """Legacy {user_id} tokens must not be broken by the bridge."""
    asyncio.run(server_module.db.users.insert_one({
        "user_id": "legacy_xyz", "email": "old@example.test", "name": "Old", "role": "customer",
    }))
    legacy = _make_legacy_token("test-shared-secret-for-bridge-spec", "legacy_xyz")
    user = asyncio.run(server_module.get_current_user(f"Bearer {legacy}"))
    assert user["user_id"] == "legacy_xyz"


def test_auth_bridge_missing_header_rejected(server_module):
    from fastapi import HTTPException
    with pytest.raises(HTTPException) as exc:
        asyncio.run(server_module.get_current_user(None))
    assert exc.value.status_code == 401
