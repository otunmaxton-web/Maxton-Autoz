"""Maxton Autoz - Roadside Assistance Backend
FastAPI + MongoDB + JWT + Emergent Google Auth + Stripe + Emergent LLM
"""
import os
import uuid
import logging
import random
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
    doc_number: Optional[str] = None  # NIN, license number, plate, policy number, etc.


class VerifyProviderIn(BaseModel):
    provider_id: str
    decision: Literal["approved", "rejected"]
    reason: Optional[str] = ""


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
    token = authorization.split(" ", 1)[1]
    # Try JWT first
    try:
        payload = pyjwt.decode(token, JWT_SECRET, algorithms=["HS256"])
        user_id = payload.get("user_id")
        user = await db.users.find_one({"user_id": user_id}, {"_id": 0, "password": 0})
        if user:
            return user
    except Exception:
        pass
    # Try Emergent session token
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


# --- Services catalog (Nigeria pricing, stored in kobo) ---
SERVICES = [
    {"id": "tow_light", "name": "Light-Duty Tow", "category": "tow", "icon": "truck", "base_price": 1800000, "eta_min": 25, "desc": "Standard car towing within Lagos (up to 15 km)"},
    {"id": "tow_heavy", "name": "Heavy-Duty Tow", "category": "tow", "icon": "truck", "base_price": 5500000, "eta_min": 40, "desc": "Trucks, SUVs, and heavy vehicles"},
    {"id": "tow_flatbed", "name": "Flatbed Tow", "category": "tow", "icon": "truck", "base_price": 3500000, "eta_min": 30, "desc": "Luxury / AWD safe flatbed transport"},
    {"id": "tire_change", "name": "Tire Change", "category": "tire", "icon": "circle", "base_price": 1000000, "eta_min": 20, "desc": "Flat tire replacement with spare"},
    {"id": "tire_swap", "name": "Seasonal Tire Swap", "category": "tire", "icon": "circle", "base_price": 1200000, "eta_min": 30, "desc": "Mobile tire installation"},
    {"id": "battery_boost", "name": "Battery Boost", "category": "battery", "icon": "battery-charging", "base_price": 700000, "eta_min": 15, "desc": "Jump start your dead battery"},
    {"id": "fuel_delivery", "name": "Fuel Delivery", "category": "fuel", "icon": "fuel", "base_price": 800000, "eta_min": 25, "desc": "Emergency petrol or diesel delivered to you"},
    {"id": "lockout", "name": "Lockout Assistance", "category": "lockout", "icon": "key", "base_price": 1000000, "eta_min": 20, "desc": "Locked keys in your car?"},
    {"id": "mechanic", "name": "Mobile Mechanic", "category": "mechanic", "icon": "wrench", "base_price": 2000000, "eta_min": 35, "desc": "Certified mechanic at your location"},
]


# --- Auth Routes ---
@api.post("/auth/register")
async def register(body: UserRegister):
    existing = await db.users.find_one({"email": body.email})
    if existing:
        raise HTTPException(400, "Email already registered")
    user_id = f"user_{uuid.uuid4().hex[:12]}"
    user_doc = {
        "user_id": user_id,
        "email": body.email,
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
    return {"token": token, "user": {k: v for k, v in user_doc.items() if k not in ("_id", "password")}}


@api.post("/auth/login")
async def login(body: UserLogin):
    user = await db.users.find_one({"email": body.email})
    if not user or not verify_password(body.password, user.get("password", "")):
        raise HTTPException(401, "Invalid credentials")
    token = make_token(user["user_id"])
    user.pop("_id", None)
    user.pop("password", None)
    await log_event("user_login", user["user_id"], {"method": "email"})
    return {"token": token, "user": user}


@api.get("/auth/me")
async def me(user=None):
    user = await get_current_user(user) if isinstance(user, str) else None
    raise HTTPException(401, "Use header")


@api.get("/auth/me-secure")
async def me_secure(authorization: Optional[str] = Header(None)):
    user = await get_current_user(authorization)
    return {"user": user}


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
    return {"token": session_token, "user": user}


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
    return {"ok": True, "status": body.decision}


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
            "Then recommend ONE service from this list: Light-Duty Tow, Heavy-Duty Tow, Flatbed Tow, "
            "Tire Change, Battery Boost, Fuel Delivery, Lockout Assistance, Mobile Mechanic. "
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
            "2. Service info: pricing, ETAs, coverage area (Lagos for now), service types (tow, tire, battery, fuel, lockout, mechanic)\n"
            "3. Day-to-day driving challenges: 'What do I do if my tire goes flat?', 'My battery is weak', 'I'm out of fuel', 'I locked my keys'\n"
            "4. Payment & billing questions (Stripe, ₦ pricing, refunds)\n"
            "5. Provider/driver onboarding questions\n"
            "6. Safety tips for stranded drivers\n\n"
            "PRICING (NGN):\n"
            "- Light Tow ₦18,000 · Heavy Tow ₦55,000 · Flatbed ₦35,000\n"
            "- Tire Change ₦10,000 · Battery Boost ₦7,000 · Fuel Delivery ₦8,000\n"
            "- Lockout ₦10,000 · Mobile Mechanic ₦20,000\n"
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
        {"email": "tunde@maxton.ng", "name": "Tunde Adeyemi", "phone": "+234 803 000 0101", "vehicle_type": "Flatbed Tow", "rating": 4.9},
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
