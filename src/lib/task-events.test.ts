import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { taskCountLabel } from "./task-events.ts";

describe("task count label", () => {
  it("shows the pending count and caps long numbers", () => {
    assert.equal(taskCountLabel(0), "0");
    assert.equal(taskCountLabel(3), "3");
    assert.equal(taskCountLabel(99), "99");
    assert.equal(taskCountLabel(100), "99+");
    assert.equal(taskCountLabel(1.8), "1");
  });
});
