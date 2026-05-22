# Maxton Autoz 🚗🆘

Premium roadside assistance & on-demand mechanic platform — built with Expo React Native + FastAPI + MongoDB.
Inspired by Uber + AAA. Two role-based experiences: **Customer** and **Service Pro**.

## ✨ Features

### Customer App
- Auth (JWT email/password + Emergent Google sign-in)
- Home dashboard with nearby providers + one-tap "Request Help Now" emergency CTA
- 9 services: Light/Heavy/Flatbed Tow, Tire Change, Tire Swap, Battery Boost, Fuel Delivery, Lockout, Mobile Mechanic
- Booking flow with GPS, live tracking screen with ETA countdown, call/cancel/pay
- AI Mechanic chat (Claude Sonnet 4.5) for symptom diagnosis
- Vehicle registry, service history, ratings
- Stripe Checkout payments (test mode)
- Maxton Premium subscription upsell

### Provider App
- Availability toggle (online/offline)
- Real-time job feed with Accept → Arrived → Complete state machine
- Earnings dashboard with 7-day bar chart + instant payout

## 🛠 Tech Stack

- **Frontend**: Expo SDK 54, Expo Router (file-based), React Native 0.81, react-native-reanimated, expo-secure-store, axios
- **Backend**: FastAPI, Motor (async MongoDB), JWT auth, bcrypt, httpx
- **Integrations**: Stripe Python SDK, emergentintegrations (Anthropic Claude Sonnet 4.5), Emergent OAuth
- **DB**: MongoDB

## 📂 Project Structure

```
app/
├── backend/
│   ├── server.py             # All FastAPI routes (auth, bookings, AI, Stripe, provider)
│   ├── requirements.txt
│   └── .env                  # Secrets (gitignored)
├── frontend/
│   ├── app/                  # Expo Router routes
│   │   ├── _layout.tsx
│   │   ├── index.tsx
│   │   ├── onboarding.tsx
│   │   ├── (auth)/           # login.tsx, signup.tsx
│   │   ├── (customer)/       # home, booking, tracking, diagnose, history, vehicles, account
│   │   └── (provider)/       # jobs, earnings, account
│   ├── src/
│   │   ├── api.ts            # axios + colors constants
│   │   ├── context/AuthContext.tsx
│   │   └── utils/storage/    # SecureStore wrapper
│   ├── package.json
│   └── .env                  # EXPO_PUBLIC_BACKEND_URL (gitignored)
└── memory/
    ├── PRD.md
    └── test_credentials.md   # Seeded provider creds (gitignored)
```

## 🚀 Getting Started

### Backend
```bash
cd app/backend
pip install -r requirements.txt
# Create .env with: MONGO_URL, DB_NAME, JWT_SECRET, EMERGENT_LLM_KEY, STRIPE_API_KEY, APP_BASE_URL
uvicorn server:app --host 0.0.0.0 --port 8001 --reload
```

### Frontend
```bash
cd app/frontend
yarn install
# Create .env with: EXPO_PUBLIC_BACKEND_URL=https://your-backend-url
yarn start
```

### Seed data
3 demo providers (marcus, diana, jamal @maxton.com / password `Provider@123`) auto-seed on first backend start.
Trigger manually: `curl -X POST $BACKEND_URL/api/seed`.

## 🔑 Required Environment Variables

### `backend/.env`
| Key | Description |
|---|---|
| `MONGO_URL` | MongoDB connection URI |
| `DB_NAME` | Database name (e.g. `maxton_autoz`) |
| `JWT_SECRET` | Random 32+ char string |
| `EMERGENT_LLM_KEY` | Emergent universal key for Claude/OpenAI/Gemini |
| `STRIPE_API_KEY` | Stripe secret key `sk_test_...` |
| `APP_BASE_URL` | Public URL used in Stripe redirect URLs |

### `frontend/.env`
| Key | Description |
|---|---|
| `EXPO_PUBLIC_BACKEND_URL` | Public URL of your backend |
| `EXPO_PACKAGER_PROXY_URL` | (managed by Emergent — do not edit) |
| `EXPO_PACKAGER_HOSTNAME` | (managed by Emergent — do not edit) |

## 🔌 Integration Status

| Integration | Status | Notes |
|---|---|---|
| JWT email/password auth | ✅ | bcrypt + 30-day tokens |
| Emergent Google OAuth | ✅ | Via auth.emergentagent.com |
| Emergent LLM (Claude Sonnet 4.5) | ✅ | AI Mechanic chat |
| Stripe Checkout | ⚠️ | Code complete; needs real `sk_test_...` key |
| Google Maps | ❌ | Currently mocked with styled image (no API key) |
| PayPal | ❌ | Not yet integrated |

## 📡 API Routes (all prefixed `/api`)

- `POST /auth/{register,login,google/session}`, `GET /auth/me-secure`
- `GET|POST|DELETE /vehicles`
- `GET /services`, `GET /providers/nearby`
- `POST /bookings`, `GET /bookings`, `GET /bookings/{id}`, `POST /bookings/{id}/cancel`
- `POST /provider/availability`, `GET /provider/jobs`, `POST /provider/job-action`, `GET /provider/earnings`
- `POST /ai/diagnose`
- `POST /payments/create-checkout`, `GET /payments/status/{session_id}`
- `POST /ratings`
- `POST /seed`

## 📦 Deployment

Built and deployed on Emergent Kubernetes:
- Backend serves at `https://<subdomain>.preview.emergentagent.com/api/*` (port 8001)
- Frontend Metro/Expo at `https://<subdomain>.preview.emergentagent.com/` (port 3000)
- Use the **Publish** button in Emergent UI to deploy

## 📝 License

Proprietary. © 2026 Maxton Autoz.
