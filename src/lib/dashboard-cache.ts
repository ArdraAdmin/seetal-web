/** One dashboard snapshot per person, reused until the next Dubai day or a manual refresh. */
export const DASHBOARD_CACHE_VERSION = 4;

export type DashboardCacheRecord<T> = {
  savedAt: number;
  day: string;
  data: T;
};

type StoreLike = Pick<Storage, "getItem" | "setItem" | "removeItem"> &
  Partial<Pick<Storage, "key" | "length">>;

const DUBAI_OFFSET_MS = 4 * 60 * 60 * 1000;

function dubaiDay(now: number) {
  const shifted = new Date(now + DUBAI_OFFSET_MS);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())}`;
}

const memory = new Map<string, DashboardCacheRecord<unknown>>();

function browserStore(): StoreLike | null {
  try {
    if (typeof localStorage === "undefined") return null;
    return localStorage;
  } catch {
    return null;
  }
}

export function dashboardCacheKey(side: "stl" | "shmp", userId: string) {
  return `dashboard.${side}.${userId}.v${DASHBOARD_CACHE_VERSION}`;
}

export function dashboardCacheIsFresh(
  record: { day: string } | null | undefined,
  today = dubaiDay(Date.now()),
) {
  return Boolean(record && record.day === today);
}

export function readDashboardCache<T>(
  key: string | null | undefined,
  storage: StoreLike | null = browserStore(),
): DashboardCacheRecord<T> | null {
  if (!key) return null;
  const remembered = memory.get(key);
  if (remembered) return remembered as DashboardCacheRecord<T>;
  if (!storage) return null;
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DashboardCacheRecord<T>;
    if (!parsed || typeof parsed.day !== "string" || !("data" in parsed)) return null;
    memory.set(key, parsed);
    return parsed;
  } catch {
    return null;
  }
}

export function writeDashboardCache<T>(
  key: string,
  data: T,
  storage: StoreLike | null = browserStore(),
  now = Date.now(),
): DashboardCacheRecord<T> {
  const record: DashboardCacheRecord<T> = {
    savedAt: now,
    day: dubaiDay(now),
    data,
  };
  memory.set(key, record);
  if (storage) {
    try {
      storage.setItem(key, JSON.stringify(record));
    } catch {
      // Quota or private mode. This tab still has the memory copy.
    }
  }
  return record;
}

export function resetDashboardCache() {
  memory.clear();
}

/** Drop saved dashboard snapshots so the next visit reloads vehicle expiry counts. */
export function invalidateDashboardCache(
  storage: StoreLike | null = browserStore(),
) {
  for (const key of [...memory.keys()]) {
    if (key.startsWith("dashboard.")) memory.delete(key);
  }
  if (!storage) return;
  try {
    const keys: string[] = [];
    const length = storage.length ?? 0;
    for (let index = 0; index < length; index += 1) {
      const key = storage.key?.(index);
      if (key?.startsWith("dashboard.")) keys.push(key);
    }
    for (const key of keys) storage.removeItem(key);
  } catch {
    // Private mode or a blocked store should not stop the vehicle save.
  }
}

