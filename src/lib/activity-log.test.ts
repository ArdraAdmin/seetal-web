import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  activityLogHome,
  activityResultLabel,
  activitySourceLabel,
  canViewActivityLog,
  isActivityLogPath,
} from "./activity-log.ts";
import { formatOrderPlacedLabel } from "./warehouse.ts";

describe("activity log access", () => {
  it("allows only the two super-admin emails", () => {
    assert.equal(canViewActivityLog({ email: "lav@shrseetal.com" }), true);
    assert.equal(canViewActivityLog({ email: "Pratham@ArdraInnovation.com" }), true);
    assert.equal(canViewActivityLog({ email: "admin@gmail.com" }), false);
    assert.equal(canViewActivityLog({ email: "sales@shrseetal.com" }), false);
    assert.equal(canViewActivityLog(null), false);
  });

  it("recognizes the activity log paths", () => {
    assert.equal(isActivityLogPath("/admin/activity-log"), true);
    assert.equal(isActivityLogPath("/shmp/activity-log"), true);
    assert.equal(isActivityLogPath("/admin/users"), false);
    assert.equal(activityLogHome("/shmp/activity-log"), "/shmp");
    assert.equal(activityLogHome("/admin/activity-log"), "/admin");
  });

  it("labels source, result, and Dubai timestamps", () => {
    assert.equal(activitySourceLabel("web"), "Web");
    assert.equal(activitySourceLabel("app"), "App");
    assert.equal(activityResultLabel(true), "Succeeded");
    assert.equal(activityResultLabel(false), "Failed");
    assert.equal(
      formatOrderPlacedLabel("2026-12-23T08:04:00.000Z"),
      "23-12-2026 · 12:04",
    );
  });
});
