/** How often a signed-in salesman uploads a GPS fix. */
export const LOCATION_HEARTBEAT_MS = 60_000;

/** Wait this long for a tight GPS lock before sending the first fix. */
export const FIRST_FIX_WAIT_MS = 8_000;

/** Fixes at least this tight are real GPS, not a cell or wifi guess. */
export const GOOD_ACCURACY_M = 100;

export type LiveFix = {
  lat: number;
  lng: number;
  accuracy?: number;
  at: number;
};

/**
 * Keep the tighter reading while the person is still.
 * A newer precise fix follows them. A coarse fix does not replace GPS.
 */
export function chooseLiveFix(
  current: LiveFix | null,
  next: LiveFix,
  now: number,
): LiveFix {
  if (!current) return next;
  if (now - current.at > 90_000) return next;
  const currentAcc = current.accuracy ?? Number.POSITIVE_INFINITY;
  const nextAcc = next.accuracy ?? Number.POSITIVE_INFINITY;
  if (nextAcc < currentAcc) return next;
  if (currentAcc <= GOOD_ACCURACY_M && nextAcc > GOOD_ACCURACY_M) return current;
  return next.at >= current.at ? next : current;
}

/** First upload can wait for GPS. After that, send on the 60 second cadence. */
export function liveFixDue(state: {
  lastSentAt: number;
  startedAt: number;
  accuracy?: number;
  now: number;
  force?: boolean;
}): boolean {
  if (state.lastSentAt === 0) {
    const good =
      state.accuracy != null && state.accuracy <= GOOD_ACCURACY_M;
    return !!state.force || good || state.now - state.startedAt >= FIRST_FIX_WAIT_MS;
  }
  if (state.now - state.lastSentAt < LOCATION_HEARTBEAT_MS) return false;
  return true;
}
