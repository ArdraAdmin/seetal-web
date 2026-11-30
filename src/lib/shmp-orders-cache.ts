import type { ShmpOrderDispatch, OrderSection } from "./shmp-orders";

/** Fields the orders board renders. Full order documents stay out of the cache. */
export type OrdersBoardRow = {
  _id?: string;
  tempOrderInvoiceNo?: string;
  status?: string;
  store?: { storeName?: string; uid?: string } | null;
  payableAmount?: number | null;
  totalCost?: number | null;
  dispatch?: ShmpOrderDispatch | null;
};

const STORAGE_KEY = "shmp.orders.board.v1";

type StoreLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

let memory: OrdersBoardRow[] | null = null;

function browserStore(): StoreLike | null {
  try {
    if (typeof sessionStorage === "undefined") return null;
    return sessionStorage;
  } catch {
    return null;
  }
}

function text(value: unknown) {
  if (value == null || value === "") return undefined;
  return String(value);
}

function slimStore(store: unknown): OrdersBoardRow["store"] {
  if (!store || typeof store !== "object") return null;
  const row = store as { storeName?: unknown; uid?: unknown };
  return {
    storeName: typeof row.storeName === "string" ? row.storeName : undefined,
    uid: typeof row.uid === "string" ? row.uid : undefined,
  };
}

function boardSection(value: unknown): OrderSection | undefined {
  if (
    value === "pending" ||
    value === "ready" ||
    value === "delivered" ||
    value === "cancelled"
  ) {
    return value;
  }
  return undefined;
}

function slimDispatch(dispatch: unknown): ShmpOrderDispatch | null {
  if (!dispatch || typeof dispatch !== "object") return null;
  const row = dispatch as ShmpOrderDispatch;
  return {
    ordered: Number(row.ordered) || 0,
    produced: Number(row.produced) || 0,
    delivered: Number(row.delivered) || 0,
    ready: Number(row.ready) || 0,
    section: boardSection(row.section),
  };
}

export function toOrdersBoardRow(order: unknown): OrdersBoardRow {
  const row =
    order && typeof order === "object"
      ? (order as {
          _id?: unknown;
          tempOrderInvoiceNo?: unknown;
          status?: unknown;
          store?: unknown;
          payableAmount?: number | null;
          totalCost?: number | null;
          dispatch?: unknown;
        })
      : {};
  return {
    _id: text(row._id),
    tempOrderInvoiceNo: text(row.tempOrderInvoiceNo),
    status: text(row.status),
    store: slimStore(row.store),
    payableAmount: row.payableAmount,
    totalCost: row.totalCost,
    dispatch: slimDispatch(row.dispatch),
  };
}

function cloneRows(rows: OrdersBoardRow[]): OrdersBoardRow[] {
  return rows.map((row) => ({
    ...row,
    store: row.store ? { ...row.store } : row.store,
    dispatch: row.dispatch ? { ...row.dispatch } : row.dispatch,
  }));
}

/** In-memory board from this tab. Null until the first successful load. */
export function peekOrdersBoardMemory(): OrdersBoardRow[] | null {
  if (!memory) return memory;
  return cloneRows(memory);
}

export function readOrdersBoardSession(
  storage: StoreLike | null = browserStore(),
): OrdersBoardRow[] | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { orders?: unknown };
    if (!parsed || !Array.isArray(parsed.orders)) return null;
    return parsed.orders.map((order) => toOrdersBoardRow(order));
  } catch {
    return null;
  }
}

export function saveOrdersBoard(
  orders: readonly unknown[],
  storage: StoreLike | null = browserStore(),
): OrdersBoardRow[] {
  const rows = orders.map((order) => toOrdersBoardRow(order));
  memory = rows;
  if (storage) {
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify({ orders: rows }));
    } catch {
      // Quota or private mode. This tab still has the memory copy.
    }
  }
  return cloneRows(rows);
}

export function resetOrdersBoardCache(storage?: StoreLike | null) {
  memory = null;
  try {
    storage?.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage failures while clearing.
  }
}
