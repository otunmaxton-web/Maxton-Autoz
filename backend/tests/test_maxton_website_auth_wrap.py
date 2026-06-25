"""
Maxton Autoz website (Netlify Functions) — auth wrapHandler regression suite.

Covers:
  - Happy path: register/login/me/refresh, 409 dup, 401 invalid creds.
  - Bug-fix: wrapHandler returns graceful JSON (not raw 502 HTML) when env vars
    are missing or DB unreachable.

Targets the local stack:
  Next.js prod server on http://localhost:4500  (proxies /api/* -> functions)
  Netlify Functions     on http://localhost:9999/.netlify/functions/<name>
"""
import os
import time
import uuid
import subprocess
import shutil
import signal

import pytest
import requests

WEB_BASE = os.environ.get("MAXTON_WEB_BASE", "http://localhost:4500")
FN_BASE = os.environ.get("MAXTON_FN_BASE", "http://localhost:9999/.netlify/functions")
NETLIFY_DIR = "/app/website-netlify"


def _uniq_email() -> str:
    return f"TEST_wrap_{uuid.uuid4().hex[:10]}@example.com"


# ---------- happy path (A) ----------

class TestHappyPath:
    def test_register_via_proxy(self):
        email = _uniq_email()
        r = requests.post(
            f"{WEB_BASE}/api/auth/register",
            json={"name": "TEST User", "email": email, "phone": "+2348101234567", "password": "Pass12345"},
            timeout=15,
        )
        assert r.status_code == 200, f"register failed: {r.status_code} {r.text[:200]}"
        d = r.json()
        assert d.get("ok") is True
        assert d.get("access_token") and d.get("refresh_token")
        assert d["user"]["email"] == email.lower()
        # stash for follow-up
        pytest.shared_email = email
        pytest.shared_access = d["access_token"]
        pytest.shared_refresh = d["refresh_token"]

    def test_login_via_proxy(self):
        r = requests.post(
            f"{WEB_BASE}/api/auth/login",
            json={"email": pytest.shared_email, "password": "Pass12345"},
            timeout=15,
        )
        assert r.status_code == 200
        d = r.json()
        assert d["ok"] is True
        assert d.get("access_token")
        assert d["user"]["email"] == pytest.shared_email.lower()

    def test_me_with_access_token(self):
        r = requests.get(
            f"{WEB_BASE}/api/auth/me",
            headers={"Authorization": f"Bearer {pytest.shared_access}"},
            timeout=10,
        )
        assert r.status_code == 200
        d = r.json()
        assert d["ok"] is True
        assert d["user"]["email"] == pytest.shared_email.lower()

    def test_duplicate_email_409(self):
        r = requests.post(
            f"{WEB_BASE}/api/auth/register",
            json={"name": "Dup", "email": pytest.shared_email, "phone": "+234", "password": "Pass12345"},
            timeout=10,
        )
        assert r.status_code == 409, f"expected 409, got {r.status_code} {r.text[:200]}"
        assert r.json().get("error") == "email_in_use"

    def test_wrong_password_401(self):
        r = requests.post(
            f"{WEB_BASE}/api/auth/login",
            json={"email": pytest.shared_email, "password": "WrongPass1!"},
            timeout=10,
        )
        assert r.status_code == 401
        assert r.json().get("error") == "invalid_credentials"

    def test_invalid_email_400_not_swallowed_by_wrapper(self):
        # Regression: wrapHandler must NOT mask validation errors.
        r = requests.post(
            f"{WEB_BASE}/api/auth/register",
            json={"name": "Bad", "email": "not-an-email", "phone": "+234", "password": "Pass12345"},
            timeout=10,
        )
        assert r.status_code == 400
        assert r.json().get("error") == "invalid_email"

    def test_direct_function_register(self):
        # Hit the function directly (no Next proxy) — same payload should also work.
        email = _uniq_email()
        r = requests.post(
            f"{FN_BASE}/auth-register",
            json={"name": "Direct", "email": email, "phone": "+234", "password": "Pass12345"},
            timeout=15,
        )
        assert r.status_code == 200, f"direct register failed: {r.status_code} {r.text[:200]}"
        assert r.json().get("ok") is True


# ---------- env-var-missing path (B) ----------

class TestServiceMisconfigured:
    """Restart netlify functions:serve with an empty env (no MONGODB_URI) and
    verify wrapHandler returns 503 / service_misconfigured instead of a raw 502.
    Always restores the original server in teardown.
    """
    proc = None
    env_backed_up = False

    @classmethod
    def _wait_up(cls, url: str, timeout: float = 25.0) -> bool:
        deadline = time.time() + timeout
        while time.time() < deadline:
            try:
                r = requests.get(url, timeout=2)
                if r.status_code < 600:
                    return True
            except Exception:
                pass
            time.sleep(0.5)
        return False

    @classmethod
    def setup_class(cls):
        # 1) Kill running functions server.
        subprocess.run(["pkill", "-9", "-f", "netlify functions"], check=False)
        time.sleep(1.5)

        # 2) Hide .env so netlify-cli doesn't auto-load it.
        env_path = os.path.join(NETLIFY_DIR, ".env")
        if os.path.exists(env_path):
            shutil.move(env_path, env_path + ".bak")
            cls.env_backed_up = True

        # 3) Start with an empty env (PATH + HOME only) + only JWT secrets so the
        #    function reaches the getDb() call and trips MONGODB_URI missing.
        env = {
            "PATH": os.environ.get("PATH", "/usr/bin:/bin"),
            "HOME": "/root",
            "ADMIN_SEED_SECRET": "x",
            "JWT_SECRET": "y",
            "JWT_REFRESH_SECRET": "z",
        }
        cls.proc = subprocess.Popen(
            ["./node_modules/.bin/netlify", "functions:serve", "--port", "9999"],
            cwd=NETLIFY_DIR,
            env=env,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            preexec_fn=os.setsid,
        )
        # Wait for serve to bind. We can't curl GET on the function path easily
        # (POST-only), so just sleep then probe with OPTIONS.
        assert cls._wait_up(f"{FN_BASE}/auth-register", timeout=25), (
            "netlify functions:serve did not come up on :9999 within 25s"
        )

    @classmethod
    def teardown_class(cls):
        # Stop the temporary process.
        if cls.proc:
            try:
                os.killpg(os.getpgid(cls.proc.pid), signal.SIGKILL)
            except Exception:
                pass
        subprocess.run(["pkill", "-9", "-f", "netlify functions"], check=False)
        time.sleep(1.0)

        # Restore .env.
        env_path = os.path.join(NETLIFY_DIR, ".env")
        if cls.env_backed_up and os.path.exists(env_path + ".bak"):
            shutil.move(env_path + ".bak", env_path)

        # Restart functions normally so other test files / app keep working.
        log = open("/tmp/netlify_restart.log", "ab")
        subprocess.Popen(
            ["./node_modules/.bin/netlify", "functions:serve", "--port", "9999"],
            cwd=NETLIFY_DIR,
            stdout=log,
            stderr=log,
            preexec_fn=os.setsid,
        )
        # Wait for it to come up.
        for _ in range(40):
            try:
                r = requests.post(
                    f"{FN_BASE}/auth-register",
                    json={"name": "warmup", "email": "warmup@x.test", "phone": "+234", "password": "Pass12345"},
                    timeout=2,
                )
                if r.status_code in (200, 400, 409, 429):
                    break
            except Exception:
                time.sleep(0.5)

    def test_register_returns_503_service_misconfigured(self):
        r = requests.post(
            f"{FN_BASE}/auth-register",
            json={"name": "Test", "email": "x@y.z", "phone": "+234", "password": "Pass12345"},
            timeout=15,
        )
        assert r.status_code == 503, f"expected 503, got {r.status_code} body={r.text[:300]}"
        # Must be valid JSON (not raw HTML 502).
        d = r.json()
        assert d.get("ok") is False
        assert d.get("error") == "service_misconfigured"
        assert "MONGODB_URI" in (d.get("detail") or "")

    def test_login_returns_503_service_misconfigured(self):
        r = requests.post(
            f"{FN_BASE}/auth-login",
            json={"email": "x@y.z", "password": "Pass12345"},
            timeout=15,
        )
        assert r.status_code == 503
        d = r.json()
        assert d.get("error") == "service_misconfigured"

    def test_proxy_also_returns_clean_json(self):
        # Hit through the Next.js proxy too — the frontend's real code path.
        r = requests.post(
            f"{WEB_BASE}/api/auth/register",
            json={"name": "Test", "email": "x@y.z", "phone": "+234", "password": "Pass12345"},
            timeout=15,
        )
        # Allow 502/503 status from proxy, but body must be parseable JSON with
        # error=service_misconfigured.
        ctype = r.headers.get("content-type", "")
        assert "json" in ctype.lower(), f"proxy returned non-JSON ({ctype}): {r.text[:200]}"
        d = r.json()
        assert d.get("error") == "service_misconfigured"
