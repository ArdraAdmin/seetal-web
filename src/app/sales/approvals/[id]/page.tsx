"use client";

import { useParams } from "next/navigation";
import { ApprovalOrderDetail } from "@/components/ApprovalOrderDetail";
import { useAuth } from "@/components/AuthProvider";
import { salesHasExtraModule } from "@/lib/sales-extra-modules";
import { ErrorState } from "@/components/ui";

export default function SalesApprovalDetailsPage() {
  const params = useParams<{ id: string }>();
  const { user } = useAuth();
  if (!salesHasExtraModule(user, "approvals")) {
    return (
      <ErrorState message="Approvals is not enabled for this account." />
    );
  }
  return (
    <ApprovalOrderDetail orderId={params.id} backHref="/sales/approvals" />
  );
}
