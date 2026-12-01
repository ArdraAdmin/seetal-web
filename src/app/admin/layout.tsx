"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AdminShell } from "@/components/AdminShell";
import { CustomAccessGuard } from "@/components/CustomAccessGuard";
import { LoadingState } from "@/components/ui";
import { salesCanOpenAdminPath } from "@/lib/sales-extra-modules";
import { useRequireRole } from "@/lib/use-require-role";

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, checking } = useRequireRole(["Admin", "Sales"]);
  const pathname = usePathname();
  const router = useRouter();
  const salesBlocked =
    user?.role === "Sales" && !salesCanOpenAdminPath(user.extraModules, pathname);

  useEffect(() => {
    if (salesBlocked) router.replace("/sales");
  }, [salesBlocked, router]);

  if (checking || salesBlocked) {
    return (
      <div className="min-h-dvh bg-background p-4 sm:p-6">
        <LoadingState label="Checking session…" />
      </div>
    );
  }

  return (
    <AdminShell>
      <CustomAccessGuard>{children}</CustomAccessGuard>
    </AdminShell>
  );
}
