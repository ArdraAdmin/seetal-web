/** Label for the orders-board details toggle. */
export function orderDetailsToggleLabel(expanded: boolean) {
  return expanded ? "Hide details" : "View details";
}

/** Open or close one order. Other open orders stay as they are. */
export function nextExpandedOrderIds(
  expandedIds: readonly string[],
  orderId: string,
) {
  const id = String(orderId || "").trim();
  if (!id) return [...expandedIds];
  if (expandedIds.includes(id)) {
    return expandedIds.filter((value) => value !== id);
  }
  return [...expandedIds, id];
}

export function isOrderExpanded(
  expandedIds: readonly string[],
  orderId: string,
) {
  const id = String(orderId || "").trim();
  return Boolean(id) && expandedIds.includes(id);
}
