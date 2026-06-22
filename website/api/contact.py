"""Vercel Python serverless function: POST /api/contact

Receives Maxton Autoz marketing-site contact submissions.
- Validates payload
- Persists to MongoDB if MONGODB_URI is set (collection: contact_messages)
- Sends email via SendGrid if SENDGRID_API_KEY + SENDGRID_FROM_EMAIL + CONTACT_TO_EMAIL set
- Always logs to stdout (visible in Vercel dashboard → Logs)
- Returns JSON { ok: true, id: 'msg_...' }

Environment variables (set in Vercel → Project → Settings → Environment Variables):
  MONGODB_URI            (optional) full mongodb:// or mongodb+srv:// URL
  MONGODB_DB             (optional) default 'maxton_autoz'
  SENDGRID_API_KEY       (optional) SG.xxx
  SENDGRID_FROM_EMAIL    (optional) verified sender, e.g. noreply@maxtonautoz.com
  CONTACT_TO_EMAIL       (optional) where submissions are emailed, default hello@maxtonautoz.com
"""
from http.server import BaseHTTPRequestHandler
import json
import os
import re
import secrets
import sys
import urllib.request
import urllib.error
from datetime import datetime, timezone

# ---------------------- helpers ----------------------

EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
VALID_TOPICS = {"general", "fleet", "press", "partner", "support"}


def _validate(body):
    """Return (ok, error, normalized_dict)."""
    if not isinstance(body, dict):
        return False, "invalid_payload", None

    name = (body.get("name") or "").strip()
    email = (body.get("email") or "").strip().lower()
    phone = (body.get("phone") or "").strip()
    topic = (body.get("topic") or "general").strip()
    message = (body.get("message") or "").strip()

    if not name or len(name) > 120:
        return False, "invalid_name", None
    if not email or not EMAIL_RE.match(email) or len(email) > 200:
        return False, "invalid_email", None
    if len(phone) > 40:
        return False, "invalid_phone", None
    if topic not in VALID_TOPICS:
        topic = "general"
    if len(message) < 5 or len(message) > 4000:
        return False, "invalid_message", None

    return True, None, {
        "name": name,
        "email": email,
        "phone": phone,
        "topic": topic,
        "message": message,
    }


def _persist_mongo(doc):
    """Best-effort insert into MongoDB; never raises."""
    uri = os.environ.get("MONGODB_URI")
    if not uri:
        return False
    try:
        from pymongo import MongoClient  # type: ignore

        db_name = os.environ.get("MONGODB_DB", "maxton_autoz")
        client = MongoClient(uri, serverSelectionTimeoutMS=4000)
        client[db_name].contact_messages.insert_one(doc)
        return True
    except Exception as e:
        print(f"[contact] mongo insert failed: {e}", file=sys.stderr, flush=True)
        return False


def _send_sendgrid(doc):
    """Best-effort email via SendGrid; never raises."""
    api_key = os.environ.get("SENDGRID_API_KEY")
    sender = os.environ.get("SENDGRID_FROM_EMAIL")
    if not (api_key and sender):
        return False
    to_addr = os.environ.get("CONTACT_TO_EMAIL", "hello@maxtonautoz.com")
    payload = json.dumps({
        "personalizations": [{"to": [{"email": to_addr}]}],
        "from": {"email": sender, "name": "Maxton Website"},
        "reply_to": {"email": doc["email"], "name": doc["name"]},
        "subject": f"[Maxton site] {doc['topic']} from {doc['name']}",
        "content": [{
            "type": "text/plain",
            "value": (
                f"Name : {doc['name']}\n"
                f"Email: {doc['email']}\n"
                f"Phone: {doc['phone'] or '-'}\n"
                f"Topic: {doc['topic']}\n\n"
                f"{doc['message']}\n"
            ),
        }],
    }).encode("utf-8")
    try:
        req = urllib.request.Request(
            "https://api.sendgrid.com/v3/mail/send",
            data=payload,
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            },
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=6) as resp:
            if 200 <= resp.status < 300:
                return True
            print(f"[contact] sendgrid status={resp.status}", file=sys.stderr, flush=True)
            return False
    except (urllib.error.URLError, urllib.error.HTTPError, TimeoutError) as e:
        print(f"[contact] sendgrid failed: {e}", file=sys.stderr, flush=True)
        return False


# ---------------------- HTTP handler ----------------------

class handler(BaseHTTPRequestHandler):
    def _set_headers(self, status=200, extra=None):
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        if extra:
            for k, v in extra.items():
                self.send_header(k, v)
        self.end_headers()

    def _send_json(self, status, payload):
        self._set_headers(status)
        self.wfile.write(json.dumps(payload).encode("utf-8"))

    def do_OPTIONS(self):
        self._set_headers(204)

    def do_GET(self):
        # Convenience health-check
        self._send_json(200, {"ok": True, "endpoint": "contact", "method": "POST"})

    def do_POST(self):
        try:
            length = int(self.headers.get("content-length", 0))
            raw = self.rfile.read(length) if length else b"{}"
            try:
                body = json.loads(raw.decode("utf-8"))
            except (UnicodeDecodeError, json.JSONDecodeError):
                self._send_json(400, {"ok": False, "error": "invalid_json"})
                return

            ok, err, clean = _validate(body)
            if not ok:
                self._send_json(400, {"ok": False, "error": err})
                return

            doc = {
                "contact_id": f"msg_{secrets.token_hex(5)}",
                **clean,
                "ip": (self.headers.get("x-forwarded-for", "") or "").split(",")[0].strip()[:64],
                "user_agent": (self.headers.get("user-agent", "") or "")[:240],
                "created_at": datetime.now(timezone.utc).isoformat(),
                "status": "new",
                "source": "website",
            }

            stored = _persist_mongo(doc)
            emailed = _send_sendgrid(doc)
            print(
                f"[contact] {doc['topic']} from {doc['name']} <{doc['email']}> "
                f"phone={doc['phone'] or '-'} stored={stored} emailed={emailed} : "
                f"{doc['message'][:140]}",
                flush=True,
            )

            self._send_json(200, {
                "ok": True,
                "id": doc["contact_id"],
                "stored": stored,
                "emailed": emailed,
            })
        except Exception as e:  # last-resort safety net
            print(f"[contact] unhandled: {e}", file=sys.stderr, flush=True)
            self._send_json(500, {"ok": False, "error": "internal_error"})
