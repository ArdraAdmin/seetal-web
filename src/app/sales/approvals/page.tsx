"use client";

import { ApprovalsBoard } from "@/components/ApprovalsBoard";
import { useAuth } from "@/components/AuthProvider";
import { salesHasExtraModule } from "@/lib/sales-extra-modules";
import { ErrorState } from "@/components/ui";

export default function SalesApprovalsPage() {
  const { user } = useAuth();
  if (!salesHasExtraModule(user, "approvals")) {
    return (
      <ErrorState message="Approvals is not enabled for this account." />
    );
  }
  return <ApprovalsBoard detailBase="/sales/approvals" />;
}
