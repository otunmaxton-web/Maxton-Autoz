import * as LocalAuthentication from "expo-local-authentication";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { Auth, setTokens } from "@/src/services/website";

const CRED_KEY = "@maxton:biometric-creds";
const ENABLED_KEY = "@maxton:biometric-enabled";

export type BiometricSupport = {
  available: boolean;
  enrolled: boolean;
  type: "face" | "fingerprint" | "iris" | "none";
  label: string;          // "Face ID" / "Fingerprint" / "Biometric"
};

/** Check what the device supports. Always returns safely (never throws). */
export async function getBiometricSupport(): Promise<BiometricSupport> {
  if (Platform.OS === "web") {
    return { available: false, enrolled: false, type: "none", label: "Biometric" };
  }
  try {
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    if (!hasHardware) return { available: false, enrolled: false, type: "none", label: "Biometric" };

    const enrolled = await LocalAuthentication.isEnrolledAsync();
    const types = await LocalAuthentication.supportedAuthenticationTypesAsync();
    let type: BiometricSupport["type"] = "fingerprint";
    let label = "Fingerprint";
    if (types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) {
      type = "face";
      label = Platform.OS === "ios" ? "Face ID" : "Face Recognition";
    } else if (types.includes(LocalAuthentication.AuthenticationType.IRIS)) {
      type = "iris";
      label = "Iris";
    } else if (types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)) {
      type = "fingerprint";
      label = Platform.OS === "ios" ? "Touch ID" : "Fingerprint";
    }
    return { available: true, enrolled, type, label };
  } catch {
    return { available: false, enrolled: false, type: "none", label: "Biometric" };
  }
}

/** Whether biometric quick-login is enabled and credentials are stored. */
export async function isBiometricEnabled(): Promise<boolean> {
  try {
    if (Platform.OS === "web") return false;
    const flag = await SecureStore.getItemAsync(ENABLED_KEY);
    const creds = await SecureStore.getItemAsync(CRED_KEY);
    return flag === "1" && !!creds;
  } catch {
    return false;
  }
}

/** Securely persist email + password and mark biometric login as ON. */
export async function enableBiometricForCurrentUser(email: string, password: string): Promise<void> {
  if (Platform.OS === "web") throw new Error("Biometrics not supported on web");
  await SecureStore.setItemAsync(CRED_KEY, JSON.stringify({ email, password }), {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
  await SecureStore.setItemAsync(ENABLED_KEY, "1");
}

export async function disableBiometric(): Promise<void> {
  if (Platform.OS === "web") return;
  await SecureStore.deleteItemAsync(CRED_KEY);
  await SecureStore.deleteItemAsync(ENABLED_KEY);
}

/**
 * Prompt the user with native biometric UI and, on success, decrypt stored
 * creds and call the login endpoint. Returns the auth response or throws.
 */
export async function biometricLogin(promptLabel = "Sign in to Maxton Autoz"): Promise<{ token: string; user: any }> {
  if (Platform.OS === "web") throw new Error("Biometrics not supported on web");
  const res = await LocalAuthentication.authenticateAsync({
    promptMessage: promptLabel,
    fallbackLabel: "Use password",
    cancelLabel: "Cancel",
    disableDeviceFallback: false,
  });
  if (!res.success) throw new Error("error" in res ? (res as any).error || "Biometric cancelled" : "Biometric cancelled");

  const raw = await SecureStore.getItemAsync(CRED_KEY);
  if (!raw) throw new Error("No saved credentials. Sign in once with email & password.");
  const { email, password } = JSON.parse(raw);
  // Unified auth: uses the same website JWT as a normal email/password login.
  const res = await Auth.login(email, password);
  await setTokens(res.access_token, res.refresh_token);
  return { user: res.user, access_token: res.access_token, refresh_token: res.refresh_token };
}
