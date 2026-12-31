import type { ApprovalLineItem, ApprovalOrder, Product } from "./types";
import { formatInvoiceDate } from "./invoice";
import { cartLineFromProduct } from "./sales-cart";
import { asId } from "./profiles";
import { lineAggregate, lineUnitPriceEdited, roundMoney, salesMoney } from "./sales";

export function approvalInvoice(order: ApprovalOrder) {
  if (typeof order.invoiceNumber === "string" && order.invoiceNumber.trim()) {
    return order.invoiceNumber;
  }
  return order.tempOrderInvoiceNo || order._id.slice(-8);
}

export function approvalOrderDate(order: ApprovalOrder) {
  return formatInvoiceDate(order.date || order.createdAt || "");
}

export function canPlaceApprovedOrder(order: ApprovalOrder) {
  if (order.isAdminApproved === true) return true;
  return (
    order.needsApproval === true &&
    String(order.approvalStatus || "") === "approved"
  );
}

const OBJECT_ID = /^[a-f\d]{24}$/i;

export function isObjectId(value: string) {
  return OBJECT_ID.test(value.trim());
}

function readableStoreName(value: unknown) {
  const text = typeof value === "string" ? value.trim() : "";
  if (!text || text === "null" || isObjectId(text)) return "";
  return text;
}

export function approvalStoreName(order: ApprovalOrder) {
  const stored = readableStoreName(order.storeName);
  if (stored) return stored;
  if (order.store && typeof order.store === "object") {
    const name =
      readableStoreName(order.store.storeName) || readableStoreName(order.store.name);
    if (name) return name;
  }
  const raw = readableStoreName(order.store);
  if (raw) return raw;
  if (typeof order.store === "string" && order.store.trim() && order.store !== "null") {
    return order.store.trim();
  }
  return order.isTempStore ? "Temporary store" : "Store";
}

export function approvalSalesName(order: ApprovalOrder) {
  if (order.sales && typeof order.sales === "object") {
    return order.sales.name || "";
  }
  return "";
}

/** Who placed the order, when that person is not the salesman the sale is credited to. */
export function approvalPlacedByName(order: ApprovalOrder) {
  const placed = order.placedBy;
  if (!placed || typeof placed !== "object" || !placed.name) return "";
  const credited = approvalSalesName(order);
  if (credited && placed.name === credited) return "";
  const placedId = placed._id || "";
  const salesId =
    order.sales && typeof order.sales === "object" ? order.sales._id || "" : "";
  if (placedId && salesId && placedId === salesId) return "";
  return placed.name;
}

export {
  APPROVALS_CHANGED_EVENT,
  isWaitingApproval,
  notifyApprovalsChanged,
  pendingApprovalCount,
} from "./approval-count";

export function approvalStatusLabel(status?: string) {
  switch (status) {
    case "approved":
      return "Approved";
    case "rejected":
      return "Rejected";
    case "pending":
      return "Waiting for approval";
    default:
      return "Waiting for approval";
  }
}

export function approvalRejectNote(order: ApprovalOrder) {
  const note = String(order.rejectNote ?? "").trim();
  return note;
}

export function salesQueueStatus(order: ApprovalOrder) {
  const approval = String(order.approvalStatus || "");
  if (approval === "rejected" || order.status === "Rejected") return "rejected";
  if (approval === "pending") return "pending";
  if (approval === "approved" || order.isAdminApproved === true) return "approved";
  if (order.isDraft) return "draft";
  return "none";
}

export function salesQueueStatusLabel(order: ApprovalOrder) {
  switch (salesQueueStatus(order)) {
    case "rejected":
      return "Rejected";
    case "pending":
      return "Waiting for admin";
    case "approved":
      return "Approved";
    case "draft":
      return "Draft";
    default:
      return String(order.status || "Pending");
  }
}

export function approvalMoney(value: unknown) {
  const parsed =
    typeof value === "number"
      ? value
      : Number.parseFloat(String(value ?? 0)) || 0;
  return salesMoney(parsed);
}

export function approvalPayable(order: ApprovalOrder) {
  return order.payableAmount ?? order.totalCost ?? 0;
}

export function computedPayable(
  totalCost: number,
  discount: number,
  isVat: boolean,
) {
  let amount = totalCost - (totalCost / 100) * discount;
  if (isVat) amount += amount * 0.05;
  return amount;
}

export function lineProductName(line: ApprovalLineItem) {
  if (line.product && typeof line.product === "object") {
    return (
      line.product.itemName ||
      line.product.itemRef ||
      String(line.itemName || line.itemRef || "").trim() ||
      "Product"
    );
  }
  return String(line.itemName || line.itemRef || "").trim() || "Product";
}

export function lineProductId(line: ApprovalLineItem) {
  if (typeof line.product === "string") return line.product;
  return line.product?._id || "";
}

export function storeIdFromOrder(order: ApprovalOrder) {
  if (typeof order.store === "string") return order.store;
  return order.store?._id || "";
}

export function addProductToApprovalOrder(
  order: ApprovalOrder,
  product: Product,
  quantity: number,
  unitReq: string,
): { order: ApprovalOrder; error?: string } {
  const line = cartLineFromProduct(product, quantity, unitReq);
  if (!line) {
    return {
      order,
      error: "This product is missing a category and cannot be ordered",
    };
  }
  if (quantity <= 0) {
    return { order, error: "Enter a quantity first" };
  }
  const details = [...(order.productDetails || [])];
  const index = details.findIndex((item) => lineProductId(item) === line.productId);
  const nextLine: ApprovalLineItem = {
    product: {
      _id: line.productId,
      itemName: line.itemName,
      itemRef: line.itemRef,
      unit: line.unit,
      sellingPrice: line.catalogStoreCost ?? line.storeCost,
    },
    categoryId: line.categoryId,
    storeCost: line.storeCost,
    catalogStoreCost: line.catalogStoreCost ?? line.storeCost,
    priceChangeReq: false,
    aggregateCost: lineAggregate(line),
    quantityReq: line.quantityReq,
    quantityAv: line.quantityReq,
    unitReq: line.unitReq,
    unitAv: line.unitReq,
    isChecked: false,
  };
  if (index >= 0) details[index] = { ...details[index], ...nextLine };
  else details.push(nextLine);

  const categoryList = [...(order.categoryList || [])];
  if (
    line.masterCategoryId &&
    !categoryList.some(
      (item) => asId(item.masterCategoryId) === line.masterCategoryId,
    )
  ) {
    categoryList.push({
      masterCategoryId: line.masterCategoryId,
      isDone: false,
    });
  }

  const totalCost = roundMoney(
    details.reduce((sum, item) => sum + (Number(item.aggregateCost) || 0), 0),
  );
  const totalQuantity = details.reduce(
    (sum, item) => sum + (Number(item.quantityReq) || 0),
    0,
  );
  return {
    order: {
      ...order,
      productDetails: details,
      categoryList,
      totalCost,
      totalQuantity,
    },
  };
}

export function salesIdFromOrder(order: ApprovalOrder) {
  if (typeof order.sales === "string") return order.sales;
  return order.sales?._id || "";
}

export function resubmitTempOrderPayload(
  order: ApprovalOrder,
  {
    salesId,
    discount,
    payableAmount,
    payableEdited,
    needsApproval,
    note,
    date,
  }: {
    salesId: string;
    discount: number;
    payableAmount: number;
    payableEdited: boolean;
    needsApproval: boolean;
    note: string;
    date?: string;
  },
) {
  const invoiceType =
    order.invoiceType === "exports" || order.invoiceType === "supermarkets"
      ? order.invoiceType
      : "ld";
  const productDetails = (order.productDetails || []).map((line) => {
    const storeCost = Number(line.storeCost) || 0;
    const catalogRaw = line.catalogStoreCost;
    const catalogStoreCost =
      catalogRaw == null || !Number.isFinite(Number(catalogRaw))
        ? storeCost
        : Number(catalogRaw) || 0;
    const priceChangeReq = lineUnitPriceEdited({
      storeCost,
      catalogStoreCost,
      priceChangeReq: line.priceChangeReq,
    });
    return {
      product: lineProductId(line),
      categoryId: asId(line.categoryId),
      storeCost,
      catalogStoreCost,
      priceChangeReq,
      aggregateCost: Number(line.aggregateCost) || 0,
      quantityReq: Number(line.quantityReq) || 0,
      quantityAv: Number(line.quantityAv) || 0,
      unitReq: String(line.unitReq || "CARTONS"),
      unitAv: String(line.unitAv || line.unitReq || "CARTONS"),
      isChecked: Boolean(line.isChecked),
    };
  });
  const unitPriceEdited =
    order.unitPriceEdited === true || productDetails.some((line) => line.priceChangeReq);
  return {
    invoiceType,
    salesId: salesId || salesIdFromOrder(order),
    storeId: storeIdFromOrder(order),
    productDetails,
    categoryList: (order.categoryList || []).map((item) => ({
      masterCategoryId: asId(item.masterCategoryId),
      isDone: Boolean(item.isDone),
    })),
    note: note.trim() || "No note",
    discount,
    isVat: Boolean(order.isVat),
    totalQuantity: Number(order.totalQuantity) || 0,
    totalCost: Number(order.totalCost) || 0,
    date: date || order.date || order.createdAt || new Date().toISOString(),
    isTempStore: String(Boolean(order.isTempStore)),
    editFlag: "true",
    tempOrderId: order._id,
    payableAmount,
    payableEdited,
    unitPriceEdited,
    needsApproval: needsApproval || unitPriceEdited,
    ...(invoiceType === "exports" && order.billOfEntry != null
      ? { billOfEntry: Number(order.billOfEntry) || 0 }
      : {}),
  };
}

export function apiMessage(result: unknown, fallback: string) {
  if (typeof result === "string" && result.trim()) {
    return result.replace(/"/g, "");
  }
  if (result && typeof result === "object") {
    const message = (result as { message?: unknown }).message;
    if (typeof message === "string" && message.trim()) {
      return message.replace(/"/g, "");
    }
  }
  return fallback;
}
