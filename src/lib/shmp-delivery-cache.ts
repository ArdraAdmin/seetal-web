/** Fields the delivery list renders. Full trip documents stay out of the cache. */
export type DeliveryListLine = {
  qty?: number;
  product?: { itemName?: string; itemRef?: string } | null;
};

export type DeliveryListTrip = {
  _id?: string;
  deliveryDate?: string;
  vehicleNumber?: number;
  remarks?: string;
  vehicle?: { value?: number | string } | null;
  tempOrder?: { _id?: string; tempOrderInvoiceNo?: string } | null;
  store?: { storeName?: string } | null;
  lines?: DeliveryListLine[];
};

const STORAGE_KEY = "shmp.deliveries.list.v1";

type StoreLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

let memory: DeliveryListTrip[] | null = null;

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

function slimProduct(product: unknown): DeliveryListLine["product"] {
  if (!product || typeof product !== "object") return null;
  const row = product as { itemName?: unknown; itemRef?: unknown };
  return {
    itemName: typeof row.itemName === "string" ? row.itemName : undefined,
    itemRef: typeof row.itemRef === "string" ? row.itemRef : undefined,
  };
}

function slimLine(line: unknown): DeliveryListLine {
  const row = line && typeof line === "object" ? (line as { qty?: unknown; product?: unknown }) : {};
  return {
    qty: Number(row.qty) || 0,
    product: slimProduct(row.product),
  };
}

function slimVehicle(vehicle: unknown): DeliveryListTrip["vehicle"] {
  if (!vehicle || typeof vehicle !== "object") return null;
  const row = vehicle as { value?: unknown };
  if (typeof row.value === "number" || typeof row.value === "string") {
    return { value: row.value };
  }
  return null;
}

function slimOrder(order: unknown): DeliveryListTrip["tempOrder"] {
  if (!order || typeof order !== "object") return null;
  const row = order as { _id?: unknown; tempOrderInvoiceNo?: unknown };
  return {
    _id: text(row._id),
    tempOrderInvoiceNo: text(row.tempOrderInvoiceNo),
  };
}

function slimStore(store: unknown): DeliveryListTrip["store"] {
  if (!store || typeof store !== "object") return null;
  const row = store as { storeName?: unknown };
  return {
    storeName: typeof row.storeName === "string" ? row.storeName : undefined,
  };
}

export function toDeliveryListTrip(trip: unknown): DeliveryListTrip {
  const row =
    trip && typeof trip === "object"
      ? (trip as {
          _id?: unknown;
          deliveryDate?: unknown;
          vehicleNumber?: unknown;
          remarks?: unknown;
          vehicle?: unknown;
          tempOrder?: unknown;
          store?: unknown;
          lines?: unknown;
        })
      : {};
  const vehicleNumber = Number(row.vehicleNumber);
  return {
    _id: text(row._id),
    deliveryDate: text(row.deliveryDate),
    vehicleNumber: Number.isFinite(vehicleNumber) ? vehicleNumber : undefined,
    remarks: text(row.remarks),
    vehicle: slimVehicle(row.vehicle),
    tempOrder: slimOrder(row.tempOrder),
    store: slimStore(row.store),
    lines: Array.isArray(row.lines) ? row.lines.map((line) => slimLine(line)) : [],
  };
}

function cloneTrips(trips: DeliveryListTrip[]): DeliveryListTrip[] {
  return trips.map((trip) => ({
    ...trip,
    vehicle: trip.vehicle ? { ...trip.vehicle } : trip.vehicle,
    tempOrder: trip.tempOrder ? { ...trip.tempOrder } : trip.tempOrder,
    store: trip.store ? { ...trip.store } : trip.store,
    lines: (trip.lines || []).map((line) => ({
      ...line,
      product: line.product ? { ...line.product } : line.product,
    })),
  }));
}

/** In-memory list from this tab. Null until the first successful load. */
export function peekDeliveryListMemory(): DeliveryListTrip[] | null {
  if (!memory) return memory;
  return cloneTrips(memory);
}

export function readDeliveryListSession(
  storage: StoreLike | null = browserStore(),
): DeliveryListTrip[] | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { trips?: unknown };
    if (!parsed || !Array.isArray(parsed.trips)) return null;
    return parsed.trips.map((trip) => toDeliveryListTrip(trip));
  } catch {
    return null;
  }
}

export function saveDeliveryList(
  trips: readonly unknown[],
  storage: StoreLike | null = browserStore(),
): DeliveryListTrip[] {
  const rows = trips.map((trip) => toDeliveryListTrip(trip));
  memory = rows;
  if (storage) {
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify({ trips: rows }));
    } catch {
      // Quota or private mode. This tab still has the memory copy.
    }
  }
  return cloneTrips(rows);
}

export function resetDeliveryListCache(storage?: StoreLike | null) {
  memory = null;
  try {
    storage?.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage failures while clearing.
  }
}
