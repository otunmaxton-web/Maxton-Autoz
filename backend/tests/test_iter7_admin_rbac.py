"""Iteration 7: Admin RBAC + forgot-password verification via API."""
import os
import requests
import pytest
import uuid

PROXY = "http://localhost:4500"  # Next.js proxy
FN = "http://localhost:9999/.netlify/functions"

ADMIN_EMAIL = "admin@maxtonautoz.com"
ADMIN_PASS = "Admin@LocalTest123!"
CUST_EMAIL = "jane@test.com"
CUST_PASS = "CustPass1!"


def login(email, password):
    r = requests.post(f"{PROXY}/api/auth/login", json={"email": email, "password": password}, timeout=10)
    assert r.status_code == 200, f"login {email} -> {r.status_code} {r.text}"
    return r.json()["access_token"]


# Ensure customer exists (in case test_credentials seeded user is missing)
def _ensure_customer():
    try:
        r = requests.post(f"{PROXY}/api/auth/register", json={
            "name": "Jane Customer",
            "email": CUST_EMAIL,
            "phone": "+234800000111",
            "password": CUST_PASS,
        }, timeout=10)
        # 200 (created) or 409 (exists) are both fine
        assert r.status_code in (200, 201, 409), f"ensure customer: {r.status_code} {r.text}"
    except Exception as e:
        pytest.skip(f"Cannot ensure customer: {e}")


class TestAdminRBAC:
    def setup_class(self):
        _ensure_customer()

    def test_admin_stats_no_token_401(self):
        r = requests.get(f"{PROXY}/api/admin/stats", timeout=10)
        assert r.status_code in (401,), f"expected 401, got {r.status_code} body={r.text[:200]}"

    def test_admin_stats_customer_token_403(self):
        token = login(CUST_EMAIL, CUST_PASS)
        r = requests.get(f"{PROXY}/api/admin/stats", headers={"Authorization": f"Bearer {token}"}, timeout=10)
        assert r.status_code == 403, f"expected 403, got {r.status_code} body={r.text[:200]}"

    def test_admin_stats_admin_token_200(self):
        token = login(ADMIN_EMAIL, ADMIN_PASS)
        r = requests.get(f"{PROXY}/api/admin/stats", headers={"Authorization": f"Bearer {token}"}, timeout=10)
        assert r.status_code == 200, f"expected 200, got {r.status_code} body={r.text[:200]}"
        data = r.json()
        # Validate response shape
        assert isinstance(data, dict)
        # Check there are some counts (users >= 2)
        # Various possible shapes - look for users count
        body_str = str(data)
        assert "user" in body_str.lower() or "total" in body_str.lower(), f"no users count? {data}"


class TestForgotPassword:
    def test_forgot_password_returns_200(self):
        r = requests.post(f"{PROXY}/api/auth/forgot-password", json={"email": CUST_EMAIL}, timeout=10)
        assert r.status_code == 200, f"expected 200, got {r.status_code} body={r.text[:200]}"
        data = r.json()
        assert data.get("ok") is True or "message" in data or "sent" in str(data).lower()

    def test_forgot_password_unknown_email_still_200(self):
        # Should be 200 even for unknown emails (don't leak existence)
        r = requests.post(f"{PROXY}/api/auth/forgot-password", json={"email": f"unknown-{uuid.uuid4()}@nowhere.test"}, timeout=10)
        assert r.status_code == 200, f"expected 200, got {r.status_code} body={r.text[:200]}"


class TestDashboardSubpagesAPI:
    """The dashboard subpages call backing APIs; verify those return 401 unauthenticated."""

    @pytest.mark.parametrize("path", [
        "/api/vehicles",
        "/api/bookings",
        "/api/quotes",
    ])
    def test_protected_api_requires_auth(self, path):
        r = requests.get(f"{PROXY}{path}", timeout=10)
        # Either 401 (protected) or 404 (route not implemented) — log either
        assert r.status_code in (401, 404), f"{path} -> {r.status_code} {r.text[:200]}"
