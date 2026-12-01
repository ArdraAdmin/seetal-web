import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  FIRST_FIX_WAIT_MS,
  LOCATION_HEARTBEAT_MS,
  chooseLiveFix,
  liveFixDue,
} from "./live-location.ts";

describe("chooseLiveFix", () => {
  const now = 1_000_000;

  it("keeps a recent GPS fix over a network guess", () => {
    const current = { lat: 25.2, lng: 55.27, accuracy: 15, at: now - 20_000 };
    const next = { lat: 25.05, lng: 55.1, accuracy: 2500, at: now };
    assert.equal(chooseLiveFix(current, next, now), current);
  });

  it("follows a newer precise fix", () => {
    const current = { lat: 25.2, lng: 55.27, accuracy: 20, at: now - 20_000 };
    const next = { lat: 25.204, lng: 55.271, accuracy: 12, at: now };
    assert.equal(chooseLiveFix(current, next, now), next);
  });

  it("drops a GPS fix that is older than 90 seconds", () => {
    const current = { lat: 25.2, lng: 55.27, accuracy: 10, at: now - 120_000 };
    const next = { lat: 25.3, lng: 55.4, accuracy: 800, at: now };
    assert.equal(chooseLiveFix(current, next, now), next);
  });
});

describe("liveFixDue", () => {
  it("waits for a tight first fix, then uploads every 60 seconds", () => {
    const startedAt = 0;
    assert.equal(LOCATION_HEARTBEAT_MS, 60_000);
    assert.equal(
      liveFixDue({ lastSentAt: 0, startedAt, accuracy: 400, now: 1_000 }),
      false,
    );
    assert.equal(
      liveFixDue({ lastSentAt: 0, startedAt, accuracy: 20, now: 1_000 }),
      true,
    );
    assert.equal(
      liveFixDue({
        lastSentAt: 0,
        startedAt,
        accuracy: 400,
        now: FIRST_FIX_WAIT_MS,
      }),
      true,
    );
    assert.equal(
      liveFixDue({ lastSentAt: 10_000, startedAt, now: 50_000 }),
      false,
    );
    assert.equal(
      liveFixDue({ lastSentAt: 10_000, startedAt, now: 70_000 }),
      true,
    );
  });
});
