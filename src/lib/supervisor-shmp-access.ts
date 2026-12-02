/** SHMP routes Supervisors may open (prefix match). All other /shmp paths are Admin-only. */
export const SUPERVISOR_SHMP_PREFIXES = [
  "/shmp/tasks",
  "/shmp/attendance",
  "/shmp/biometric",
  "/shmp/production",
  "/shmp/orders",
  "/shmp/delivery",
  "/shmp/settings",
  "/shmp/hr/worker",
  "/shmp/hr/user",
] as const;

/** Exact paths. Children such as payroll stay closed. */
const SUPERVISOR_SHMP_EXACT = ["/shmp/hr"] as const;

export function canSupervisorAccessShmpPath(pathname: string) {
  if ((SUPERVISOR_SHMP_EXACT as readonly string[]).includes(pathname)) return true;
  return SUPERVISOR_SHMP_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}
