import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { dubaiYearMonth, shiftSalesMonth } from "@/lib/shmp-delivered-sales";

const MONTHS = [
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
];

function monthTitle(month: number, year: number) {
  return `${MONTHS[month - 1] ?? month} ${year}`;
}

export function SalesMonthNav({
  year,
  month,
  hrefFor,
}: {
  year: number;
  month: number;
  hrefFor: (period: { year: number; month: number }) => string;
}) {
  const previous = shiftSalesMonth(year, month, -1);
  const next = shiftSalesMonth(year, month, 1);
  const now = dubaiYearMonth(new Date());
  const atNow = year === now.year && month === now.month;
  const control =
    "inline-flex h-10 w-10 items-center justify-center rounded-lg border border-line bg-white text-ink hover:bg-[#f7f5f0]";

  return (
    <div className="inline-flex items-center gap-2">
      <Link
        href={hrefFor(previous)}
        aria-label="Previous month"
        className={control}
      >
        <ChevronLeft className="h-4 w-4" strokeWidth={1.75} />
      </Link>
      <span className="min-w-36 text-center text-sm font-semibold text-ink">
        {monthTitle(month, year)}
      </span>
      {atNow ? (
        <span
          aria-disabled="true"
          className={`${control} cursor-not-allowed text-slate-300 hover:bg-white`}
        >
          <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
        </span>
      ) : (
        <Link href={hrefFor(next)} aria-label="Next month" className={control}>
          <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
        </Link>
      )}
    </div>
  );
}
