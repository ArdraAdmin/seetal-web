const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

export type YearMonth = {
  year: number;
  month: number;
};

export type SalarySlipMonth = YearMonth & {
  key: string;
  label: string;
};

export function salarySlipMonthKey(year: number, month: number) {
  return `${year}-${String(month).padStart(2, "0")}`;
}

export function salarySlipMonthLabel(year: number, month: number) {
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    return "";
  }
  return `${MONTH_NAMES[month - 1]} ${year}`;
}

export function dubaiYearMonth(now = new Date()): YearMonth {
  const value = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dubai",
    year: "numeric",
    month: "2-digit",
  }).format(now);
  const [year, month] = value.split("-").map(Number);
  return { year, month };
}

function joiningDateInput(value?: string | Date | null) {
  if (value == null || value === "") return "";
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
    return value.trim();
  }
  const parsed = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(parsed.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dubai" }).format(parsed);
}

export function joiningYearMonth(joiningDate?: string | Date | null): YearMonth | null {
  const iso = joiningDateInput(joiningDate);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (!Number.isInteger(year) || month < 1 || month > 12) return null;
  return { year, month };
}

function compareYearMonth(a: YearMonth, b: YearMonth) {
  return a.year - b.year || a.month - b.month;
}

export function salarySlipUploadMonths(
  joiningDate?: string | Date | null,
  now = new Date(),
): SalarySlipMonth[] {
  const start = joiningYearMonth(joiningDate);
  if (!start) return [];
  const end = dubaiYearMonth(now);
  if (compareYearMonth(start, end) > 0) return [];

  const months: SalarySlipMonth[] = [];
  let year = start.year;
  let month = start.month;
  while (compareYearMonth({ year, month }, end) <= 0) {
    months.push({
      year,
      month,
      key: salarySlipMonthKey(year, month),
      label: salarySlipMonthLabel(year, month),
    });
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return months;
}
