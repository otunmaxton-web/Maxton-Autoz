// Firebase Analytics wrapper for Maxton Autoz.
// Path C: JS SDK now (works in Expo Go + Web preview), switch to
// @react-native-firebase/analytics at native production publish.
//
// Activates only when EXPO_PUBLIC_FIREBASE_API_KEY is set in frontend/.env.
// Until then, every track() call gracefully no-ops + mirrors to backend /api/events.
import { Platform } from "react-native";
import { initializeApp, getApps, FirebaseApp } from "firebase/app";
import { websiteApi } from "@/src/services/website";

let app: FirebaseApp | null = null;
let analytics: any = null;
let ready = false;

const config = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
  measurementId: process.env.EXPO_PUBLIC_FIREBASE_MEASUREMENT_ID,
};

export async function initAnalytics() {
  if (ready) return;
  if (!config.apiKey || !config.projectId) {
    // Firebase not configured — backend mirror only
    ready = true;
    return;
  }
  try {
    app = getApps()[0] || initializeApp(config as any);
    // Analytics requires browser env; only init on web platform
    if (Platform.OS === "web") {
      const { getAnalytics, isSupported } = await import("firebase/analytics");
      if (await isSupported()) {
        analytics = getAnalytics(app);
      }
    }
  } catch (e) {
    console.warn("[firebase] init failed", e);
  }
  ready = true;
}

/**
 * Track an event. Fires both to Firebase Analytics (when available)
 * and mirrors to our backend /api/events for the in-app admin dashboard.
 */
export async function track(eventName: string, params?: Record<string, any>) {
  // Ship to Netlify Postgres (`analytics_events` table) via /api/events/track.
  // Was previously wired to FastAPI/Mongo; migrated in Session B.2a.
  websiteApi.post("/events/track", { event_type: eventName, meta: params || {} }).catch(() => {});

  // Forward to Firebase Analytics if available
  if (!ready) await initAnalytics();
  if (analytics) {
    try {
      const { logEvent } = await import("firebase/analytics");
      logEvent(analytics, eventName, params || {});
    } catch {}
  }
}

export const FirebaseEvents = {
  APP_OPEN: "app_open",
  SIGNUP: "sign_up",
  LOGIN: "login",
  BOOKING_CREATED: "booking_created",
  EMERGENCY_REQUESTED: "emergency_requested",
  AI_DIAGNOSE: "ai_diagnose",
  PAYMENT_INITIATED: "payment_initiated",
  SCREEN_VIEW: "screen_view",
} as const;
