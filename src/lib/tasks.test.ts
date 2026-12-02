import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { canCustomUserAccessPath, sanitizeCustomAccess } from "./custom-users.ts";
import {
  parseTaskList,
  personLine,
  taskFormError,
  tasksPageHref,
} from "./tasks.ts";

const person = {
  id: "a".repeat(24),
  name: "Ravi",
  email: "ravi@example.com",
  role: "Sales",
  roleLabel: "Sales",
  side: "Seetal",
};

describe("task list parsing", () => {
  it("keeps a valid task and drops a row with no assignee", () => {
    const parsed = parseTaskList({
      canManage: true,
      tasks: [
        {
          id: "b".repeat(24),
          title: "Count cartons",
          notes: "",
          status: "pending",
          dueDate: "2026-12-02",
          assignee: person,
          createdBy: { ...person, id: "c".repeat(24), name: "Admin" },
          completedAt: null,
          createdAt: "2026-12-01T08:00:00.000Z",
          updatedAt: "2026-12-01T08:00:00.000Z",
        },
        { id: "d".repeat(24), title: "Broken" },
      ],
    });
    assert.equal(parsed.canManage, true);
    assert.equal(parsed.tasks.length, 1);
    assert.equal(parsed.tasks[0].dueDate, "2026-12-02");
    assert.equal(parsed.tasks[0].side, "stl");
    assert.equal(personLine(parsed.tasks[0].assignee), "Ravi · Sales · Seetal");
  });

  it("asks for a title and a person before saving", () => {
    assert.equal(taskFormError({ title: "  ", assigneeId: person.id }), "Title is required");
    assert.equal(taskFormError({ title: "Count", assigneeId: "" }), "Choose a person");
    assert.equal(taskFormError({ title: "Count", assigneeId: person.id }), null);
  });
});

describe("task page link", () => {
  it("opens Tasks for a full admin and for a custom admin who was granted it", () => {
    assert.equal(tasksPageHref({ role: "Admin" }, "stl"), "/admin/tasks");
    assert.equal(tasksPageHref({ role: "Admin" }, "shmp"), "/shmp/tasks");
    const granted = sanitizeCustomAccess({
      companies: ["stl", "shmp"],
      modules: { stl: ["tasks"], shmp: ["dashboard"] },
    });
    assert.equal(granted.ok, true);
    if (!granted.ok) return;
    assert.equal(
      tasksPageHref({ role: "Admin", customAccess: granted.access }, "stl"),
      "/admin/tasks",
    );
    assert.equal(
      tasksPageHref({ role: "Admin", customAccess: granted.access }, "shmp"),
      null,
    );
  });

  it("keeps the task list for supervisors and label checkers", () => {
    assert.equal(tasksPageHref({ role: "Supervisor" }, "shmp"), "/shmp/tasks");
    assert.equal(tasksPageHref({ role: "LabelChecker" }, "shmp"), "/shmp/tasks");
    assert.equal(tasksPageHref({ role: "Sales" }, "stl"), null);
  });

  it("lets a custom admin open Tasks only after the module is granted", () => {
    const granted = sanitizeCustomAccess({
      companies: ["shmp"],
      modules: { shmp: ["tasks"] },
    });
    assert.equal(granted.ok, true);
    if (!granted.ok) return;
    assert.equal(canCustomUserAccessPath(granted.access, "/shmp/tasks"), true);
    assert.equal(canCustomUserAccessPath(granted.access, "/shmp/orders"), false);
  });
});
