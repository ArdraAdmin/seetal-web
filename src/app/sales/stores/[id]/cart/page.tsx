"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Trash2 } from "lucide-react";
import {
  alignCartPacking,
  fetchSalesStoreAccess,
  loadSundayDeliverySetting,
  placeSalesOrder,
  placeSalesOrderPayload,
} from "@/lib/api";
import { apiMessage } from "@/lib/approval";
import { clearCart, loadCart, saveCart } from "@/lib/sales-cart";
import {
  cartTotals,
  cartUnitPriceEdited,
  computedPayable,
  lineAggregate,
  lineUnitPriceEdited,
  roundMoney,
  salesMoney,
  todayDateInput,
} from "@/lib/sales";
import type { SalesCartLine } from "@/lib/types";
import { useAuth } from "@/components/AuthProvider";
import { useToast } from "@/components/Toast";
import { Card, EmptyState, PrimaryButton, TextField } from "@/components/ui";
import {
  ensureLocationForOrders,
  locationOrderBlockMessage,
} from "@/lib/sales-location";
import {
  loadSelectedSalesCompany,
  loadSalesWorkspace,
} from "@/lib/sales-selected-company";
import { shouldShowSarvahHomesUnderSarvah } from "@/lib/sarvah-homes-sales";
import { useSalesStoreAccess } from "@/lib/use-sales-store-access";
import {
  normalizeDeliveryDateInput,
  SUNDAY_DELIVERY_OFF_MESSAGE,
} from "@/lib/warehouse";

export default function SalesCartPage() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user } = useAuth();
  const { toast } = useToast();
  const storeId = params.id;
  const access = useSalesStoreAccess(storeId);
  const storeName = searchParams.get("name") || "Store";
  const marks = searchParams.get("marks") || "";
  const tempStore = searchParams.get("temp") === "1";

  const [lines, setLines] = useState<SalesCartLine[]>([]);
  const [discount, setDiscount] = useState(0);
  const [deliveryDate, setDeliveryDate] = useState(todayDateInput);
  const [payableText, setPayableText] = useState("");
  const [payableEdited, setPayableEdited] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [locationReady, setLocationReady] = useState(false);
  const [sundayDelivery, setSundayDelivery] = useState(false);
  const [creditChoices, setCreditChoices] = useState<
    { _id: string; name: string }[] | null
  >(null);
  const [creditPick, setCreditPick] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const ok = await ensureLocationForOrders();
      if (cancelled) return;
      if (!ok) {
        toast(await locationOrderBlockMessage(), "info");
        router.replace(
          `/sales/stores/${storeId}?name=${encodeURIComponent(storeName)}&marks=${encodeURIComponent(marks)}${tempStore ? "&temp=1" : ""}`,
        );
        return;
      }
      setLocationReady(true);
      const saved = loadCart(storeId);
      setLines(saved);
      if (saved.length === 0) return;
      try {
        const next = await alignCartPacking(saved);
        if (cancelled) return;
        const changed = next.some(
          (line, index) => line.cartonRatioValue !== saved[index]?.cartonRatioValue,
        );
        if (changed) {
          setLines(next);
          saveCart(storeId, next);
        }
      } catch {
        /* Keep the saved line if packing cannot be loaded. */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [storeId, storeName, marks, tempStore, router, toast]);

  useEffect(() => {
    let active = true;
    void loadSundayDeliverySetting().then((enabled) => {
      if (!active) return;
      setSundayDelivery(enabled);
      setDeliveryDate((prev) => {
        const next = normalizeDeliveryDateInput(prev, enabled);
        if (next.shiftedFromSunday) {
          toast(SUNDAY_DELIVERY_OFF_MESSAGE, "info");
        }
        return next.date;
      });
    });
    return () => {
      active = false;
    };
  }, [toast]);

  function onDeliveryDateChange(value: string) {
    const next = normalizeDeliveryDateInput(value, sundayDelivery);
    if (next.shiftedFromSunday) {
      toast(SUNDAY_DELIVERY_OFF_MESSAGE, "info");
    }
    setDeliveryDate(next.date);
  }

  const { totalCost, totalQuantity } = useMemo(() => cartTotals(lines), [lines]);
  const unitPriceEdited = useMemo(() => cartUnitPriceEdited(lines), [lines]);
  const payable = payableEdited
    ? Number(payableText) || 0
    : computedPayable(totalCost, discount, true);

  useEffect(() => {
    if (!payableEdited) setPayableText(computedPayable(totalCost, discount, true).toFixed(2));
  }, [totalCost, discount, payableEdited]);

  const discountAmount = roundMoney((totalCost / 100) * discount);

  function updateLine(productId: string, patch: Partial<SalesCartLine>) {
    const next = lines
      .map((line) => (line.productId === productId ? { ...line, ...patch } : line))
      .filter((line) => line.quantityReq > 0);
    setLines(next);
    saveCart(storeId, next);
  }

  function removeLine(productId: string) {
    const next = lines.filter((line) => line.productId !== productId);
    setLines(next);
    saveCart(storeId, next);
  }

  function orderReady() {
    if (!user?.id) return false;
    if (access.status === "blocked") {
      toast(access.message, "info");
      return false;
    }
    if (access.status !== "open") return false;
    if (lines.length === 0) {
      toast("Add products to the cart first", "info");
      return false;
    }
    const today = todayDateInput();
    if (!deliveryDate) {
      toast("Choose a delivery date", "info");
      return false;
    }
    if (deliveryDate < today) {
      toast("Delivery date cannot be in the past", "info");
      return false;
    }
    return true;
  }

  async function submitOrder(salesId: string, creditName?: string) {
    if (!user?.id) return;
    const normalized = normalizeDeliveryDateInput(deliveryDate, sundayDelivery);
    if (normalized.shiftedFromSunday) {
      setDeliveryDate(normalized.date);
      toast(SUNDAY_DELIVERY_OFF_MESSAGE, "info");
    }
    const forceSarvahInvoice = shouldShowSarvahHomesUnderSarvah(
      loadSalesWorkspace(),
    );
    const sarvahCompanyId = forceSarvahInvoice
      ? loadSelectedSalesCompany()?.id
      : undefined;
    const aligned = await alignCartPacking(lines);
    const packingChanged = aligned.some(
      (line, index) => line.cartonRatioValue !== lines[index]?.cartonRatioValue,
    );
    if (packingChanged) {
      setLines(aligned);
      saveCart(storeId, aligned);
    }
    const alignedTotal = cartTotals(aligned).totalCost;
    const body = placeSalesOrderPayload({
      salesId,
      placedBy: user.id,
      storeId,
      lines: aligned,
      discount,
      payableAmount: payableEdited
        ? payable
        : computedPayable(alignedTotal, discount, true),
      payableEdited,
      date: normalized.date,
      tempStore,
      companyId: sarvahCompanyId,
    });
    const result = await placeSalesOrder(body);
    clearCart(storeId);
    const needsApproval = discount > 0 || payableEdited || unitPriceEdited;
    const creditedTo =
      salesId !== user.id && creditName ? ` It counts toward ${creditName}.` : "";
    toast(
      apiMessage(
        result,
        needsApproval
          ? `Order sent for admin approval.${creditedTo}`
          : `Order placed. The order form will be emailed shortly.${creditedTo}`,
      ),
      "success",
    );
    setCreditChoices(null);
    router.push("/sales/pending");
  }

  async function onPlace() {
    if (!orderReady()) return;
    const ok = await ensureLocationForOrders();
    if (!ok) {
      toast(await locationOrderBlockMessage(), "info");
      return;
    }
    setSubmitting(true);
    try {
      const storeAccess = await fetchSalesStoreAccess(storeId, user?.id || "");
      const people = storeAccess.primarySalesPersons || [];
      if (people.length > 1) {
        setCreditChoices(people);
        setCreditPick("");
        return;
      }
      await submitOrder(
        people.length === 1 ? people[0]._id : user?.id || "",
        people.length === 1 ? people[0].name : undefined,
      );
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not place order", "error");
    } finally {
      setSubmitting(false);
    }
  }

  async function onConfirmCredit() {
    if (!creditPick) {
      toast("Choose whose sales this order counts toward", "info");
      return;
    }
    if (!orderReady()) return;
    const ok = await ensureLocationForOrders();
    if (!ok) {
      toast(await locationOrderBlockMessage(), "info");
      return;
    }
    setSubmitting(true);
    try {
      await submitOrder(
        creditPick,
        creditChoices?.find((person) => person._id === creditPick)?.name,
      );
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not place order", "error");
    } finally {
      setSubmitting(false);
    }
  }

  const needsApproval = discount > 0 || payableEdited || unitPriceEdited;
  const productsHref = `/sales/stores/${storeId}?name=${encodeURIComponent(storeName)}&marks=${encodeURIComponent(marks)}${tempStore ? "&temp=1" : ""}`;

  if (access.status === "loading") {
    return (
      <div className="mx-auto max-w-3xl py-10 text-center text-sm text-slate-500">
        Checking store…
      </div>
    );
  }

  if (access.status !== "open") {
    return (
      <div className="mx-auto max-w-3xl">
        <Link href="/sales" className="text-sm font-medium text-ink hover:underline">
          ← Stores
        </Link>
        <h1 className="mt-2 text-xl font-bold text-slate-900">{storeName}</h1>
        <Card className="mt-4">
          <p className="text-sm font-semibold text-ink">{access.message}</p>
        </Card>
      </div>
    );
  }

  if (!locationReady) {
    return (
      <div className="mx-auto max-w-3xl py-10 text-center text-sm text-slate-500">
        Checking location…
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl">
      <Link href={productsHref} className="text-sm font-medium text-ink hover:underline">
        ← Products
      </Link>
      <h1 className="mt-2 text-xl font-bold text-slate-900">Cart</h1>
      <p className="mt-1 text-sm text-slate-500">{storeName}</p>

      {lines.length === 0 ? (
        <div className="mt-4">
          <EmptyState title="Cart is empty" description="Add products, then place the order." />
        </div>
      ) : (
        <>
          <div className="mt-4 space-y-2">
            {lines.map((line) => {
              const priceEdited = lineUnitPriceEdited(line);
              return (
                <article
                  key={line.productId}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white p-4"
                >
                  <div className="min-w-0 flex-1">
                    {line.itemRef ? (
                      <p className="text-xs font-bold tracking-wide text-ink">{line.itemRef}</p>
                    ) : null}
                    <p className="font-semibold text-slate-900">{line.itemName}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <label className="flex items-center gap-1 text-xs text-slate-500">
                        <span>AED</span>
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={Number.isFinite(line.storeCost) ? line.storeCost : 0}
                          onChange={(e) => {
                            const next = Math.max(0, Number(e.target.value) || 0);
                            updateLine(line.productId, { storeCost: next });
                            setPayableEdited(false);
                          }}
                          className={`h-8 w-24 rounded-lg border border-line px-2 text-sm ${
                            priceEdited ? "font-semibold text-ink" : "text-slate-700"
                          }`}
                          aria-label={`Unit price for ${line.itemName}`}
                        />
                        <span>/ {line.unit}</span>
                      </label>
                      {priceEdited ? (
                        <button
                          type="button"
                          className="text-xs font-medium text-ink hover:underline"
                          onClick={() => {
                            updateLine(line.productId, {
                              storeCost: Number(line.catalogStoreCost) || 0,
                            });
                            setPayableEdited(false);
                          }}
                        >
                          Reset ({salesMoney(Number(line.catalogStoreCost) || 0)})
                        </button>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={line.unitReq}
                      onChange={(e) => updateLine(line.productId, { unitReq: e.target.value })}
                      className="h-9 rounded-lg border border-line bg-white px-2 text-sm"
                    >
                      <option value={line.unit}>{line.unit}</option>
                      <option value="CARTONS">CTN</option>
                    </select>
                    <input
                      type="number"
                      min={0}
                      value={line.quantityReq}
                      onChange={(e) =>
                        updateLine(line.productId, {
                          quantityReq: Number(e.target.value) || 0,
                        })
                      }
                      className="h-9 w-20 rounded-lg border border-line px-2 text-sm"
                    />
                    <p className="w-24 text-right text-sm font-bold">
                      {salesMoney(lineAggregate(line))}
                    </p>
                    <button
                      type="button"
                      onClick={() => removeLine(line.productId)}
                      className="inline-flex h-9 items-center gap-1 rounded-full px-2 text-sm font-medium text-red-600 hover:bg-red-50"
                      aria-label={`Remove ${line.itemName}`}
                    >
                      <Trash2 className="h-4 w-4" strokeWidth={2} />
                      Remove
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="mt-5 space-y-3 rounded-2xl border border-line bg-white p-4">
            <Row label="Items" value={`${lines.length}`} />
            <Row label="Quantity" value={`${totalQuantity}`} />
            <Row label="Total" value={salesMoney(totalCost)} />
            <TextField
              label="Delivery date"
              type="date"
              required
              min={todayDateInput()}
              value={deliveryDate}
              onChange={(e) => onDeliveryDateChange(e.target.value)}
            />
            <TextField
              label="Discount %"
              type="number"
              min={0}
              max={100}
              value={String(discount || "")}
              onChange={(e) => {
                setDiscount(Math.max(0, Number(e.target.value) || 0));
                setPayableEdited(false);
              }}
            />
            {discount > 0 ? (
              <Row
                label={`Discount (${discount}%)`}
                value={`− ${salesMoney(discountAmount)}`}
              />
            ) : null}
            <TextField
              label="Payable"
              type="number"
              min={0}
              step="0.01"
              value={payableText}
              onChange={(e) => {
                setPayableEdited(true);
                setPayableText(e.target.value);
              }}
            />
            {payableEdited ? (
              <button
                type="button"
                className="text-xs font-medium text-ink hover:underline"
                onClick={() => {
                  setPayableEdited(false);
                  setPayableText(computedPayable(totalCost, discount, true).toFixed(2));
                }}
              >
                Reset payable
              </button>
            ) : null}
            <p className="text-lg font-bold text-slate-900">
              Payable {salesMoney(payable)}
            </p>
            {needsApproval ? (
              <p className="text-sm text-slate-600">
                This order will be sent to admin for approval. Once approved, it goes to the warehouse.
              </p>
            ) : null}
            <PrimaryButton
              type="button"
              disabled={submitting}
              className="w-full py-3"
              onClick={() => void onPlace()}
            >
              {submitting
                ? "Placing…"
                : needsApproval
                  ? "Send for approval"
                  : "Confirm order"}
            </PrimaryButton>
          </div>
        </>
      )}
      {creditChoices ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="primary-user-title"
        >
          <div className="w-full max-w-md rounded-xl bg-white p-4 shadow-lg">
            <h2 id="primary-user-title" className="text-base font-semibold text-slate-900">
              Whose sales is this order?
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              This store has more than one primary user. Choose who this order counts toward.
            </p>
            <div className="mt-3 max-h-64 space-y-1 overflow-y-auto">
              {creditChoices.map((person) => (
                <label
                  key={person._id}
                  className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-sm text-ink hover:bg-slate-50"
                >
                  <input
                    type="radio"
                    name="primary-user"
                    checked={creditPick === person._id}
                    onChange={() => setCreditPick(person._id)}
                  />
                  <span>{person.name || person._id}</span>
                </label>
              ))}
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                className="rounded-lg border border-line px-3 py-2 text-sm font-medium text-slate-700"
                disabled={submitting}
                onClick={() => setCreditChoices(null)}
              >
                Cancel
              </button>
              <PrimaryButton
                type="button"
                disabled={submitting || !creditPick}
                onClick={() => void onConfirmCredit()}
              >
                {submitting ? "Placing…" : "Count this order"}
              </PrimaryButton>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="text-slate-500">{label}</span>
      <span className="font-semibold text-slate-900">{value}</span>
    </div>
  );
}
