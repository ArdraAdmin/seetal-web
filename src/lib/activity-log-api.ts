import { request } from "./api";
import type { ActivityLogFilters, ActivityLogItem, ActivityLogList } from "./activity-log";

function queryString(filters: ActivityLogFilters): string {
  const params = new URLSearchParams();
  if (filters.person) params.set("person", filters.person);
  if (filters.role) params.set("role", filters.role);
  if (filters.action) params.set("action", filters.action);
  if (filters.source) params.set("source", filters.source);
  if (filters.success) params.set("success", filters.success);
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  params.set("page", String(filters.page && filters.page > 0 ? filters.page : 1));
  params.set("limit", "50");
  return params.toString();
}

export async function fetchActivityLog(
  filters: ActivityLogFilters = {},
): Promise<ActivityLogList> {
  return request<ActivityLogList>(`/admin/activity-log?${queryString(filters)}`);
}

export async function fetchActivityLogItem(id: string): Promise<ActivityLogItem> {
  return request<ActivityLogItem>(`/admin/activity-log/${encodeURIComponent(id)}`);
}
