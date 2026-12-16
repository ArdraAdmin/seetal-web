"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ShoppingCart } from "lucide-react";
import {
  createSalesStoreCache,
  downloadSalesStores,
  fetchAssignedSalesStores,
  listMyStoreDocumentRequests,
  loadSalesStoreSearchPage,
  loadSalesStoreUiPage,
  SALES_STORE_PAGE_SIZE,
} from "@/lib/api";
import { cartCount, onCartChange } from "@/lib/sales-cart";
import {
  loadDownloadedStores,
  saveDownloadedStores,
} from "@/lib/sales-company";
import {
  storeLocation,
  storeMarks,
  storeProductsHref,
  storeTitle,
} from "@/lib/sales";
import { storeEidLabel } from "@/lib/sales-store-documents";
import { formatTradeLicenseDate } from "@/lib/store-documents";
import { storesVisibleToSalesperson } from "@/lib/store-access";
import type { StoreProfile } from "@/lib/types";
import { useAuth } from "@/components/AuthProvider";
import {
  loadSalesWorkspace,
  onSelectedSalesCompanyChange,
  salesCompanyStoreMode,
  SALES_COMPANY_LABELS,
  type SalesCompanyKey,
} from "@/lib/sales-selected-company";
import { SalesTradeLicenseAttention } from "@/components/SalesTradeLicenseAttention";
import { StoreDocumentUpdateDialog } from "@/components/StoreDocumentUpdateDialog";
import { StoreRequestDialog } from "@/components/StoreRequestDialog";
import {
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  PrimaryButton,
  RecordPager,
  SecondaryButton,
  TextField,
} from "@/components/ui";

function storeMatchesQuery(store: StoreProfile, tag: string) {
  const needle = tag.trim().toLowerCase();
  if (!needle) return true;
  return [store.storeName, store.name, store.marks, store.city, store.country, store.alias]
    .map((value) => String(value || "").toLowerCase())
    .join(" ")
    .includes(needle);
}

export default function SalesHomePage() {
  const { user } = useAuth();
  const firstName = (user?.name || "Sales").trim().split(/\s+/)[0];
  const cacheRef = useRef(createSalesStoreCache());
  const assignedCache = useRef<{ key: string; stores: StoreProfile[] } | null>(null);
  const loadGen = useRef(0);
  const [companyKey, setCompanyKey] = useState<SalesCompanyKey | null>(
    () => loadSalesWorkspace(),
  );
  const [companyLabel, setCompanyLabel] = useState(
    () => {
      const workspace = loadSalesWorkspace();
      return workspace ? SALES_COMPANY_LABELS[workspace] : "";
    },
  );
  const [myStores, setMyStores] = useState<StoreProfile[]>([]);
  const [otherStores, setOtherStores] = useState<StoreProfile[]>([]);
  const [page, setPage] = useState(1);
  const [hasNext, setHasNext] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [downloading, setDownloading] = useState(false);
  const [requestOpen, setRequestOpen] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [alertStores, setAlertStores] = useState<StoreProfile[]>([]);
  const [pendingStoreIds, setPendingStoreIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [updateStore, setUpdateStore] = useState<StoreProfile | null>(null);
  const assignedOnly = salesCompanyStoreMode(companyKey) === "assigned";

  const refreshPendingDocumentRequests = useCallback(async () => {
    try {
      const data = await listMyStoreDocumentRequests("pending");
      setPendingStoreIds(
        new Set(
          (data.requests || [])
            .map((row) => String(row.storeId || "").trim())
            .filter(Boolean),
        ),
      );
    } catch {
      setPendingStoreIds(new Set());
    }
  }, []);

  useEffect(() => {
    function refresh() {
      const workspace = loadSalesWorkspace();
      setCompanyKey(workspace);
      setCompanyLabel(workspace ? SALES_COMPANY_LABELS[workspace] : "");
    }
    refresh();
    return onSelectedSalesCompanyChange(refresh);
  }, []);

  const showLists = (list: StoreProfile[], nextPage: number, tag: string) => {
    if (!user?.id) return;
    const visible = storesVisibleToSalesperson(list, user.id);
    setAlertStores(visible);
    if (tag) {
      setMyStores([]);
      setOtherStores(visible);
    } else {
      setMyStores(visible);
      setOtherStores([]);
    }
    setPage(nextPage);
    setAppliedQuery(tag);
    setHasNext(false);
  };

  const loadStores = useCallback(
    async (nextPage = 1, tag = "") => {
      if (!user?.id || !companyKey) return;
      const gen = ++loadGen.current;
      const assigned = salesCompanyStoreMode(companyKey) === "assigned";
      setLoading(true);
      setError(null);
      try {
        if (companyKey !== "shmp") {
          try {
            const cacheKey = `${user.id}:${companyKey}`;
            if (assignedCache.current?.key !== cacheKey) {
              assignedCache.current = {
                key: cacheKey,
                stores: await fetchAssignedSalesStores(user.id, {
                  includeSarvahHomes: companyKey === "sarvah",
                  company: companyKey,
                }),
              };
            }
            const assignedStores = assignedCache.current.stores;
            if (gen !== loadGen.current) return;
            setAlertStores(assignedStores);
            const filtered = tag
              ? assignedStores.filter((store) => storeMatchesQuery(store, tag))
              : assignedStores;
            const start = (nextPage - 1) * SALES_STORE_PAGE_SIZE;
            const slice = filtered.slice(start, start + SALES_STORE_PAGE_SIZE);
            setMyStores(tag ? [] : slice);
            setOtherStores(tag ? slice : []);
            setPage(nextPage);
            setAppliedQuery(tag);
            setHasNext(start + SALES_STORE_PAGE_SIZE < filtered.length);
            setDownloaded(false);
            setLoading(false);
            return;
          } catch {
            /* The sales API list is the fallback when this app cannot read stores. */
          }
        }
        const cached = loadDownloadedStores(companyKey);
        if (cached.length > 0) {
          const filtered = tag
            ? cached.filter((store) => {
                const hay = [
                  store.storeName,
                  store.name,
                  store.marks,
                  store.city,
                  store.country,
                  store.alias,
                ]
                  .map((value) => String(value || "").toLowerCase())
                  .join(" ");
                return hay.includes(tag.trim().toLowerCase());
              })
            : cached;
          if (gen !== loadGen.current) return;
          showLists(filtered as StoreProfile[], nextPage, tag);
          setDownloaded(true);
          return;
        }
        if (tag) {
          const data = await loadSalesStoreSearchPage(
            tag,
            nextPage,
            cacheRef.current,
            companyKey,
            user.id,
          );
          if (gen !== loadGen.current) return;
          const visible = storesVisibleToSalesperson(data.stores, user.id);
          setAlertStores(visible);
          setMyStores([]);
          setOtherStores(visible);
          setHasNext(data.hasNext);
        } else {
          const data = await loadSalesStoreUiPage(
            user.id,
            nextPage,
            cacheRef.current,
            companyKey,
          );
          if (gen !== loadGen.current) return;
          const mine = storesVisibleToSalesperson(data.myStores, user.id);
          const others = assigned
            ? []
            : storesVisibleToSalesperson(data.otherStores, user.id);
          setAlertStores([...mine, ...others]);
          setMyStores(mine);
          setOtherStores(others);
          setHasNext(assigned ? false : data.hasNext);
        }
        setPage(nextPage);
        setAppliedQuery(tag);
      } catch (e) {
        if (gen !== loadGen.current) return;
        setError(e instanceof Error ? e.message : "Failed to load stores");
      } finally {
        if (gen === loadGen.current) setLoading(false);
      }
    },
    [user?.id, companyKey],
  );

  useEffect(() => {
    cacheRef.current = createSalesStoreCache();
    setDownloaded(false);
    setQuery("");
    setAppliedQuery("");
    setMyStores([]);
    setOtherStores([]);
    setAlertStores([]);
    void loadStores(1, "");
    void refreshPendingDocumentRequests();
  }, [loadStores, refreshPendingDocumentRequests]);

  async function onDownloadStores() {
    if (!user?.id || !companyKey) return;
    const gen = ++loadGen.current;
    setDownloading(true);
    setError(null);
    try {
      let stores: StoreProfile[] | null = null;
      if (companyKey !== "shmp") {
        try {
          stores = await fetchAssignedSalesStores(user.id, {
            includeSarvahHomes: companyKey === "sarvah",
            company: companyKey,
          });
          assignedCache.current = {
            key: `${user.id}:${companyKey}`,
            stores,
          };
        } catch {
          stores = null;
        }
      }
      if (!stores) {
        const downloaded = await downloadSalesStores(user.id, companyKey);
        stores = Array.isArray(downloaded) ? downloaded : [];
      }
      const list = storesVisibleToSalesperson(stores, user.id);
      saveDownloadedStores(list, companyKey);
      if (gen !== loadGen.current) return;
      showLists(list, 1, "");
      setQuery("");
      setDownloaded(true);
      setLoading(false);
    } catch (e) {
      if (gen !== loadGen.current) return;
      setError(e instanceof Error ? e.message : "Failed to download stores");
    } finally {
      setDownloading(false);
    }
  }

  function applySearch() {
    void loadStores(1, query.trim());
  }

  function clearSearch() {
    setQuery("");
    void loadStores(1, "");
  }

  const pageCount = myStores.length + otherStores.length;
  const rangeStart = pageCount === 0 ? 0 : (page - 1) * SALES_STORE_PAGE_SIZE + 1;
  const rangeEnd = (page - 1) * SALES_STORE_PAGE_SIZE + pageCount;

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Welcome, {firstName}</h1>
        <p className="mt-1 text-sm text-slate-500">
          {companyLabel
            ? assignedOnly
              ? `${companyLabel} stores assigned to you. Open a store to add an order.`
              : `${companyLabel} stores. Open a store to add an order from ${companyLabel} inventory.`
            : "Search a store, then open it to add an order."}
        </p>
      </div>

      {error ? (
        <ErrorState message={error} onRetry={() => void loadStores(page, appliedQuery)} />
      ) : (
        <>
          <SalesTradeLicenseAttention
            stores={alertStores}
            pendingStoreIds={pendingStoreIds}
            onUpdateStore={setUpdateStore}
          />
          <Card className="mb-5">
            <div className="flex flex-wrap items-end gap-3">
              <div className="min-w-0 w-full flex-1 sm:min-w-[220px]">
                <TextField
                  label="Search stores"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Name, marks, alias, or city"
                  onKeyDown={(e) => {
                    if (e.key === "Enter") applySearch();
                  }}
                />
              </div>
              <PrimaryButton type="button" onClick={applySearch} disabled={loading}>
                Search
              </PrimaryButton>
              {appliedQuery ? (
                <SecondaryButton type="button" onClick={clearSearch}>
                  Clear
                </SecondaryButton>
              ) : null}
              <SecondaryButton type="button" onClick={() => setRequestOpen(true)}>
                New store
              </SecondaryButton>
              <SecondaryButton
                type="button"
                onClick={() => void onDownloadStores()}
                disabled={downloading}
              >
                {downloading ? "Downloading…" : "Download stores"}
              </SecondaryButton>
            </div>
          </Card>
          {loading ? (
            <LoadingState label="Loading stores…" />
          ) : pageCount === 0 ? (
            <EmptyState
              title={appliedQuery ? "No matching stores" : "No stores"}
              description={
                appliedQuery
                  ? `Nothing matched “${appliedQuery}”. Try a store name, marks, or city.`
                  : assignedOnly
                    ? "No stores are assigned to you for this company yet."
                    : "No stores are available for this account yet."
              }
            />
          ) : (
            <div className="space-y-6">
              {appliedQuery ? (
                <StoreSection
                  title="Search results"
                  count={otherStores.length}
                  empty={`Nothing matched “${appliedQuery}”.`}
                  stores={otherStores}
                  pendingStoreIds={pendingStoreIds}
                  onUpdateStore={setUpdateStore}
                />
              ) : (
                <>
                  {myStores.length > 0 || page === 1 ? (
                    <StoreSection
                      title="My stores"
                      count={myStores.length}
                      empty="No stores assigned to you yet."
                      stores={myStores}
                      pendingStoreIds={pendingStoreIds}
                      onUpdateStore={setUpdateStore}
                    />
                  ) : null}
                  {assignedOnly ? null : (
                    <StoreSection
                      title="Other stores"
                      count={otherStores.length}
                      empty="No other stores on this page."
                      stores={otherStores}
                      pendingStoreIds={pendingStoreIds}
                      onUpdateStore={setUpdateStore}
                    />
                  )}
                </>
              )}
              {downloaded ? null : (
                <RecordPager
                  page={page}
                  hasNext={hasNext}
                  loading={loading}
                  rangeStart={rangeStart}
                  rangeEnd={rangeEnd}
                  pageSize={SALES_STORE_PAGE_SIZE}
                  onPage={(next) => void loadStores(next, appliedQuery)}
                />
              )}
            </div>
          )}
        </>
      )}
      <StoreRequestDialog
        open={requestOpen}
        environment={companyKey === "shmp" ? "shmp" : "stl"}
        onClose={() => setRequestOpen(false)}
      />
      <StoreDocumentUpdateDialog
        open={Boolean(updateStore)}
        store={updateStore}
        pending={updateStore ? pendingStoreIds.has(updateStore._id) : false}
        onClose={() => setUpdateStore(null)}
        onSubmitted={() => {
          void refreshPendingDocumentRequests();
        }}
      />
    </div>
  );
}

function StoreCartIcon({ storeId }: { storeId: string }) {
  const [count, setCount] = useState(0);

  useEffect(() => {
    const refresh = () => setCount(cartCount(storeId));
    refresh();
    return onCartChange(storeId, refresh);
  }, [storeId]);

  return (
    <span className="relative inline-flex h-9 w-9 shrink-0 items-center justify-center text-ink">
      <ShoppingCart className="h-5 w-5" aria-hidden />
          {count > 0 ? (
            <span className="absolute -right-1 -top-1 inline-flex min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[11px] font-bold text-white">
              {count}
            </span>
          ) : null}
      <span className="sr-only">
        {count > 0 ? `${count} items in cart` : "Cart empty"}
      </span>
    </span>
  );
}

function StoreSection({
  title,
  count,
  empty,
  stores,
  pendingStoreIds,
  onUpdateStore,
}: {
  title: string;
  count: number;
  empty: string;
  stores: StoreProfile[];
  pendingStoreIds: Set<string>;
  onUpdateStore: (store: StoreProfile) => void;
}) {
  return (
    <section>
      <div className="mb-3 flex items-center gap-2">
        <h2 className="text-sm font-bold text-slate-800">{title}</h2>
        <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-slate-200 px-1.5 text-xs font-semibold text-slate-700">
          {count}
        </span>
      </div>
      {stores.length === 0 ? (
        <p className="text-sm text-slate-500">{empty}</p>
      ) : (
        <div className="space-y-2">
          {stores.map((store) => {
            const titleText = storeTitle(store);
            const marks = storeMarks(store);
            const location = storeLocation(store);
            const eid = storeEidLabel(store);
            const licenseExpiry = formatTradeLicenseDate(store.tradeLicenseExpiry);
            const pending = pendingStoreIds.has(store._id);
            return (
              <div
                key={store._id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-white px-4 py-3"
              >
                <Link
                  href={storeProductsHref(store)}
                  className="min-w-0 flex-1 hover:opacity-90"
                >
                  <p className="font-semibold text-slate-900">{titleText}</p>
                  {marks ? (
                    <p className="mt-1 inline-flex rounded-md bg-brand/15 px-2 py-0.5 text-xs font-extrabold text-ink">
                      {marks}
                    </p>
                  ) : null}
                  {location ? (
                    <p className="mt-1 text-xs text-slate-500">{location}</p>
                  ) : null}
                  {eid ? (
                    <p className="mt-1 text-xs text-slate-600">EID {eid}</p>
                  ) : (
                    <p className="mt-1 text-xs text-slate-400">No EID on file</p>
                  )}
                  {licenseExpiry ? (
                    <p className="mt-0.5 text-xs text-slate-500">
                      Trade license {licenseExpiry}
                    </p>
                  ) : null}
                  {pending ? (
                    <p className="mt-1 text-xs font-medium text-amber-800">
                      Document update under approval
                    </p>
                  ) : null}
                </Link>
                <div className="flex shrink-0 items-center gap-2">
                  <SecondaryButton
                    type="button"
                    onClick={() => onUpdateStore(store)}
                  >
                    {pending ? "View docs" : "Update docs"}
                  </SecondaryButton>
                  <Link href={storeProductsHref(store)}>
                    <StoreCartIcon storeId={store._id} />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
