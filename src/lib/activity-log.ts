import { isSuperAdminEmail } from "./super-admin-emails";
import type { AuthUser } from "./types";

export const ACTIVITY_LOG_PATHS = ["/admin/activity-log", "/shmp/activity-log"] as const;

export type ActivityLogSource = "web" | "app" | "unknown";

export type ActivityLogItem = {
  id: string;
  createdAt: string;
  actorId: string;
  actorName: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  method: string;
  path: string;
  source: ActivityLogSource;
  success: boolean;
  statusCode: number;
  ip: string;
  summary: string;
  details?: unknown;
};

export type ActivityLogList = {
  items: ActivityLogItem[];
  page: number;
  limit: number;
  total: number;
  hasNext: boolean;
};

export type ActivityLogFilters = {
  person?: string;
  role?: string;
  action?: string;
  source?: string;
  success?: string;
  from?: string;
  to?: string;
  page?: number;
};

export function canViewActivityLog(
  user: Pick<AuthUser, "email"> | { email?: string | null } | null | undefined,
): boolean {
  return isSuperAdminEmail(user?.email);
}

export function isActivityLogPath(pathname: string | null | undefined): boolean {
  const path = String(pathname || "");
  return ACTIVITY_LOG_PATHS.some(
    (allowed) => path === allowed || path.startsWith(`${allowed}/`),
  );
}

export function activityLogHome(pathname: string | null | undefined): string {
  return String(pathname || "").startsWith("/shmp") ? "/shmp" : "/admin";
}

export function activitySourceLabel(source: string): string {
  if (source === "web") return "Web";
  if (source === "app") return "App";
  return "Unknown";
}

export function activityResultLabel(success: boolean): string {
  return success ? "Succeeded" : "Failed";
}
