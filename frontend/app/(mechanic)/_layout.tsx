import { Stack, Redirect } from "expo-router";
import { useAuth } from "../../src/context/AuthContext";

/**
 * Mechanic stack layout.
 *
 * Gates the entire (mechanic) group: only logged-in users with role=mechanic
 * can reach these screens. Other roles bounce back to their own dashboard
 * (or onboarding if signed out).
 */
export default function MechanicLayout() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Redirect href="/onboarding" />;
  if (user.role !== "mechanic") {
    // Bounce to the appropriate home for the current role.
    if (user.role === "provider") return <Redirect href="/(provider)/jobs" />;
    if (user.role === "admin" || user.role === "super_admin") return <Redirect href="/(customer)/home" />;
    return <Redirect href="/(customer)/home" />;
  }
  return (
    <Stack screenOptions={{ headerShown: false, animation: "slide_from_right" }}>
      <Stack.Screen name="jobs" />
      <Stack.Screen name="onboarding" />
      <Stack.Screen name="job/[id]" />
    </Stack>
  );
}
