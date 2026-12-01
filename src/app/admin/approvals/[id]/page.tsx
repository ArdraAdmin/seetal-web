"use client";

import { useParams } from "next/navigation";
import { ApprovalOrderDetail } from "@/components/ApprovalOrderDetail";

export default function AdminApprovalDetailsPage() {
  const params = useParams<{ id: string }>();
  return <ApprovalOrderDetail orderId={params.id} backHref="/admin/approvals" />;
}
