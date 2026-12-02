import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  homePathForEnvironment,
  LABEL_CHECKER_SHMP_HOME,
  SUPERVISOR_SHMP_HOME,
} from "./environment.ts";
import { canLabelCheckerAccessShmpPath } from "./label-checker-access.ts";
import { canSupervisorAccessShmpPath } from "./supervisor-shmp-access.ts";

describe("supervisor SHMP routes", () => {
  it("sends supervisors to attendance, not HR", () => {
    assert.equal(SUPERVISOR_SHMP_HOME, "/shmp/attendance");
    assert.equal(
      homePathForEnvironment("shmp", "Supervisor"),
      "/shmp/attendance",
    );
  });

  it("opens the HR list for shift timings and keeps person pages from attendance", () => {
    assert.equal(canSupervisorAccessShmpPath("/shmp/hr"), true);
    assert.equal(canSupervisorAccessShmpPath("/shmp/hr/payroll"), false);
    assert.equal(canSupervisorAccessShmpPath("/shmp/hr/staff/new"), false);
    assert.equal(canSupervisorAccessShmpPath("/shmp/hr/worker/w1"), true);
    assert.equal(canSupervisorAccessShmpPath("/shmp/hr/user/s1"), true);
    assert.equal(canSupervisorAccessShmpPath("/shmp/attendance"), true);
    assert.equal(canSupervisorAccessShmpPath("/shmp/tasks"), true);
    assert.equal(canSupervisorAccessShmpPath("/shmp/tasks/abc"), true);
    assert.equal(canSupervisorAccessShmpPath("/shmp/biometric"), true);
    assert.equal(canSupervisorAccessShmpPath("/shmp/production"), true);
    assert.equal(canSupervisorAccessShmpPath("/shmp/orders"), true);
    assert.equal(canSupervisorAccessShmpPath("/shmp/delivery"), true);
    assert.equal(canSupervisorAccessShmpPath("/shmp"), false);
  });

  it("sends label checkers to the RM store", () => {
    assert.equal(LABEL_CHECKER_SHMP_HOME, "/shmp/rm");
    assert.equal(
      homePathForEnvironment("shmp", "LabelChecker"),
      "/shmp/rm",
    );
    assert.equal(canLabelCheckerAccessShmpPath("/shmp/rm"), true);
    assert.equal(canLabelCheckerAccessShmpPath("/shmp/tasks"), true);
    assert.equal(canLabelCheckerAccessShmpPath("/shmp/rm/masters"), true);
    assert.equal(canLabelCheckerAccessShmpPath("/shmp/production"), false);
    assert.equal(canLabelCheckerAccessShmpPath("/shmp"), false);
  });
});
