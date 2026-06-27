/**
 * Role-based access control (RBAC) for Maxton Autoz.
 *
 * Maxton has 5 roles. They're stored as text in `users.role` and checked
 * at the handler boundary via `requireRole(event, [...])` from auth.ts.
 *
 * Why text + helper (not pg enum)? Adding a value to a pg enum requires a
 * migration on every change. Text + this helper lets us add new roles
 * (e.g. "fleet_manager") with zero downtime.
 */
export const ROLES = {
  CUSTOMER: "user",          // legacy name for "customer" -- kept for back-compat
  MECHANIC: "mechanic",      // approved mobile mechanic; has /mechanic dashboard
  DISPATCHER: "dispatcher",  // call-centre operator; assigns mechanics to bookings
  ADMIN: "admin",            // operations admin; everything except billing/tenant
  SUPER_ADMIN: "super_admin",// platform owner; billing, secrets, role grants
} as const;

export type Role = (typeof ROLES)[keyof typeof ROLES];

/** Set of role values accepted as input. */
export const ALL_ROLES: readonly Role[] = Object.values(ROLES);

/** Returns true if the user's role satisfies one of the allowed roles. */
export function hasRole(userRole: string | undefined, allowed: readonly Role[]): boolean {
  if (!userRole) return false;
  return (allowed as readonly string[]).includes(userRole);
}

/** Admin-level (admin OR super_admin) -- covers all admin endpoints. */
export function isAdmin(userRole: string | undefined): boolean {
  return hasRole(userRole, [ROLES.ADMIN, ROLES.SUPER_ADMIN]);
}

/** Dispatch-level (dispatcher OR admin OR super_admin) -- covers dispatch endpoints. */
export function isDispatcher(userRole: string | undefined): boolean {
  return hasRole(userRole, [ROLES.DISPATCHER, ROLES.ADMIN, ROLES.SUPER_ADMIN]);
}

/** Mechanic-level (mechanic only -- admins use the admin endpoints, not the mechanic ones). */
export function isMechanic(userRole: string | undefined): boolean {
  return hasRole(userRole, [ROLES.MECHANIC]);
}
