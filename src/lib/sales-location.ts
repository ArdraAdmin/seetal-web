import {
  updateSalesLocation,
} from "@/lib/api";
import {
  FIRST_FIX_WAIT_MS,
  LOCATION_HEARTBEAT_MS,
  chooseLiveFix,
  liveFixDue,
  type LiveFix,
} from "@/lib/live-location";

let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
let firstWaitTimer: ReturnType<typeof setTimeout> | null = null;
let watchId: number | null = null;
let trackingUserId: string | null = null;
let pendingFix: LiveFix | null = null;
let lastSentAt = 0;
let startedAt = 0;
let sending = false;
let onVisible: (() => void) | null = null;
let prompted = false;

export type GeoPosition = {
  lat: number;
  lng: number;
  accuracy?: number;
};

export function isGeolocationSupported(): boolean {
  return typeof navigator !== "undefined" && !!navigator.geolocation;
}

function toGeoPosition(pos: GeolocationPosition): GeoPosition {
  return {
    lat: pos.coords.latitude,
    lng: pos.coords.longitude,
    accuracy: pos.coords.accuracy,
  };
}

function geoCode(err: unknown): number {
  return err && typeof err === "object" && "code" in err
    ? Number((err as GeolocationPositionError).code)
    : 0;
}

function timeoutError(): GeolocationPositionError {
  const err = new Error("Geolocation timed out");
  return Object.assign(err, {
    code: 3,
    PERMISSION_DENIED: 1,
    POSITION_UNAVAILABLE: 2,
    TIMEOUT: 3,
  }) as GeolocationPositionError;
}

/**
 * Browsers often ignore PositionOptions.timeout when macOS Location Services
 * never answers. A local timer is what actually unblocks check-in.
 */
function readPosition(options: PositionOptions): Promise<GeoPosition> {
  const timeoutMs = (options.timeout ?? 10_000) + 400;
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      fn();
    };
    const timer = window.setTimeout(() => {
      finish(() => reject(timeoutError()));
    }, timeoutMs);
    navigator.geolocation.getCurrentPosition(
      (pos) => finish(() => resolve(toGeoPosition(pos))),
      (err) => finish(() => reject(err)),
      options,
    );
  });
}

function watchOnce(timeoutMs: number): Promise<GeoPosition | null> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value: GeoPosition | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      navigator.geolocation.clearWatch(id);
      resolve(value);
    };
    const timer = window.setTimeout(() => finish(null), timeoutMs);
    const id = navigator.geolocation.watchPosition(
      (pos) => finish(toGeoPosition(pos)),
      (err) => {
        if (err.code === err.PERMISSION_DENIED) finish(null);
      },
      { enableHighAccuracy: false, timeout: timeoutMs, maximumAge: 5 * 60_000 },
    );
  });
}

async function queryGeoPermission(): Promise<PermissionState | "unknown"> {
  try {
    if (!navigator.permissions?.query) return "unknown";
    const status = await Promise.race([
      navigator.permissions.query({ name: "geolocation" }),
      new Promise<null>((resolve) => {
        window.setTimeout(() => resolve(null), 1_500);
      }),
    ]);
    return status?.state ?? "unknown";
  } catch {
    return "unknown";
  }
}

let inflight: Promise<GeoPosition | null> | null = null;
let positionReadyUntil = 0;
let orderAccessReadyUntil = 0;

function markPositionReady() {
  const until = Date.now() + 2 * 60_000;
  positionReadyUntil = until;
  orderAccessReadyUntil = until;
}

function markOrderAccessReady() {
  orderAccessReadyUntil = Date.now() + 2 * 60_000;
}

async function acquirePosition(timeoutMs: number): Promise<GeoPosition | null> {
  const deadline = Date.now() + timeoutMs;
  const attempts: PositionOptions[] = [
    {
      enableHighAccuracy: false,
      maximumAge: 5 * 60_000,
    },
    {
      enableHighAccuracy: true,
      maximumAge: 60_000,
    },
  ];
  for (const options of attempts) {
    const remaining = deadline - Date.now();
    if (remaining < 500) break;
    const budget = options.enableHighAccuracy
      ? remaining
      : Math.min(4_000, remaining);
    try {
      return await readPosition({ ...options, timeout: budget });
    } catch (err) {
      if (geoCode(err) === 1) return null;
    }
  }
  const remaining = deadline - Date.now();
  if (remaining < 500) return null;
  return watchOnce(remaining);
}

export function getCurrentPosition(
  timeoutMs = 12000,
): Promise<GeoPosition | null> {
  if (!isGeolocationSupported()) return Promise.resolve(null);
  if (inflight) return inflight;
  inflight = acquirePosition(timeoutMs).finally(() => {
    inflight = null;
  });
  return inflight;
}

/** Returns true when a position can actually be read. */
export async function ensureLocationEnabled(): Promise<boolean> {
  if (!isGeolocationSupported()) return false;
  if (Date.now() < positionReadyUntil) return true;
  const permission = await queryGeoPermission();
  if (permission === "denied") return false;
  const pos = await getCurrentPosition();
  if (!pos) return false;
  markPositionReady();
  return true;
}

/**
 * Orders only need location access, not a fresh high-accuracy GPS lock.
 * Desktop browsers often have location services on and still fail a precise fix.
 */
export async function ensureLocationForOrders(): Promise<boolean> {
  if (!isGeolocationSupported()) return false;
  if (Date.now() < orderAccessReadyUntil) return true;
  const before = await queryGeoPermission();
  if (before === "denied") return false;
  if (before === "granted") {
    try {
      await readPosition({
        enableHighAccuracy: false,
        timeout: 4_000,
        maximumAge: 5 * 60_000,
      });
      markPositionReady();
    } catch (err) {
      if (geoCode(err) === 1) return false;
      markOrderAccessReady();
    }
    return true;
  }
  const pos = await getCurrentPosition();
  if (pos) {
    markPositionReady();
    return true;
  }
  const after = await queryGeoPermission();
  if (after === "granted") {
    markOrderAccessReady();
    return true;
  }
  return false;
}

export async function locationOrderBlockMessage(): Promise<string> {
  const permission = await queryGeoPermission();
  if (permission === "denied") {
    return "Location is blocked for this site. Allow it in the address bar, then open the cart again.";
  }
  return "Turn on location for this browser to open the cart and place orders.";
}

export async function promptEnableLocationOnce(
  alertFn: (message: string) => void = (m) => window.alert(m),
): Promise<void> {
  if (prompted) return;
  prompted = true;
  if (!isGeolocationSupported()) {
    alertFn(
      "Location is not supported in this browser. Enable location to place orders.",
    );
    return;
  }
  const ok = await ensureLocationForOrders();
  if (!ok) {
    alertFn(
      "Please turn on location for this site to place orders.",
    );
  }
}

const LOCATION_BLOCKED =
  "Location is blocked for this site. Allow it in the address bar, then check in again.";

/** Location is attempted, but a missing GPS fix must not trap the check-in button. */
export async function captureCheckInLocation(timeoutMs = 8_000): Promise<{
  position: GeoPosition | null;
  blocked: boolean;
  message?: string;
}> {
  if (!isGeolocationSupported()) {
    return { position: null, blocked: false };
  }
  if ((await queryGeoPermission()) === "denied") {
    return { position: null, blocked: true, message: LOCATION_BLOCKED };
  }
  const position = await getCurrentPosition(timeoutMs);
  if (position) {
    markPositionReady();
    return { position, blocked: false };
  }
  if ((await queryGeoPermission()) === "denied") {
    return { position: null, blocked: true, message: LOCATION_BLOCKED };
  }
  return { position: null, blocked: false };
}

async function readLivePosition(): Promise<GeoPosition | null> {
  if (!isGeolocationSupported()) return null;
  try {
    return await readPosition({
      enableHighAccuracy: true,
      maximumAge: 0,
      timeout: 20_000,
    });
  } catch (err) {
    if (geoCode(err) === 1) return null;
  }
  try {
    return await readPosition({
      enableHighAccuracy: false,
      maximumAge: 15_000,
      timeout: 8_000,
    });
  } catch {
    return null;
  }
}

function noteLiveFix(pos: GeolocationPosition) {
  const next: LiveFix = { ...toGeoPosition(pos), at: Date.now() };
  pendingFix = chooseLiveFix(pendingFix, next, next.at);
  void flushLiveLocation(false);
}

async function flushLiveLocation(force: boolean): Promise<void> {
  if (!trackingUserId || sending) return;
  const now = Date.now();
  if (
    !liveFixDue({
      lastSentAt,
      startedAt,
      accuracy: pendingFix?.accuracy,
      now,
      force,
    })
  ) {
    return;
  }
  sending = true;
  const userId = trackingUserId;
  try {
    let fix = pendingFix;
    const stale = !fix || now - fix.at > 90_000;
    if (stale) {
      const fresh = await readLivePosition();
      if (fresh) {
        fix = { ...fresh, at: Date.now() };
        pendingFix = chooseLiveFix(pendingFix, fix, fix.at);
        fix = pendingFix;
      }
    }
    if (!fix || trackingUserId !== userId) return;
    await updateSalesLocation({
      userId,
      lat: fix.lat,
      lng: fix.lng,
      accuracy: fix.accuracy,
    });
    if (trackingUserId === userId) lastSentAt = Date.now();
  } catch {
    // A failed ping must not turn tracking off. The next minute retries.
  } finally {
    sending = false;
  }
}

/** Uploads a live fix about once a minute for as long as this salesman is signed in. */
export function startLocationHeartbeat(userId: string): void {
  if (!userId) return;
  if (trackingUserId === userId && (heartbeatTimer || watchId != null)) return;
  stopLocationHeartbeat();
  trackingUserId = userId;
  if (!isGeolocationSupported()) return;
  startedAt = Date.now();
  lastSentAt = 0;
  pendingFix = null;
  watchId = navigator.geolocation.watchPosition(
    noteLiveFix,
    () => {
      // Permission or a timeout. The minute timer tries a one-shot read.
    },
    { enableHighAccuracy: true, maximumAge: 0, timeout: 20_000 },
  );
  firstWaitTimer = window.setTimeout(() => {
    void flushLiveLocation(true);
  }, FIRST_FIX_WAIT_MS);
  heartbeatTimer = window.setInterval(() => {
    void flushLiveLocation(true);
  }, LOCATION_HEARTBEAT_MS);
  onVisible = () => {
    if (document.visibilityState === "visible") void flushLiveLocation(true);
  };
  document.addEventListener("visibilitychange", onVisible);
}

export function stopLocationHeartbeat(): void {
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
  if (firstWaitTimer) {
    clearTimeout(firstWaitTimer);
    firstWaitTimer = null;
  }
  if (watchId != null && isGeolocationSupported()) {
    navigator.geolocation.clearWatch(watchId);
  }
  watchId = null;
  if (onVisible) {
    document.removeEventListener("visibilitychange", onVisible);
    onVisible = null;
  }
  trackingUserId = null;
  pendingFix = null;
  sending = false;
}
