"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/shmp/rm", label: "Store", exact: true },
  { href: "/shmp/rm/cartons", label: "Cartons", exact: false },
  { href: "/shmp/rm/labels", label: "Labels", exact: false },
  { href: "/shmp/rm/boxes", label: "Boxes", exact: false },
];

export function RmSectionNav() {
  const pathname = usePathname();
  return (
    <div className="mb-4 flex gap-2">
      {LINKS.map((link) => {
        const active = link.exact
          ? pathname === link.href
          : pathname === link.href || pathname.startsWith(`${link.href}/`);
        return (
          <Link
            key={link.href}
            href={link.href}
            className={`rounded-full px-3 py-1.5 text-sm font-medium ${
              active
                ? "bg-brand text-ink"
                : "border border-line bg-white text-slate-600 hover:bg-[#f7f5f0]"
            }`}
          >
            {link.label}
          </Link>
        );
      })}
    </div>
  );
}
