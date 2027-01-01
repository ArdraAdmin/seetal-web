import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  dubaiYearMonth,
  joiningYearMonth,
  salarySlipMonthLabel,
  salarySlipUploadMonths,
} from "./salary-slip-months.ts";

describe("salary slip upload months", () => {
  it("lists every month from August 2025 through January 2027", () => {
    const months = salarySlipUploadMonths("2025-08-12", new Date("2027-01-01T08:00:00.000Z"));
    assert.equal(months[0]?.label, "August 2025");
    assert.equal(months[1]?.label, "September 2025");
    assert.equal(months.at(-1)?.label, "January 2027");
    assert.equal(months.length, 18);
    assert.deepEqual(
      months.map((row) => row.key),
      [
        "2025-08",
        "2025-09",
        "2025-10",
        "2025-11",
        "2025-12",
        "2026-01",
        "2026-02",
        "2026-03",
        "2026-04",
        "2026-05",
        "2026-06",
        "2026-07",
        "2026-08",
        "2026-09",
        "2026-10",
        "2026-11",
        "2026-12",
        "2027-01",
      ],
    );
  });

  it("returns only the current month when the person joined this month", () => {
    const months = salarySlipUploadMonths("2027-01-20", new Date("2027-01-01T08:00:00.000Z"));
    assert.deepEqual(months, [
      { year: 2027, month: 1, key: "2027-01", label: "January 2027" },
    ]);
  });

  it("returns no months when the joining date is missing or invalid", () => {
    assert.deepEqual(salarySlipUploadMonths(null, new Date("2027-01-01T08:00:00.000Z")), []);
    assert.deepEqual(salarySlipUploadMonths("", new Date("2027-01-01T08:00:00.000Z")), []);
    assert.deepEqual(salarySlipUploadMonths("not-a-date", new Date("2027-01-01T08:00:00.000Z")), []);
    assert.equal(joiningYearMonth(undefined), null);
  });

  it("returns no months when joining is after the current Dubai month", () => {
    assert.deepEqual(
      salarySlipUploadMonths("2027-02-01", new Date("2027-01-01T08:00:00.000Z")),
      [],
    );
  });

  it("uses the Dubai calendar month for timestamps and the current month", () => {
    assert.deepEqual(joiningYearMonth("2025-07-31T20:30:00.000Z"), { year: 2025, month: 8 });
    assert.deepEqual(dubaiYearMonth(new Date("2026-12-31T20:30:00.000Z")), {
      year: 2027,
      month: 1,
    });
    const months = salarySlipUploadMonths(
      "2025-07-31T20:30:00.000Z",
      new Date("2026-12-31T20:30:00.000Z"),
    );
    assert.equal(months[0]?.label, "August 2025");
    assert.equal(months.at(-1)?.label, "January 2027");
  });

  it("labels a valid month and rejects an invalid one", () => {
    assert.equal(salarySlipMonthLabel(2025, 8), "August 2025");
    assert.equal(salarySlipMonthLabel(2025, 13), "");
  });
});
