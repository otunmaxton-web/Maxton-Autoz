"""Maxton Autoz - Roadside Assistance Backend
FastAPI + MongoDB + JWT + Emergent Google Auth + Stripe + Emergent LLM
"""
import os
import uuid
import logging
import random
import secrets
import hashlib
from pathlib import Path
from datetime import datetime, timedelta, timezone
from typing import List, Optional, Literal

from fastapi import FastAPI, APIRouter, HTTPException, Header, Request, status
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, EmailStr, Field
import bcrypt
import jwt as pyjwt
import httpx
import stripe
from emergentintegrations.llm.chat import LlmChat, UserMessage

# --- Setup ---
ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

MONGO_URL = os.environ["MONGO_URL"]
DB_NAME = os.environ["DB_NAME"]
JWT_SECRET = os.environ["JWT_SECRET"]
EMERGENT_LLM_KEY = os.environ.get("EMERGENT_LLM_KEY", "")
STRIPE_API_KEY = os.environ.get("STRIPE_API_KEY", "")
APP_BASE_URL = os.environ.get("APP_BASE_URL", "")
SENDGRID_API_KEY = os.environ.get("SENDGRID_API_KEY", "")
SENDGRID_FROM_EMAIL = os.environ.get("SENDGRID_FROM_EMAIL", "noreply@maxton.ng")
DEV_OTP = os.environ.get("DEV_OTP", "123456")  # dev stub when SMS not configured

ADMIN_EMAILS = [e.strip().lower() for e in os.environ.get("ADMIN_EMAILS", "admin@maxton.ng").split(",") if e.strip()]

stripe.api_key = STRIPE_API_KEY

client = AsyncIOMotorClient(MONGO_URL)
db = client[DB_NAME]

app = FastAPI(title="Maxton Autoz API")
api = APIRouter(prefix="/api")

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("maxton")


# --- Models ---
class UserRegister(BaseModel):
    email: EmailStr
    password: str
    name: str
    phone: Optional[str] = None
    role: Literal["customer", "provider"] = "customer"


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class GoogleSessionIn(BaseModel):
    session_id: str
    role: Literal["customer", "provider"] = "customer"


class VehicleIn(BaseModel):
    make: str
    model: str
    year: int
    color: Optional[str] = None
    plate: str


class BookingIn(BaseModel):
    service_id: str
    vehicle_id: Optional[str] = None
    location_lat: float
    location_lng: float
    location_address: Optional[str] = ""
    notes: Optional[str] = ""
    emergency: bool = False


class AIChatIn(BaseModel):
    session_id: str
    message: str


class MaxChatIn(BaseModel):
    session_id: str
    message: str


class CheckoutIn(BaseModel):
    booking_id: str
    amount: int  # kobo (1 NGN = 100 kobo)
    currency: str = "ngn"


class AvailabilityIn(BaseModel):
    online: bool


class JobActionIn(BaseModel):
    booking_id: str
    action: Literal["accept", "decline", "arrived", "complete"]


class RatingIn(BaseModel):
    booking_id: str
    stars: int
    comment: Optional[str] = ""


class TrackEventIn(BaseModel):
    event_type: str
    meta: Optional[dict] = None


class DocumentUploadIn(BaseModel):
    doc_type: Literal["nin", "drivers_license", "vehicle_registration", "insurance", "vehicle_photo"]
    image_base64: str  # data:image/jpeg;base64,...
    doc_number: Optional[str] = None
    expires_at: Optional[str] = None  # ISO date (YYYY-MM-DD) — license/insurance only


class VerifyProviderIn(BaseModel):
    provider_id: str
    decision: Literal["approved", "rejected"]
    reason: Optional[str] = ""


class SendOtpIn(BaseModel):
    phone: str


class VerifyOtpIn(BaseModel):
    phone: str
    code: str


class ForgotPasswordIn(BaseModel):
    email: EmailStr


class ResetPasswordIn(BaseModel):
    token: str
    new_password: str = Field(..., min_length=8)


# --- Helpers ---
def hash_password(pw: str) -> str:
    return bcrypt.hashpw(pw.encode(), bcrypt.gensalt()).decode()


def verify_password(pw: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(pw.encode(), hashed.encode())
    except Exception:
        return False


def make_token(user_id: str) -> str:
    payload = {
        "user_id": user_id,
        "exp": datetime.now(timezone.utc) + timedelta(days=30),
    }
    return pyjwt.encode(payload, JWT_SECRET, algorithm="HS256")


async def get_current_user(authorization: Optional[str] = Header(None)):
    if not authorization or " " not in authorization:
        raise HTTPException(status_code=401, detail="Missing or malformed auth token")
    token = authorization.split(" ", 1)[1]
    # 1) Try the legacy FastAPI JWT (claim shape: { user_id }).
    try:
        payload = pyjwt.decode(token, JWT_SECRET, algorithms=["HS256"])
        user_id = payload.get("user_id")
        if user_id:
            user = await db.users.find_one({"user_id": user_id}, {"_id": 0, "password": 0})
            if user:
                return user
        # 2) D — Auth bridge: Netlify-issued access tokens. Same HS256 secret
        # (when JWT_SECRET / AUTH_SECRET are shared between deployments) but a
        # different claim shape: { typ: "access", sub: <numeric_id>, email, role, name, phone }.
        # When we see one of those, look up (or auto-mirror) the user by EMAIL
        # so the same human can hit both backends with a single login.
        if payload.get("typ") == "access" and payload.get("email"):
            email = str(payload.get("email")).strip().lower()
            user = await db.users.find_one({"email": email}, {"_id": 0, "password": 0})
            if user:
                return user
            # Auto-mirror: create a minimal local user record so subsequent
            # reads return data. Only done for VALIDATED Netlify JWTs — anyone
            # presenting a forged bearer would fail signature verification
            # already above.
            now = datetime.now(timezone.utc)
            new_user = {
                "user_id": f"netlify_{payload.get('sub') or uuid.uuid4().hex[:8]}",
                "email": email,
                "name": payload.get("name") or email.split("@")[0],
                "phone": payload.get("phone") or "",
                "role": "customer",
                "auth_source": "netlify_bridge",
                "created_at": now,
            }
            try:
                await db.users.insert_one(dict(new_user))
            except Exception as exc:
                logger.warning("[auth-bridge] mirror insert failed for %s: %s", email, exc)
            new_user.pop("_id", None)
            return new_user
    except Exception:
        pass
    # 3) Try Emergent session token.
    sess = await db.user_sessions.find_one({"session_token": token}, {"_id": 0})
    if sess:
        exp = sess.get("expires_at")
        if isinstance(exp, datetime) and exp.tzinfo is None:
            exp = exp.replace(tzinfo=timezone.utc)
        if exp and exp > datetime.now(timezone.utc):
            user = await db.users.find_one({"user_id": sess["user_id"]}, {"_id": 0, "password": 0})
            if user:
                return user
    raise HTTPException(status_code=401, detail="Invalid or expired token")


async def require_admin(authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    if (user.get("email") or "").lower() not in ADMIN_EMAILS:
        raise HTTPException(status_code=403, detail="Admin only")
    return user


def is_admin_email(email: Optional[str]) -> bool:
    return (email or "").lower() in ADMIN_EMAILS


def with_admin_flag(user_doc: dict) -> dict:
    """Attach is_admin flag (computed from ADMIN_EMAILS) to a user dict for client use."""
    if user_doc is None:
        return user_doc
    user_doc["is_admin"] = is_admin_email(user_doc.get("email"))
    return user_doc


async def log_event(event_type: str, user_id: Optional[str] = None, meta: Optional[dict] = None):
    """Fire-and-forget event logger for product analytics."""
    try:
        await db.events.insert_one({
            "event_type": event_type,
            "user_id": user_id,
            "meta": meta or {},
            "created_at": datetime.now(timezone.utc),
        })
    except Exception:
        logger.exception("Failed to log event %s", event_type)


def send_email(to: str, subject: str, html: str) -> bool:
    """Send email via SendGrid; logs to console if not configured."""
    if not SENDGRID_API_KEY or not to:
        logger.info("[EMAIL STUB] to=%s subject=%s", to, subject)
        return False
    try:
        from sendgrid import SendGridAPIClient
        from sendgrid.helpers.mail import Mail
        msg = Mail(
            from_email=SENDGRID_FROM_EMAIL,
            to_emails=to,
            subject=subject,
            html_content=html,
        )
        resp = SendGridAPIClient(SENDGRID_API_KEY).send(msg)
        return resp.status_code in (200, 202)
    except Exception as e:
        logger.exception("SendGrid send failed: %s", e)
        return False


def welcome_email_html(name: str, role: str) -> str:
    pro_block = (
        "<p><strong>Next step:</strong> Upload your government documents (NIN, Driver's License, "
        "Vehicle Registration, Insurance, Vehicle Photo) from the Account → Verification screen "
        "so we can approve you and start sending jobs your way.</p>"
        if role == "provider" else
        "<p><strong>Need help fast?</strong> Tap <em>Request Help Now</em> on the Home screen — one tap and a verified pro is on the way.</p>"
    )
    return f"""
    <div style="font-family: -apple-system, sans-serif; max-width: 580px; margin: 0 auto; padding: 24px; background: #0A0A0C; color: #fff;">
      <h1 style="color: #007AFF; letter-spacing: 1px;">MAXTON AUTOZ</h1>
      <h2 style="color: #fff; margin-top: 24px;">Welcome, {name} 👋</h2>
      <p style="color: #A1A1AA; line-height: 1.6;">
        Thanks for joining Maxton Autoz — Lagos's premium roadside assistance & on-demand mechanic platform.
      </p>
      {pro_block}
      <p style="color: #A1A1AA;">If you ever need support, chat with <strong>Max</strong> 24/7 from inside the app.</p>
      <p style="margin-top: 32px; color: #71717A; font-size: 12px;">Maxton Autoz · Lagos, Nigeria</p>
    </div>
    """


def expiry_email_html(name: str, doc_type: str, expires_at: str, days_left: int) -> str:
    label = {
        "drivers_license": "Driver's License",
        "insurance": "Insurance Certificate",
        "vehicle_registration": "Vehicle Registration",
    }.get(doc_type, doc_type)
    return f"""
    <div style="font-family: -apple-system, sans-serif; max-width: 580px; margin: 0 auto; padding: 24px; background: #0A0A0C; color: #fff;">
      <h1 style="color: #FF9500;">⚠️ Document Renewal Reminder</h1>
      <p style="color: #fff;">Hi {name},</p>
      <p style="color: #A1A1AA; line-height: 1.6;">
        Your <strong>{label}</strong> expires on <strong>{expires_at}</strong> ({days_left} days from today).
      </p>
      <p style="color: #A1A1AA;">
        Please renew it and re-upload from the Verification screen in your Maxton Autoz Pro app to keep accepting jobs.
      </p>
      <p style="margin-top: 32px; color: #71717A; font-size: 12px;">Maxton Autoz · Compliance Team</p>
    </div>
    """


def password_reset_email_html(name: str, reset_link: str) -> str:
    return f"""
    <div style="font-family: -apple-system, sans-serif; max-width: 580px; margin: 0 auto; padding: 24px; background: #0A0A0C; color: #fff;">
      <h1 style="color: #0A84FF; letter-spacing: 1px;">MAXTON AUTOZ</h1>
      <h2 style="color: #fff; margin-top: 24px;">Reset your password</h2>
      <p style="color: #A1A1AA; line-height: 1.6;">
        Hi {name or 'there'}, we received a request to reset the password on your Maxton Autoz account.
      </p>
      <p style="color: #A1A1AA; line-height: 1.6;">
        Tap the button below within <strong>15 minutes</strong> to choose a new password. If you didn't request this, you can safely ignore this email.
      </p>
      <p style="margin: 32px 0;">
        <a href="{reset_link}" style="background: #0A84FF; color: #fff; padding: 14px 28px; border-radius: 100px; text-decoration: none; font-weight: 700; letter-spacing: 1px;">RESET PASSWORD</a>
      </p>
      <p style="color: #71717A; font-size: 12px; word-break: break-all;">Or paste this link in your browser:<br/>{reset_link}</p>
      <p style="margin-top: 32px; color: #71717A; font-size: 12px;">Maxton Autoz · Account Security</p>
    </div>
    """


# --- Services catalog (Nigeria pricing, stored in kobo) ---
# CANONICAL SLUGS: must match website seed (/app/website-netlify/lib/service-seed.ts).
# Legacy aliases (mechanic / tow_light / tow_heavy / etc.) are kept as duplicate
# entries so older mobile builds continue to book successfully.
SERVICES = [
    # ─── Website canonical slugs ──────────────────────────────────────
    {"id": "mobile_mechanic", "name": "Mobile Mechanic", "category": "mechanic", "icon": "wrench", "base_price": 2000000, "eta_min": 35, "desc": "Certified mechanic at your location", "subservices": [
        {"id": "mm_vehicle_inspection", "name": "Vehicle Inspection", "desc": "60-point inspection + written report", "price": 2500000, "market_low": 2000000, "market_high": 4500000, "eta_min": 60},
        {"id": "mm_engine_diagnostics", "name": "Engine Diagnostics", "desc": "OBD-II scan + expert analysis", "price": 2000000, "market_low": 1500000, "market_high": 3500000, "eta_min": 45},
        {"id": "mm_brake_service", "name": "Brake Service", "desc": "Pads, rotors and brake fluid", "price": 3500000, "market_low": 2500000, "market_high": 8500000, "eta_min": 90},
        {"id": "mm_suspension_service", "name": "Suspension Service", "desc": "Shocks, struts, ball joints", "price": 4500000, "market_low": 3000000, "market_high": 12000000, "eta_min": 120},
        {"id": "mm_fleet_maintenance", "name": "Fleet Maintenance", "desc": "Custom quote for corporate fleets", "price": 0, "market_low": 0, "market_high": 0, "eta_min": 0},
    ]},
    {"id": "light_duty_tow", "name": "Light Duty Tow", "category": "tow", "icon": "truck", "base_price": 1800000, "eta_min": 25, "desc": "Sedan / SUV / pickup towing within Lagos"},
    {"id": "heavy_duty_tow", "name": "Heavy Duty Tow", "category": "tow", "icon": "truck", "base_price": 5500000, "eta_min": 40, "desc": "Trucks, buses, heavy equipment"},
    {"id": "tire_change", "name": "Tire Change", "category": "tire", "icon": "circle", "base_price": 1000000, "eta_min": 20, "desc": "Tire replacement, rotation, balancing"},
    {"id": "battery_service", "name": "Battery Service", "category": "battery", "icon": "battery-charging", "base_price": 700000, "eta_min": 15, "desc": "Boost, test, or replace your battery"},
    {"id": "car_rental_fleet", "name": "Car Rental Fleet", "category": "rental", "icon": "car", "base_price": 1500000, "eta_min": 45, "desc": "Sedans, SUVs, pickups, luxury, vans"},

    # ─── Legacy aliases (kept for older mobile builds) ────────────────
    {"id": "mechanic", "name": "Mobile Mechanic", "category": "mechanic", "icon": "wrench", "base_price": 2000000, "eta_min": 35, "desc": "Certified mechanic at your location", "subservices": [
        {"id": "mech_inspection", "name": "Inspection", "desc": "Full vehicle inspection & report", "price": 800000, "market_low": 500000, "market_high": 1000000, "eta_min": 30},
        {"id": "mech_diagnostic", "name": "Diagnostic", "desc": "OBD-II computer scan + fault analysis", "price": 1500000, "market_low": 1000000, "market_high": 2000000, "eta_min": 35},
        {"id": "mech_oil_change", "name": "Oil Change", "desc": "Engine oil + filter change (5W-30 standard)", "price": 2000000, "market_low": 1500000, "market_high": 2500000, "eta_min": 40},
        {"id": "mech_suspension", "name": "Suspension Repair", "desc": "Shock absorbers, struts, ball joints (per side)", "price": 4500000, "market_low": 3000000, "market_high": 8000000, "eta_min": 90},
    ]},
    {"id": "tow_light", "name": "Light-Duty Tow", "category": "tow", "icon": "truck", "base_price": 1800000, "eta_min": 25, "desc": "Standard car towing within Lagos (up to 15 km)"},
    {"id": "tow_heavy", "name": "Heavy-Duty Tow", "category": "tow", "icon": "truck", "base_price": 5500000, "eta_min": 40, "desc": "Trucks, SUVs, and heavy vehicles"},
    {"id": "battery_boost", "name": "Battery Boost", "category": "battery", "icon": "battery-charging", "base_price": 700000, "eta_min": 15, "desc": "Jump start your dead battery"},
    {"id": "car_rental", "name": "Car Rental", "category": "rental", "icon": "car", "base_price": 1500000, "eta_min": 45, "desc": "On-demand car rental — daily / hourly", "subservices": [
        {"id": "rental_sedan", "name": "Sedan / Car", "desc": "Compact sedan (Toyota Corolla / Honda Civic class)", "price": 1500000, "market_low": 1200000, "market_high": 2500000, "eta_min": 45},
        {"id": "rental_suv", "name": "SUV", "desc": "Mid-size SUV (Toyota RAV4 / Honda CR-V class)", "price": 3500000, "market_low": 2500000, "market_high": 5000000, "eta_min": 60},
        {"id": "rental_truck", "name": "Truck / Pickup", "desc": "Pickup truck (Toyota Hilux / Ford Ranger class)", "price": 5000000, "market_low": 3500000, "market_high": 6000000, "eta_min": 75},
    ]},
    {"id": "lockout", "name": "Lockout Assistance", "category": "lockout", "icon": "key", "base_price": 1000000, "eta_min": 20, "desc": "Locked keys in your car?"},
]


# --- Auth Routes ---
@api.post("/auth/register")
async def register(body: UserRegister):
    email = (body.email or "").strip().lower()
    if not email:
        raise HTTPException(400, "Email is required")
    existing = await db.users.find_one({"email": email})
    if existing:
        raise HTTPException(400, "Email already registered")
    user_id = f"user_{uuid.uuid4().hex[:12]}"
    user_doc = {
        "user_id": user_id,
        "email": email,
        "name": body.name,
        "phone": body.phone,
        "role": body.role,
        "password": hash_password(body.password),
        "online": False,
        "rating": 5.0,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.users.insert_one(user_doc)
    token = make_token(user_id)
    await log_event("user_signup", user_id, {"role": body.role, "method": "email"})
    send_email(email, "Welcome to Maxton Autoz 🚗", welcome_email_html(body.name, body.role))
    user_payload = {k: v for k, v in user_doc.items() if k not in ("_id", "password")}
    return {"token": token, "user": with_admin_flag(user_payload)}


@api.post("/auth/login")
async def login(body: UserLogin):
    email = (body.email or "").strip().lower()
    if not email or not body.password:
        raise HTTPException(400, "Email and password are required")
    user = await db.users.find_one({"email": email})
    if not user or not verify_password(body.password, user.get("password", "")):
        # Generic message for security, but log the reason
        logger.info("[LOGIN FAIL] email=%s reason=%s", email, "no-user" if not user else "wrong-pw")
        raise HTTPException(401, "Email or password is incorrect")
    token = make_token(user["user_id"])
    user.pop("_id", None)
    user.pop("password", None)
    await log_event("user_login", user["user_id"], {"method": "email"})
    return {"token": token, "user": with_admin_flag(user)}


@api.get("/auth/me")
async def me(user=None):
    user = await get_current_user(user) if isinstance(user, str) else None
    raise HTTPException(401, "Use header")


@api.get("/auth/me-secure")
async def me_secure(authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    return {"user": with_admin_flag(user)}


@api.post("/auth/send-otp")
async def send_otp(body: SendOtpIn):
    """Send SMS OTP for phone verification. DEV STUB: always returns code 123456."""
    phone = body.phone.strip()
    if len(phone) < 7:
        raise HTTPException(400, "Invalid phone")
    code = DEV_OTP
    expires = datetime.now(timezone.utc) + timedelta(minutes=5)
    await db.otps.update_one(
        {"phone": phone},
        {"$set": {"phone": phone, "code": code, "expires_at": expires, "attempts": 0}},
        upsert=True,
    )
    logger.info("[OTP STUB] phone=%s code=%s (SMS skipped — configure Twilio/Termii to enable)", phone, code)
    return {"ok": True, "dev_code": code, "expires_in_min": 5}


@api.post("/auth/verify-otp")
async def verify_otp(body: VerifyOtpIn):
    phone = body.phone.strip()
    rec = await db.otps.find_one({"phone": phone}, {"_id": 0})
    if not rec:
        raise HTTPException(400, "No OTP requested for this number")
    exp = rec.get("expires_at")
    if isinstance(exp, datetime) and exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    if exp and exp < datetime.now(timezone.utc):
        raise HTTPException(400, "OTP expired")
    if (rec.get("code") or "") != body.code.strip():
        await db.otps.update_one({"phone": phone}, {"$inc": {"attempts": 1}})
        raise HTTPException(400, "Invalid OTP")
    await db.otps.delete_one({"phone": phone})
    await db.users.update_one({"phone": phone}, {"$set": {"phone_verified": True}})
    return {"ok": True, "verified": True}


@api.post("/auth/forgot-password")
async def forgot_password(body: ForgotPasswordIn):
    """Generate a single-use, time-limited reset token and email it.
    Always returns success to prevent user enumeration. In mock mode (no SENDGRID_API_KEY),
    the reset link is logged to the backend console."""
    email = body.email.lower().strip()
    user = await db.users.find_one({"email": email})

    if user:
        raw_token = secrets.token_urlsafe(32)
        hashed_token = hashlib.sha256(raw_token.encode()).hexdigest()
        expiry = datetime.now(timezone.utc) + timedelta(minutes=15)

        await db.users.update_one(
            {"user_id": user["user_id"]},
            {"$set": {"reset_token": hashed_token, "reset_token_expiry": expiry}},
        )

        # Build links: web (preview/prod) + mobile deep link
        base = (APP_BASE_URL or "").rstrip("/")
        web_link = f"{base}/reset-password?token={raw_token}" if base else f"/reset-password?token={raw_token}"
        deep_link = f"maxtonautoz://reset-password?token={raw_token}"

        # Console-friendly log (mock mode shows the link)
        logger.info("[PASSWORD RESET] email=%s web=%s deep=%s expires_at=%s",
                    email, web_link, deep_link, expiry.isoformat())

        send_email(
            email,
            "Reset your Maxton Autoz password",
            password_reset_email_html(user.get("name", ""), web_link),
        )
        await log_event("password_reset_requested", user["user_id"], {"email": email})

    # Generic response — prevent user enumeration
    return {"ok": True, "message": "If that email exists, a reset link has been sent."}


@api.post("/auth/reset-password")
async def reset_password(body: ResetPasswordIn):
    """Validate the single-use reset token and update password."""
    if len(body.new_password) < 8:
        raise HTTPException(400, "Password must be at least 8 characters")

    hashed_token = hashlib.sha256(body.token.encode()).hexdigest()
    user = await db.users.find_one({
        "reset_token": hashed_token,
        "reset_token_expiry": {"$gt": datetime.now(timezone.utc)},
    })
    if not user:
        raise HTTPException(400, "Invalid or expired reset token")

    await db.users.update_one(
        {"user_id": user["user_id"]},
        {
            "$set": {"password": hash_password(body.new_password)},
            "$unset": {"reset_token": "", "reset_token_expiry": ""},
        },
    )
    await log_event("password_reset_completed", user["user_id"])
    return {"ok": True, "message": "Password updated successfully. Please sign in."}


@api.post("/auth/google/session")
async def google_session(body: GoogleSessionIn):
    """Exchange Emergent session_id for app session_token and create/find user."""
    async with httpx.AsyncClient(timeout=15) as cli:
        resp = await cli.get(
            "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data",
            headers={"X-Session-ID": body.session_id},
        )
    if resp.status_code != 200:
        raise HTTPException(401, "Google session invalid")
    data = resp.json()
    email = data["email"]
    name = data.get("name", email.split("@")[0])
    picture = data.get("picture")
    session_token = data["session_token"]

    user = await db.users.find_one({"email": email})
    if not user:
        user_id = f"user_{uuid.uuid4().hex[:12]}"
        user_doc = {
            "user_id": user_id,
            "email": email,
            "name": name,
            "picture": picture,
            "role": body.role,
            "online": False,
            "rating": 5.0,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        await db.users.insert_one(user_doc)
        user = user_doc
    user.pop("_id", None)
    user.pop("password", None)

    await db.user_sessions.update_one(
        {"session_token": session_token},
        {"$set": {
            "session_token": session_token,
            "user_id": user["user_id"],
            "expires_at": datetime.now(timezone.utc) + timedelta(days=7),
            "created_at": datetime.now(timezone.utc),
        }},
        upsert=True,
    )
    return {"token": session_token, "user": with_admin_flag(user)}


# --- Vehicles ---
@api.get("/vehicles")
async def list_vehicles(authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    items = await db.vehicles.find(
        {"user_id": user["user_id"]},
        {"_id": 0, "vehicle_id": 1, "make": 1, "model": 1, "year": 1, "color": 1, "plate": 1},
    ).to_list(50)
    return {"vehicles": items}


@api.post("/vehicles")
async def create_vehicle(body: VehicleIn, authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    doc = {
        "vehicle_id": f"veh_{uuid.uuid4().hex[:10]}",
        "user_id": user["user_id"],
        **body.model_dump(),
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.vehicles.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api.delete("/vehicles/{vehicle_id}")
async def delete_vehicle(vehicle_id: str, authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    await db.vehicles.delete_one({"vehicle_id": vehicle_id, "user_id": user["user_id"]})
    return {"ok": True}


# --- Services & Providers ---
@api.get("/services")
async def services():
    return {"services": SERVICES}


@api.get("/providers/nearby")
async def nearby_providers(lat: float = 0, lng: float = 0):
    # Seed-style mock nearby providers (online)
    providers = await db.users.find(
        {"role": "provider", "online": True},
        {"_id": 0, "user_id": 1, "name": 1, "rating": 1, "vehicle_type": 1, "online": 1},
    ).to_list(20)
    # Add mock distance/eta
    out = []
    for p in providers:
        out.append({
            **p,
            "distance_km": round(random.uniform(0.5, 6.0), 1),
            "eta_min": random.randint(8, 35),
            "lat": lat + random.uniform(-0.02, 0.02),
            "lng": lng + random.uniform(-0.02, 0.02),
        })
    return {"providers": out}


# --- Bookings ---
@api.post("/bookings")
async def create_booking(body: BookingIn, authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    svc = next((s for s in SERVICES if s["id"] == body.service_id), None)
    if not svc:
        raise HTTPException(400, "Unknown service")
    booking_id = f"bkg_{uuid.uuid4().hex[:10]}"
    # Auto-assign nearest available + VERIFIED provider only
    provider = await db.users.find_one(
        {"role": "provider", "online": True, "verification_status": "approved"},
        {"_id": 0, "password": 0},
    )
    doc = {
        "booking_id": booking_id,
        "user_id": user["user_id"],
        "service_id": body.service_id,
        "service_name": svc["name"],
        "vehicle_id": body.vehicle_id,
        "location": {"lat": body.location_lat, "lng": body.location_lng, "address": body.location_address},
        "notes": body.notes,
        "emergency": body.emergency,
        "price": svc["base_price"],
        "eta_min": svc["eta_min"],
        "status": "assigned" if provider else "searching",
        "provider_id": provider["user_id"] if provider else None,
        "provider_name": provider["name"] if provider else None,
        "payment_status": "pending",
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.bookings.insert_one(doc)
    doc.pop("_id", None)
    await log_event("booking_created", user["user_id"], {
        "booking_id": booking_id, "service_id": body.service_id,
        "price": svc["base_price"], "emergency": body.emergency,
    })
    return doc


@api.get("/bookings")
async def list_bookings(authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    q = {"user_id": user["user_id"]} if user["role"] == "customer" else {"provider_id": user["user_id"]}
    items = await db.bookings.find(
        q,
        {"_id": 0, "booking_id": 1, "service_id": 1, "service_name": 1, "status": 1,
         "price": 1, "eta_min": 1, "provider_name": 1, "payment_status": 1,
         "created_at": 1, "emergency": 1, "location": 1},
    ).sort("created_at", -1).to_list(100)
    return {"bookings": items}


@api.get("/bookings/{booking_id}")
async def get_booking(booking_id: str, authorization: Optional[str] = Header(None)):
    await get_current_user(authorization)
    bkg = await db.bookings.find_one({"booking_id": booking_id}, {"_id": 0})
    if not bkg:
        raise HTTPException(404, "Not found")
    return bkg


@api.post("/bookings/{booking_id}/cancel")
async def cancel_booking(booking_id: str, authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    await db.bookings.update_one(
        {"booking_id": booking_id, "user_id": user["user_id"]},
        {"$set": {"status": "cancelled"}},
    )
    return {"ok": True}


# --- Provider Routes ---
# DEPRECATED 2026-Q3: All `/provider/*` and `/admin/*-provider*` endpoints below
# have been superseded by the Postgres-backed Netlify functions
# (`/api/mechanics/*`, `/api/jobs/*`, `/api/admin/mechanics`,
#  `/api/jobs/earnings`). The mobile app no longer calls these. Routes are
# retained for one deploy cycle for safety, then can be removed. New code
# should NOT add anything here.
@api.post("/provider/availability")
async def set_availability(body: AvailabilityIn, authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    if user["role"] != "provider":
        raise HTTPException(403, "Provider only")
    await db.users.update_one({"user_id": user["user_id"]}, {"$set": {"online": body.online}})
    return {"online": body.online}


@api.get("/provider/jobs")
async def provider_jobs(authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    if user["role"] != "provider":
        raise HTTPException(403, "Provider only")
    # Show jobs assigned to this provider + open jobs (searching)
    mine = await db.bookings.find(
        {"$or": [{"provider_id": user["user_id"]}, {"status": "searching"}]},
        {"_id": 0, "booking_id": 1, "service_id": 1, "service_name": 1, "status": 1,
         "price": 1, "eta_min": 1, "emergency": 1, "location": 1, "notes": 1,
         "created_at": 1},
    ).sort("created_at", -1).to_list(50)
    return {"jobs": mine}


@api.post("/provider/job-action")
async def job_action(body: JobActionIn, authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    if user["role"] != "provider":
        raise HTTPException(403, "Provider only")
    status_map = {"accept": "assigned", "decline": "searching", "arrived": "arrived", "complete": "completed"}
    update = {"status": status_map[body.action]}
    if body.action == "accept":
        update["provider_id"] = user["user_id"]
        update["provider_name"] = user["name"]
    await db.bookings.update_one({"booking_id": body.booking_id}, {"$set": update})
    return {"ok": True, "status": update["status"]}


@api.get("/provider/earnings")
async def earnings(authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    if user["role"] != "provider":
        raise HTTPException(403, "Provider only")
    jobs = await db.bookings.find(
        {"provider_id": user["user_id"], "status": "completed"}, {"_id": 0}
    ).to_list(500)
    total = sum(j.get("price", 0) for j in jobs)
    # Weekly breakdown (mock split last 7 days)
    today = datetime.now(timezone.utc).date()
    weekly = []
    for i in range(6, -1, -1):
        d = today - timedelta(days=i)
        day_total = 0
        for j in jobs:
            try:
                jd = datetime.fromisoformat(j["created_at"].replace("Z", "+00:00")).date()
                if jd == d:
                    day_total += j["price"]
            except Exception:
                pass
        weekly.append({"day": d.strftime("%a"), "amount": day_total})
    return {
        "total_cents": total,
        "today_cents": weekly[-1]["amount"],
        "jobs_completed": len(jobs),
        "weekly": weekly,
    }


# --- Provider Document Verification (Nigeria) ---
@api.post("/provider/documents/upload")
async def upload_document(body: DocumentUploadIn, authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    if user["role"] != "provider":
        raise HTTPException(403, "Provider only")
    if len(body.image_base64) > 7_000_000:
        raise HTTPException(413, "Image too large (max ~5MB)")
    doc_id = f"doc_{uuid.uuid4().hex[:10]}"
    doc = {
        "doc_id": doc_id,
        "provider_id": user["user_id"],
        "doc_type": body.doc_type,
        "doc_number": body.doc_number,
        "image_base64": body.image_base64,
        "expires_at": body.expires_at,
        "status": "pending",
        "uploaded_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.provider_documents.update_one(
        {"provider_id": user["user_id"], "doc_type": body.doc_type},
        {"$set": doc},
        upsert=True,
    )
    current = await db.users.find_one({"user_id": user["user_id"]}, {"verification_status": 1, "_id": 0})
    if (current or {}).get("verification_status") != "approved":
        await db.users.update_one(
            {"user_id": user["user_id"]},
            {"$set": {"verification_status": "pending"}},
        )
    await log_event("doc_uploaded", user["user_id"], {"doc_type": body.doc_type})
    return {"ok": True, "doc_id": doc_id, "status": "pending"}


@api.get("/provider/documents")
async def list_documents(authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    if user["role"] != "provider":
        raise HTTPException(403, "Provider only")
    docs = await db.provider_documents.find(
        {"provider_id": user["user_id"]},
        {"_id": 0, "image_base64": 0},
    ).to_list(20)
    me = await db.users.find_one(
        {"user_id": user["user_id"]},
        {"_id": 0, "verification_status": 1, "verification_reason": 1},
    )
    return {
        "documents": docs,
        "verification_status": (me or {}).get("verification_status", "not_started"),
        "verification_reason": (me or {}).get("verification_reason", ""),
    }


@api.post("/admin/verify-provider")
async def verify_provider(body: VerifyProviderIn, authorization: Optional[str] = Header(None)):
    await require_admin(authorization)
    await db.users.update_one(
        {"user_id": body.provider_id, "role": "provider"},
        {"$set": {
            "verification_status": body.decision,
            "verification_reason": body.reason,
            "verified_at": datetime.now(timezone.utc).isoformat(),
        }},
    )
    await db.provider_documents.update_many(
        {"provider_id": body.provider_id},
        {"$set": {"status": body.decision}},
    )
    await log_event("provider_verified", body.provider_id, {"decision": body.decision})
    # Notify provider via email
    pro = await db.users.find_one({"user_id": body.provider_id}, {"_id": 0})
    if pro and pro.get("email"):
        subj = "✅ You're a Verified Maxton Pro" if body.decision == "approved" else "❌ Verification Action Needed"
        html = welcome_email_html(pro.get("name", "Pro"), "provider") if body.decision == "approved" else \
            f"<p>Hi {pro.get('name')}, your verification was rejected. Reason: {body.reason or 'See app for details'}.</p>"
        send_email(pro["email"], subj, html)
    return {"ok": True, "status": body.decision}


@api.get("/admin/check-expiries")
async def check_expiries(authorization: Optional[str] = Header(None)):
    """Find docs expiring within 30 days and email the pros (idempotent: marks notified_at)."""
    await require_admin(authorization)
    now = datetime.now(timezone.utc)
    # `soon` is referenced for the 30-day window via `days_left` math below.
    _soon = now + timedelta(days=30)  # noqa: F841 — kept for docs/inspection
    notified = 0
    cursor = db.provider_documents.find({
        "doc_type": {"$in": ["drivers_license", "insurance", "vehicle_registration"]},
        "expires_at": {"$ne": None},
    }, {"_id": 0})
    async for d in cursor:
        try:
            exp = datetime.fromisoformat(d["expires_at"]).replace(tzinfo=timezone.utc)
        except Exception:
            continue
        days_left = (exp - now).days
        if 0 < days_left <= 30:
            last = d.get("expiry_notified_at")
            if last:
                try:
                    last_dt = datetime.fromisoformat(last).replace(tzinfo=timezone.utc)
                    if (now - last_dt).days < 7:
                        continue  # already notified within last 7 days
                except Exception:
                    pass
            pro = await db.users.find_one({"user_id": d["provider_id"]}, {"_id": 0})
            if pro and pro.get("email"):
                sent = send_email(
                    pro["email"],
                    f"⚠️ Renew your {d['doc_type'].replace('_',' ').title()} — {days_left} days left",
                    expiry_email_html(pro.get("name", "Pro"), d["doc_type"], d["expires_at"], days_left),
                )
                if sent:
                    notified += 1
            await db.provider_documents.update_one(
                {"doc_id": d["doc_id"]},
                {"$set": {"expiry_notified_at": now.isoformat()}},
            )
    return {"ok": True, "notified": notified}


@api.get("/admin/pending-providers")
async def pending_providers(authorization: Optional[str] = Header(None)):
    await require_admin(authorization)
    pros = await db.users.find(
        {"role": "provider", "verification_status": {"$in": ["pending", "rejected", "not_started"]}},
        {"_id": 0, "password": 0},
    ).to_list(100)
    for p in pros:
        p["doc_count"] = await db.provider_documents.count_documents({"provider_id": p["user_id"]})
    return {"providers": pros}


@api.get("/admin/provider/{provider_id}/documents")
async def admin_get_provider_docs(provider_id: str, authorization: Optional[str] = Header(None)):
    """Admin views all docs (with base64 images) for a specific provider."""
    await require_admin(authorization)
    pro = await db.users.find_one(
        {"user_id": provider_id, "role": "provider"},
        {"_id": 0, "password": 0},
    )
    if not pro:
        raise HTTPException(404, "Provider not found")
    docs = await db.provider_documents.find(
        {"provider_id": provider_id}, {"_id": 0},
    ).to_list(20)
    return {"provider": pro, "documents": docs}


# --- AI Diagnose ---
@api.post("/ai/diagnose")
async def ai_diagnose(body: AIChatIn, authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    if not EMERGENT_LLM_KEY:
        raise HTTPException(500, "AI not configured")
    chat = LlmChat(
        api_key=EMERGENT_LLM_KEY,
        session_id=f"diag_{user['user_id']}_{body.session_id}",
        system_message=(
            "You are an expert automotive technician for Maxton Autoz, a roadside assistance service. "
            "Help the user diagnose their car issue in 2-3 short sentences. "
            "Then recommend ONE service from this list: Mobile Mechanic, Light-Duty Tow, Heavy-Duty Tow, "
            "Tire Change, Battery Boost, Car Rental, Lockout Assistance. "
            "Format your response as: \n[Diagnosis: <text>]\n[Recommended: <service name>]\n[Urgency: low/medium/high]\n"
            "Be empathetic — users may be stranded."
        ),
    ).with_model("anthropic", "claude-sonnet-4-5-20250929")
    try:
        reply = await chat.send_message(UserMessage(text=body.message))
    except Exception as e:
        logger.exception("AI error")
        raise HTTPException(502, f"AI service error: {e}")
    # Save to history
    await db.ai_messages.insert_one({
        "user_id": user["user_id"],
        "session_id": body.session_id,
        "user_msg": body.message,
        "ai_reply": reply,
        "created_at": datetime.now(timezone.utc).isoformat(),
    })
    await log_event("ai_diagnose", user["user_id"], {"session_id": body.session_id})
    return {"reply": reply}


# --- Max — 24/7 AI Customer Support ---
@api.post("/ai/max")
async def ai_max(body: MaxChatIn, authorization: Optional[str] = Header(None)):
    """Max — Maxton Autoz's 24/7 friendly AI customer support."""
    user = None
    user_id = "guest"
    try:
        if authorization:
            user = await get_current_user(authorization)
            user_id = user["user_id"]
    except Exception:
        pass

    if not EMERGENT_LLM_KEY:
        raise HTTPException(500, "AI not configured")

    user_name = user.get("name", "there") if user else "there"
    chat = LlmChat(
        api_key=EMERGENT_LLM_KEY,
        session_id=f"max_{user_id}_{body.session_id}",
        system_message=(
            f"You are Max, the friendly 24/7 customer support assistant for Maxton Autoz — "
            f"Nigeria's premium roadside assistance and on-demand mechanic platform based in Lagos. "
            f"You are talking to {user_name}.\n\n"
            "YOUR PERSONALITY:\n"
            "- Warm, calm, reassuring — many users are stressed or stranded.\n"
            "- Friendly Nigerian English when natural (e.g. 'No wahala', 'I dey here for you') but stay professional.\n"
            "- Concise answers (2-4 sentences max unless asked for detail).\n"
            "- End with a clear next step or follow-up question.\n\n"
            "WHAT YOU HELP WITH:\n"
            "1. App questions: how to book, track, pay, register vehicle, change account info\n"
            "2. Service info: pricing, ETAs, coverage area (Lagos for now), service types (tow, tire, battery, car rental, lockout, mechanic)\n"
            "3. Day-to-day driving challenges: 'What do I do if my tire goes flat?', 'My battery is weak', 'I need a rental while my car is repaired', 'I locked my keys'\n"
            "4. Payment & billing questions (Stripe, ₦ pricing, refunds)\n"
            "5. Provider/driver onboarding questions\n"
            "6. Safety tips for stranded drivers\n\n"
            "PRICING (NGN):\n"
            "- Mobile Mechanic ₦20,000 · Light Tow ₦18,000 · Heavy Tow ₦55,000\n"
            "- Tire Change ₦10,000 · Battery Boost ₦7,000 · Car Rental ₦15,000/day\n"
            "- Lockout ₦10,000\n"
            "- Maxton Premium subscription ₦4,999/month for unlimited rescues\n\n"
            "WHEN TO ESCALATE:\n"
            "- For active mechanical issues, suggest the 🤖 AI Mechanic tab for vehicle diagnosis.\n"
            "- For emergencies, tell them to tap 'Request Help Now' on the Home screen.\n"
            "- If you don't know something specific (e.g., personal booking details), say so honestly and suggest where to find it in the app.\n\n"
            "Never invent prices, ETAs, or fake support phone numbers. Stay helpful, human, and brief."
        ),
    ).with_model("anthropic", "claude-sonnet-4-5-20250929")
    try:
        reply = await chat.send_message(UserMessage(text=body.message))
    except Exception as e:
        logger.exception("Max AI error")
        raise HTTPException(502, f"AI service error: {e}")
    await db.max_messages.insert_one({
        "user_id": user_id,
        "session_id": body.session_id,
        "user_msg": body.message,
        "ai_reply": reply,
        "created_at": datetime.now(timezone.utc).isoformat(),
    })
    await log_event("max_chat", user_id if user else None, {"session_id": body.session_id})
    return {"reply": reply}


# --- Stripe Payments ---
@api.post("/payments/create-checkout")
async def create_checkout(body: CheckoutIn, authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    bkg = await db.bookings.find_one({"booking_id": body.booking_id, "user_id": user["user_id"]}, {"_id": 0})
    if not bkg:
        raise HTTPException(404, "Booking not found")
    try:
        session = stripe.checkout.Session.create(
            mode="payment",
            line_items=[{
                "price_data": {
                    "currency": body.currency,
                    "product_data": {"name": f"Maxton Autoz - {bkg['service_name']}"},
                    "unit_amount": body.amount,
                },
                "quantity": 1,
            }],
            client_reference_id=body.booking_id,
            success_url=f"{APP_BASE_URL}/payment-success?session_id={{CHECKOUT_SESSION_ID}}",
            cancel_url=f"{APP_BASE_URL}/payment-cancel",
            metadata={"booking_id": body.booking_id, "user_id": user["user_id"]},
        )
    except Exception as e:
        logger.exception("Stripe error")
        raise HTTPException(502, f"Stripe error: {e}")
    await db.payments.insert_one({
        "booking_id": body.booking_id,
        "stripe_session_id": session.id,
        "amount": body.amount,
        "currency": body.currency,
        "status": "pending",
        "created_at": datetime.now(timezone.utc).isoformat(),
    })
    return {"checkout_url": session.url, "session_id": session.id}


@api.get("/payments/status/{session_id}")
async def payment_status(session_id: str, authorization: Optional[str] = Header(None)):
    await get_current_user(authorization)
    try:
        session = stripe.checkout.Session.retrieve(session_id)
    except Exception as e:
        raise HTTPException(502, f"Stripe error: {e}")
    if session.payment_status == "paid":
        await db.payments.update_one({"stripe_session_id": session_id}, {"$set": {"status": "paid"}})
        bkid = session.metadata.get("booking_id") if session.metadata else session.client_reference_id
        if bkid:
            await db.bookings.update_one({"booking_id": bkid}, {"$set": {"payment_status": "paid"}})
    return {"status": session.status, "payment_status": session.payment_status}


# --- Ratings ---
@api.post("/ratings")
async def rate(body: RatingIn, authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    bkg = await db.bookings.find_one({"booking_id": body.booking_id, "user_id": user["user_id"]}, {"_id": 0})
    if not bkg:
        raise HTTPException(404, "Booking not found")
    await db.ratings.insert_one({
        "booking_id": body.booking_id,
        "user_id": user["user_id"],
        "provider_id": bkg.get("provider_id"),
        "stars": body.stars,
        "comment": body.comment,
        "created_at": datetime.now(timezone.utc).isoformat(),
    })
    await db.bookings.update_one({"booking_id": body.booking_id}, {"$set": {"rating": body.stars}})
    return {"ok": True}


@api.post("/events/track")
async def track_event(body: TrackEventIn, authorization: Optional[str] = Header(None)):
    """Client-side event mirror for Firebase fallback. Anonymous tracking allowed."""
    user_id = None
    try:
        if authorization:
            u = await get_current_user(authorization)
            user_id = u.get("user_id")
    except Exception:
        pass
    await log_event(body.event_type, user_id, body.meta or {})
    return {"ok": True}


# --- Admin / Analytics ---
@api.get("/admin/stats")
async def admin_stats(authorization: Optional[str] = Header(None)):
    await require_admin(authorization)
    now = datetime.now(timezone.utc)
    last_7d = now - timedelta(days=7)
    last_30d = now - timedelta(days=30)

    total_users = await db.users.count_documents({})
    customers = await db.users.count_documents({"role": "customer"})
    providers = await db.users.count_documents({"role": "provider"})
    online_pros = await db.users.count_documents({"role": "provider", "online": True})
    total_bookings = await db.bookings.count_documents({})
    completed = await db.bookings.count_documents({"status": "completed"})
    cancelled = await db.bookings.count_documents({"status": "cancelled"})
    in_progress = await db.bookings.count_documents({"status": {"$in": ["assigned", "arrived", "searching"]}})
    paid = await db.payments.count_documents({"status": "paid"})

    revenue_agg = await db.bookings.aggregate([
        {"$match": {"status": "completed"}},
        {"$group": {"_id": None, "total": {"$sum": "$price"}}},
    ]).to_list(1)
    revenue_kobo = revenue_agg[0]["total"] if revenue_agg else 0

    # Signups last 7 days
    signups_7d = await db.events.count_documents({
        "event_type": "user_signup",
        "created_at": {"$gte": last_7d},
    })
    bookings_7d = await db.bookings.count_documents({
        "created_at": {"$gte": last_7d.isoformat()},
    })
    ai_30d = await db.events.count_documents({
        "event_type": "ai_diagnose",
        "created_at": {"$gte": last_30d},
    })

    # Top services by booking volume
    top_services = await db.bookings.aggregate([
        {"$group": {"_id": "$service_name", "count": {"$sum": 1}, "revenue": {"$sum": "$price"}}},
        {"$sort": {"count": -1}},
        {"$limit": 5},
    ]).to_list(5)
    top_services = [{"name": t["_id"], "count": t["count"], "revenue_kobo": t["revenue"]} for t in top_services if t["_id"]]

    # 7-day time series for live chart (bookings + signups per day)
    daily = []
    for i in range(6, -1, -1):
        day_start = (now - timedelta(days=i)).replace(hour=0, minute=0, second=0, microsecond=0)
        day_end = day_start + timedelta(days=1)
        bk = await db.bookings.count_documents({
            "created_at": {"$gte": day_start.isoformat(), "$lt": day_end.isoformat()},
        })
        su = await db.events.count_documents({
            "event_type": "user_signup",
            "created_at": {"$gte": day_start, "$lt": day_end},
        })
        rev_agg = await db.bookings.aggregate([
            {"$match": {"status": "completed", "created_at": {"$gte": day_start.isoformat(), "$lt": day_end.isoformat()}}},
            {"$group": {"_id": None, "total": {"$sum": "$price"}}},
        ]).to_list(1)
        rev = rev_agg[0]["total"] if rev_agg else 0
        daily.append({
            "day": day_start.strftime("%a"),
            "date": day_start.strftime("%b %d"),
            "bookings": bk,
            "signups": su,
            "revenue_kobo": rev,
        })

    return {
        "users": {
            "total": total_users,
            "customers": customers,
            "providers": providers,
            "online_providers": online_pros,
            "signups_last_7d": signups_7d,
        },
        "bookings": {
            "total": total_bookings,
            "completed": completed,
            "cancelled": cancelled,
            "in_progress": in_progress,
            "last_7d": bookings_7d,
        },
        "revenue": {
            "total_kobo": revenue_kobo,
            "total_ngn": revenue_kobo // 100,
            "paid_payments": paid,
        },
        "ai_diagnoses_last_30d": ai_30d,
        "top_services": top_services,
        "daily": daily,
    }


@api.get("/admin/events")
async def admin_events(limit: int = 50, authorization: Optional[str] = Header(None)):
    await require_admin(authorization)
    events = await db.events.find(
        {},
        {"_id": 0, "event_type": 1, "user_id": 1, "meta": 1, "created_at": 1},
    ).sort("created_at", -1).to_list(min(limit, 200))
    for e in events:
        if isinstance(e.get("created_at"), datetime):
            e["created_at"] = e["created_at"].isoformat()
    return {"events": events}


# --- Seed Providers ---
@api.post("/seed")
async def seed():
    """Idempotent seed of demo providers (Nigeria launch)."""
    # Remove legacy US providers if present
    await db.users.delete_many({"email": {"$in": ["marcus@maxton.com", "diana@maxton.com", "jamal@maxton.com"]}})
    providers = [
        {"email": "tunde@maxton.ng", "name": "Tunde Adeyemi", "phone": "+234 803 000 0101", "vehicle_type": "Heavy-Duty Tow", "rating": 4.9},
        {"email": "chioma@maxton.ng", "name": "Chioma Okafor", "phone": "+234 805 000 0102", "vehicle_type": "Mobile Mechanic Van", "rating": 4.8},
        {"email": "emeka@maxton.ng", "name": "Emeka Nwosu", "phone": "+234 802 000 0103", "vehicle_type": "Heavy-Duty Tow", "rating": 5.0},
    ]
    for p in providers:
        existing = await db.users.find_one({"email": p["email"]})
        if existing:
            continue
        await db.users.insert_one({
            "user_id": f"user_{uuid.uuid4().hex[:12]}",
            "email": p["email"],
            "name": p["name"],
            "phone": p["phone"],
            "vehicle_type": p["vehicle_type"],
            "role": "provider",
            "online": True,
            "rating": p["rating"],
            "verification_status": "approved",
            "password": hash_password("Provider@123"),
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
    count = await db.users.count_documents({"role": "provider"})
    return {"ok": True, "providers": count}


@api.get("/")
async def root():
    return {"app": "Maxton Autoz", "status": "ok"}



# ------------------------------ Marketing Website ------------------------------
class ContactMessage(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    email: EmailStr
    phone: Optional[str] = Field(None, max_length=40)
    topic: Literal["general", "fleet", "press", "partner", "support"] = "general"
    message: str = Field(..., min_length=5, max_length=4000)


@api.post("/contact")
async def submit_contact(body: ContactMessage, request: Request):
    """Receive a contact-form submission from the marketing website."""
    doc = {
        "contact_id": f"msg_{secrets.token_hex(5)}",
        "name": body.name.strip(),
        "email": body.email.lower().strip(),
        "phone": (body.phone or "").strip(),
        "topic": body.topic,
        "message": body.message.strip(),
        "user_agent": request.headers.get("user-agent", "")[:240],
        "ip": (request.client.host if request.client else "")[:64],
        "created_at": datetime.now(timezone.utc),
        "status": "new",
    }
    await db.contact_messages.insert_one(doc)
    # Surface in backend logs so the team sees it immediately even without email wiring
    logger.info(
        f"[CONTACT] {doc['topic']} from {doc['name']} <{doc['email']}> phone={doc['phone'] or '-'} : {doc['message'][:140]}"
    )
    # Try to send via SendGrid if configured (best-effort, never blocks the response)
    if SENDGRID_API_KEY and SENDGRID_FROM_EMAIL:
        try:
            async with httpx.AsyncClient(timeout=6) as cx:
                await cx.post(
                    "https://api.sendgrid.com/v3/mail/send",
                    headers={"Authorization": f"Bearer {SENDGRID_API_KEY}"},
                    json={
                        "personalizations": [{"to": [{"email": "hello@maxtonautoz.com"}]}],
                        "from": {"email": SENDGRID_FROM_EMAIL, "name": "Maxton Website"},
                        "reply_to": {"email": doc["email"], "name": doc["name"]},
                        "subject": f"[Maxton site] {doc['topic']} from {doc['name']}",
                        "content": [
                            {
                                "type": "text/plain",
                                "value": (
                                    f"Name : {doc['name']}\nEmail: {doc['email']}\nPhone: {doc['phone']}\n"
                                    f"Topic: {doc['topic']}\n\n{doc['message']}"
                                ),
                            }
                        ],
                    },
                )
        except Exception as e:
            logger.warning(f"[CONTACT] SendGrid failed: {e}")
    return {"ok": True, "id": doc["contact_id"]}



# --- Startup ---
@app.on_event("startup")
async def on_start():
    await db.users.create_index("email", unique=True)
    await db.users.create_index("user_id", unique=True)
    await db.user_sessions.create_index("session_token", unique=True)
    await db.user_sessions.create_index("expires_at", expireAfterSeconds=0)
    await db.bookings.create_index("booking_id", unique=True)
    await db.vehicles.create_index("vehicle_id", unique=True)
    # auto-seed providers on first start
    if await db.users.count_documents({"role": "provider"}) == 0:
        await seed()


@app.on_event("shutdown")
async def on_stop():
    client.close()


app.include_router(api)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
