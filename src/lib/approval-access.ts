import { portalFieldVisible, type CustomAccess } from "./custom-users";
import { salesFieldOn } from "./sales-extra-modules";
import { shmpActionOn } from "./shmp-permissions";

export type ApprovalKind = "stores" | "orders";
export type ApprovalPortal = "selling" | "shmp";

type ApprovalUser = {
  role?: string;
  extraModules?: readonly string[] | null;
  customAccess?: CustomAccess | null;
} | null | undefined;

/** Whether this person may see and decide that kind of approval. */
export function userCanApprove(
  user: ApprovalUser,
  kind: ApprovalKind,
  portal: ApprovalPortal,
) {
  if (!user) return false;
  const field = kind === "stores" ? "approve-stores" : "approve-orders";
  if (user.role === "Sales") return salesFieldOn(user.extraModules, "approvals", field);
  if (!user.customAccess) return user.role === "Admin";
  if (portal === "shmp") return shmpActionOn(user.customAccess, "approvals", field);
  return portalFieldVisible(user.customAccess, "selling", "approvals", field);
}
