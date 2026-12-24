"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Search, ShoppingCart } from "lucide-react";
import {
  createSalesProductCache,
  getCategories,
  getProduct,
  loadSalesInventoryUiPage,
  localSalesInventoryPage,
  SALES_INVENTORY_PAGE_SIZE,
  syncSalesInventory,
} from "@/lib/api";
import { parseCategoryGroups, type CategoryGroup } from "@/lib/categories";
import {
  catalogForAccess,
  loadSalesCompanyAccess,
  onSalesAccessChange,
} from "@/lib/sales-company";
import {
  cartCount,
  cartLineFromProduct,
  loadCart,
  onCartChange,
  removeCartLine,
  upsertCartLine,
} from "@/lib/sales-cart";
import {
  productCartonRatio,
  productCartonStock,
  productCategoryId,
  productUnit,
  productUnitPrice,
  productUnitStock,
  salesMoney,
} from "@/lib/sales";
import type { Product } from "@/lib/types";
import { useAuth } from "@/components/AuthProvider";
import { useToast } from "@/components/Toast";
import {
  Card,
  ErrorState,
  LoadingState,
  PrimaryButton,
  RecordPager,
  SecondaryButton,
} from "@/components/ui";
import {
  ensureLocationForOrders,
  locationOrderBlockMessage,
} from "@/lib/sales-location";
import { loadSalesWorkspace } from "@/lib/sales-selected-company";
import { useSalesStoreAccess } from "@/lib/use-sales-store-access";
import { isShmpMyProductsItem } from "@/lib/shmp-sales-inventory";
import {
  MyProductsBadge,
  MyProductsToggle,
} from "@/components/MyProductsToggle";

function categoriesFromProducts(products: Product[]): CategoryGroup[] {
  const groups = new Map<string, CategoryGroup>();
  for (const product of products) {
    const category =
      typeof product.category === "object" && product.category
        ? product.category
        : null;
    const name = String(
      (category as { masterCategoryName?: string } | null)?.masterCategoryName ||
        category?.masterCategory ||
        product.masterCategoryName ||
        "",
    );
    if (!name) continue;
    const masterId = String(
      product.masterCategoryId || category?.masterCategoryId || name,
    );
    const current = groups.get(name) || {
      name,
      masterCategoryId: masterId,
      awsMasterCatDir: "",
      items: [],
    };
    const sub = String(category?.subCategory || "");
    if (sub && !current.items.some((item) => item.subCategory === sub)) {
      current.items.push({
        _id: category?._id,
        masterCategoryId: masterId,
        masterCategoryName: name,
        subCategory: sub,
      });
    }
    groups.set(name, current);
  }
  return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name));
}

function categoriesFromCatalog(): CategoryGroup[] {
  const products = catalogForAccess(loadSalesCompanyAccess()) || [];
  return categoriesFromProducts(products);
}

export default function SalesStoreProductsPage() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user } = useAuth();
  const { toast } = useToast();
  const storeId = params.id;
  const storeName = searchParams.get("name") || "Store";
  const marks = searchParams.get("marks") || "";
  const tempStore = searchParams.get("temp") === "1";
  const access = useSalesStoreAccess(storeId);

  async function openCart() {
    const ok = await ensureLocationForOrders();
    if (!ok) {
      toast(await locationOrderBlockMessage(), "info");
      return;
    }
    const href = `/sales/stores/${storeId}/cart?name=${encodeURIComponent(storeName)}&marks=${encodeURIComponent(marks)}${tempStore ? "&temp=1" : ""}`;
    router.push(href);
  }

  const cacheRef = useRef(createSalesProductCache());
  const loadGen = useRef(0);
  const filtersRef = useRef({ category: "", subCategory: "", appliedQuery: "" });
  const [products, setProducts] = useState<Product[]>([]);
  const [page, setPage] = useState(1);
  const [hasNext, setHasNext] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [count, setCount] = useState(0);
  const [query, setQuery] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [categories, setCategories] = useState<CategoryGroup[]>([]);
  const [category, setCategory] = useState("");
  const [subCategory, setSubCategory] = useState("");
  const [showMyProducts, setShowMyProducts] = useState(false);
  const [shmpWorkspace, setShmpWorkspace] = useState(false);
  filtersRef.current = { category, subCategory, appliedQuery };

  useEffect(() => {
    setCount(cartCount(storeId));
    return onCartChange(storeId, () => setCount(cartCount(storeId)));
  }, [storeId]);

  const load = useCallback(
    async (
      nextPage = 1,
      searchTag = "",
      cat = filtersRef.current.category,
      sub = filtersRef.current.subCategory,
    ) => {
      if (!user?.id || !storeId) return;
      const gen = ++loadGen.current;
      const tag = searchTag.trim();
      const workspace = loadSalesWorkspace();
      setShmpWorkspace(workspace === "shmp");
      // STL / Sarvah / SH Lakshmi use the selected company catalogue only.
      // SHMP uses store-assigned manufacturing inventory from the API.
      if (workspace !== "shmp") {
        const local = localSalesInventoryPage(nextPage, tag, cat, sub, storeId);
        if (local) {
          if (gen !== loadGen.current) return;
          setProducts(local.products);
          setHasNext(local.hasNext);
          setPage(nextPage);
          setAppliedQuery(tag);
          setError(null);
          setLoading(false);
          const shmpGroups = categoriesFromCatalog();
          if (shmpGroups.length > 0) setCategories(shmpGroups);
          return;
        }
      }
      setLoading(true);
      setError(null);
      void syncSalesInventory(user.id);
      try {
        const data = await loadSalesInventoryUiPage(
          storeId,
          user.id,
          nextPage,
          tag,
          cacheRef.current,
          tempStore,
          cat,
          sub,
          storeName,
          showMyProducts,
        );
        if (gen !== loadGen.current) return;
        setProducts(data.products);
        setHasNext(data.hasNext);
        setPage(nextPage);
        setAppliedQuery(tag);
        const shmpGroups = categoriesFromCatalog();
        if (shmpGroups.length > 0) setCategories(shmpGroups);
      } catch (e) {
        if (gen !== loadGen.current) return;
        setError(e instanceof Error ? e.message : "Failed to load products");
      } finally {
        if (gen === loadGen.current) setLoading(false);
      }
    },
    [storeId, user?.id, tempStore, storeName, showMyProducts],
  );

  useEffect(() => {
    if (access.status !== "open") return;
    cacheRef.current = createSalesProductCache();
    const filters = filtersRef.current;
    void load(1, filters.appliedQuery, filters.category, filters.subCategory);
  }, [load, access.status]);

  useEffect(() => {
    return onSalesAccessChange(() => {
      if (access.status !== "open") return;
      cacheRef.current = createSalesProductCache();
      const filters = filtersRef.current;
      void load(1, filters.appliedQuery, filters.category, filters.subCategory);
    });
  }, [load, access.status]);

  useEffect(() => {
    const workspace = loadSalesWorkspace();
    if (workspace === "shmp" || workspace === "sarvah") return;
    void getCategories()
      .then((data) => {
        const groups = parseCategoryGroups(data);
        if (groups.length > 0) {
          setCategories(groups);
          return;
        }
        setCategories(categoriesFromCatalog());
      })
      .catch(() => setCategories(categoriesFromCatalog()));
  }, []);

  function applySearch() {
    void load(1, query.trim());
  }

  function clearSearch() {
    setQuery("");
    void load(1, "");
  }

  const rangeStart =
    products.length === 0 ? 0 : (page - 1) * SALES_INVENTORY_PAGE_SIZE + 1;
  const rangeEnd = (page - 1) * SALES_INVENTORY_PAGE_SIZE + products.length;

  return (
    <div>
      <div className="mb-5 flex items-start justify-between gap-3">
        <div>
          <Link href="/sales" className="text-sm font-medium text-ink hover:underline">
            ← Stores
          </Link>
          <h1 className="mt-2 text-xl font-bold text-slate-900">{storeName}</h1>
          {marks ? (
            <p className="mt-1 inline-flex rounded-md bg-brand/15 px-2 py-0.5 text-xs font-extrabold text-ink">
              {marks}
            </p>
          ) : null}
          {access.status === "open" ? (
            <p className="mt-1 text-sm text-slate-500">Select product</p>
          ) : null}
        </div>
        {access.status === "open" ? (
        <button
          type="button"
          onClick={() => void openCart()}
          className="relative inline-flex h-11 w-11 items-center justify-center rounded-full bg-brand text-black"
          aria-label="Open cart"
        >
          <ShoppingCart className="h-5 w-5" />
          {count > 0 ? (
            <span className="absolute -right-1 -top-1 inline-flex min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[11px] font-bold text-white">
              {count}
            </span>
          ) : null}
        </button>
        ) : null}
      </div>

      {access.status === "loading" ? (
        <LoadingState label="Checking store…" />
      ) : access.status !== "open" ? (
        <Card>
          <p className="text-sm font-semibold text-ink">{access.message}</p>
        </Card>
      ) : (
      <>
      <Card className="mb-5">
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            applySearch();
          }}
        >
          <div className="relative min-w-0 w-full flex-1 sm:min-w-[220px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by name, item code, or barcode"
              aria-label="Search by name, item code, or barcode"
              autoComplete="off"
              className="h-11 w-full rounded-xl border border-line bg-white pl-10 pr-3 text-base text-ink outline-none placeholder:text-slate-400 focus:border-brand focus:ring-1 focus:ring-brand sm:text-sm"
            />
          </div>
          <PrimaryButton type="submit" disabled={loading}>
            Search
          </PrimaryButton>
          {appliedQuery ? (
            <SecondaryButton type="button" onClick={clearSearch} disabled={loading}>
              Clear
            </SecondaryButton>
          ) : null}
        </form>
        {shmpWorkspace ? (
          <div className="mt-3">
            <MyProductsToggle
              on={showMyProducts}
              disabled={loading}
              onChange={setShowMyProducts}
            />
          </div>
        ) : null}
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="block space-y-1.5">
            <span className="text-[13px] font-medium text-slate-700">Category</span>
            <select
              value={category}
              onChange={(e) => {
                const next = e.target.value;
                setCategory(next);
                setSubCategory("");
                void load(1, appliedQuery, next, "");
              }}
              className="h-11 w-full rounded-xl border border-line bg-white px-3 text-sm text-ink outline-none focus:border-brand focus:ring-1 focus:ring-brand"
            >
              <option value="">All categories</option>
              {categories.map((group) => (
                <option
                  key={group.masterCategoryId || group.name}
                  value={group.name}
                >
                  {group.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block space-y-1.5">
            <span className="text-[13px] font-medium text-slate-700">
              Subcategory
            </span>
            <select
              value={subCategory}
              disabled={!category}
              onChange={(e) => {
                const next = e.target.value;
                setSubCategory(next);
                void load(1, appliedQuery, category, next);
              }}
              className="h-11 w-full rounded-xl border border-line bg-white px-3 text-sm text-ink outline-none focus:border-brand focus:ring-1 focus:ring-brand disabled:bg-[#f7f5f0]"
            >
              <option value="">All subcategories</option>
              {(categories.find((group) => group.name === category)?.items || []).map(
                (item) => (
                  <option
                    key={item._id || item.subCategory}
                    value={item.subCategory || ""}
                  >
                    {item.subCategory}
                  </option>
                ),
              )}
            </select>
          </label>
        </div>
        {appliedQuery && !loading ? (
          <p className="mt-2 text-xs text-slate-500">
            {products.length} item{products.length === 1 ? "" : "s"} matching “{appliedQuery}”
          </p>
        ) : null}
      </Card>

      {loading ? (
        <LoadingState label="Loading products…" />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void load(page, appliedQuery)} />
      ) : products.length === 0 ? (
        <p className="text-sm text-slate-500">
          {appliedQuery
            ? `No items matched “${appliedQuery}”.`
            : loadSalesWorkspace() === "shmp"
              ? "No SHMP products are assigned to this store."
              : "No products for this store."}
        </p>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {products.map((product) => (
              <ProductCard
                key={product._id}
                product={product}
                storeId={storeId}
                showMyProductsBadge={isShmpMyProductsItem(product)}
                onAdded={() =>
                  toast(`${product.itemName || "Product"} added to cart`, "success")
                }
                onRemoved={() =>
                  toast(`${product.itemName || "Product"} removed from cart`, "success")
                }
                onError={(message) => toast(message, "error")}
              />
            ))}
          </div>
          <RecordPager
            page={page}
            hasNext={hasNext}
            loading={loading}
            rangeStart={rangeStart}
            rangeEnd={rangeEnd}
            pageSize={SALES_INVENTORY_PAGE_SIZE}
            onPage={(next) => void load(next, appliedQuery)}
          />
        </>
      )}
      </>
      )}
    </div>
  );
}

function parseQtyInput(value: string) {
  const digits = value.replace(/[^\d]/g, "");
  if (!digits) return 0;
  return Number.parseInt(digits, 10) || 0;
}

function ProductCard({
  product,
  storeId,
  showMyProductsBadge = false,
  onAdded,
  onRemoved,
  onError,
}: {
  product: Product;
  storeId: string;
  showMyProductsBadge?: boolean;
  onAdded: () => void;
  onRemoved: () => void;
  onError: (message: string) => void;
}) {
  const unit = productUnit(product);
  const [qty, setQty] = useState(0);
  const [qtyInput, setQtyInput] = useState("0");
  const [unitReq, setUnitReq] = useState("CARTONS");
  const [added, setAdded] = useState(false);
  const [adding, setAdding] = useState(false);
  const price = productUnitPrice(product);
  const ratio = productCartonRatio(product);
  const cartons = productCartonStock(product);
  const pieces = productUnitStock(product);

  function setQuantity(next: number) {
    const qtyValue = Number.isFinite(next) ? Math.max(0, Math.floor(next)) : 0;
    setQty(qtyValue);
    setQtyInput(String(qtyValue));
  }

  useEffect(() => {
    function syncFromCart() {
      const existing = loadCart(storeId).find(
        (line) => line.productId === product._id,
      );
      if (existing) {
        setQuantity(existing.quantityReq);
        setUnitReq(existing.unitReq);
        setAdded(true);
      } else {
        setAdded(false);
      }
    }
    syncFromCart();
    return onCartChange(storeId, syncFromCart);
  }, [product._id, storeId]);

  function remove() {
    if (!product._id) return;
    removeCartLine(storeId, product._id);
    setQuantity(0);
    setAdded(false);
    onRemoved();
  }

  async function add() {
    if (adding) return;
    if (qty <= 0) {
      if (added) {
        remove();
        return;
      }
      onError("Enter a quantity first");
      return;
    }
    setAdding(true);
    try {
      let source = product;
      let lineUnit = unitReq;
      if (!productCategoryId(product)) {
        source = await getProduct(product._id);
        if (unitReq === unit) lineUnit = productUnit(source);
      }
      const line = cartLineFromProduct(source, qty, lineUnit);
      if (!line) {
        onError("This product is missing a category and cannot be ordered");
        return;
      }
      upsertCartLine(storeId, line);
      setAdded(true);
      onAdded();
    } catch (e) {
      onError(e instanceof Error ? e.message : "Could not add this product");
    } finally {
      setAdding(false);
    }
  }

  return (
    <article className="relative flex flex-col rounded-2xl border border-line bg-white p-3">
      {showMyProductsBadge ? <MyProductsBadge /> : null}
      {product.itemRef ? (
        <p className={`text-xs font-bold tracking-wide text-ink ${showMyProductsBadge ? "pr-10" : ""}`}>
          {product.itemRef}
        </p>
      ) : showMyProductsBadge ? (
        <p className="h-4" />
      ) : null}
      <p className="mt-0.5 min-h-10 text-sm font-bold leading-snug text-slate-900">
        {product.itemName || product.itemRef || "Product"}
      </p>
      <p className="mt-1 text-[15px] font-extrabold text-ink">{salesMoney(price)}</p>
      <p className="mt-1 text-xs text-slate-500">
        {ratio ? `${ratio} ${unit}/CTN` : unit}
        <span className="ml-2 font-semibold text-red-500">CTN {cartons}</span>
        <span className="ml-2 font-semibold text-emerald-600">
          {unit} {pieces}
        </span>
      </p>
      <div className="mt-3 flex items-center gap-2">
        <select
          value={unitReq}
          onChange={(e) => setUnitReq(e.target.value)}
          className="h-9 rounded-lg border border-line bg-white px-2 text-sm"
        >
          <option value={unit}>{unit}</option>
          <option value="CARTONS">CTN</option>
        </select>
        <div className="ml-auto flex items-center gap-1">
          <button
            type="button"
            className="h-8 w-8 rounded-full border border-line text-lg leading-none"
            aria-label="Decrease quantity"
            onClick={() => setQuantity(qty - 1)}
          >
            −
          </button>
          <input
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            aria-label="Quantity"
            value={qtyInput}
            onChange={(e) => {
              const raw = e.target.value.replace(/[^\d]/g, "");
              setQtyInput(raw);
              setQty(parseQtyInput(raw));
            }}
            onBlur={() => setQtyInput(String(qty))}
            className="h-8 w-16 rounded-lg border border-line bg-white text-center text-sm font-semibold text-ink outline-none focus:border-brand focus:ring-1 focus:ring-brand"
          />
          <button
            type="button"
            className="h-8 w-8 rounded-full border border-line text-lg leading-none"
            aria-label="Increase quantity"
            onClick={() => setQuantity(qty + 1)}
          >
            +
          </button>
        </div>
      </div>
      {added ? (
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            className="min-h-10 rounded-lg border border-red-200 bg-white px-4 py-2 text-sm font-medium text-red-600 hover:bg-red-50"
            onClick={remove}
          >
            Remove
          </button>
          <button
            type="button"
            className="min-h-10 flex-1 rounded-lg border border-emerald-600 bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
            onClick={() => void add()}
            disabled={adding}
          >
            Added
          </button>
        </div>
      ) : (
        <PrimaryButton
          type="button"
          className="mt-3 w-full"
          disabled={adding}
          onClick={() => void add()}
        >
          {adding ? "Adding…" : "Add to cart"}
        </PrimaryButton>
      )}
    </article>
  );
}
