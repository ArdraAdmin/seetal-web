/** Accounts that sign in as super admins and receive an email code. */
export const SUPER_ADMIN_EMAILS = [
  "lav@shrseetal.com",
  "pratham@ardrainnovation.com",
] as const;

export function isSuperAdminEmail(email: string | null | undefined): boolean {
  const value = String(email || "")
    .trim()
    .toLowerCase();
  return (SUPER_ADMIN_EMAILS as readonly string[]).includes(value);
}
