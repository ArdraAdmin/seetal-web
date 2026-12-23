"use client";

import Link from "next/link";
import {
  FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  getCompanies,
  uploadProductArtwork,
  uploadProductImage,
  type CompanyRecord,
} from "@/lib/api";
import type { CategoryGroup } from "@/lib/categories";
import { shmpCategoryGroups } from "@/lib/shmp-category-groups";
import { useAuth } from "@/components/AuthProvider";
import { portalFieldVisible } from "@/lib/custom-users";
import { shmpActionOn } from "@/lib/shmp-permissions";
import { salesMoney } from "@/lib/sales";
import { resolveSalesCompanyByKey } from "@/lib/sales-selected-company";
import {
  baseItemCodeOf,
  isFreshShmpInventory,
  rememberOwnShmpInventoryId,
  shmpCategories,
  shmpCreateInventory,
  shmpCreateMyProduct,
  shmpDeleteInventory,
  shmpDeleteMyProduct,
  shmpInventory,
  shmpMyProducts,
  shmpStores,
  type ShmpInventoryProduct,
  type ShmpStore,
} from "@/lib/shmp-api";
import { ProductArtworkField } from "@/components/ProductArtwork";
import { ProductImageField, ProductThumb } from "@/components/ProductImage";
import { useToast } from "@/components/Toast";
import {
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
  TextField,
} from "@/components/ui";
import {
  catalogueRequestIsCurrent,
  shmpCatalogueParams,
} from "./catalogue-load";
import {
  ProductFields,
  blankForm,
  buildPayload,
  companyNameOf,
  type ProductFormState,
  EMPTY_FORM,
} from "./product-form";

export default function ShmpInventoryPage() {
  return <ShmpCatalogueScreen catalogue="inventory" />;
}

export function ShmpCatalogueScreen({
  catalogue,
}: {
  catalogue: "inventory" | "my-products";
}) {
  const mine = catalogue === "my-products";
  const basePath = mine ? "/shmp/my-products" : "/shmp/inventory";
  const { toast } = useToast();
  const { user } = useAuth();
  const showPrice = portalFieldVisible(user?.customAccess, "shmp", "inventory", "selling-price");
  const showQty = portalFieldVisible(user?.customAccess, "shmp", "inventory", "quantity");
  const accessModule = mine ? "my-products" : "inventory";
  const canCreate = shmpActionOn(user?.customAccess, accessModule, "create");
  const canUpdate = shmpActionOn(user?.customAccess, accessModule, "update");
  const canDelete = shmpActionOn(user?.customAccess, accessModule, "delete");
  const [products, setProducts] = useState<ShmpInventoryProduct[]>([]);
  const [stores, setStores] = useState<ShmpStore[]>([]);
  const [companies, setCompanies] = useState<CompanyRecord[]>([]);
  const [groups, setGroups] = useState<CategoryGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingCategories, setLoadingCategories] = useState(true);
  const [loadingCompanies, setLoadingCompanies] = useState(true);
  const [companiesLoaded, setCompaniesLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const catalogueRequest = useRef<AbortController | null>(null);
  const catalogueRequestId = useRef(0);
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [addForm, setAddForm] = useState<ProductFormState>(EMPTY_FORM);
  const [creating, setCreating] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [pendingImages, setPendingImages] = useState<File[]>([]);
  const [pendingArtwork, setPendingArtwork] = useState<File[]>([]);

  const loadMeta = useCallback(async () => {
    setLoadingCategories(true);
    setLoadingCompanies(true);
    try {
      const [cats, comps, storeList] = await Promise.all([
        shmpCategories().catch(() => []),
        getCompanies().catch(() => [] as CompanyRecord[]),
        shmpStores().catch(() => [] as ShmpStore[]),
      ]);
      setGroups(shmpCategoryGroups(Array.isArray(cats) ? cats : []));
      setCompanies(Array.isArray(comps) ? comps : []);
      setStores(Array.isArray(storeList) ? storeList : []);
    } finally {
      setLoadingCategories(false);
      setLoadingCompanies(false);
      setCompaniesLoaded(true);
    }
  }, []);

  const shmpCompanyId = resolveSalesCompanyByKey("shmp", companies)?.id || "";
  const visibleProducts = useMemo(
    () =>
      mine
        ? products
        : products.filter((product) => isFreshShmpInventory(product)),
    [mine, products],
  );

  const load = useCallback(async (search = query) => {
    if (!shmpCompanyId) return;
    catalogueRequest.current?.abort();
    const controller = new AbortController();
    catalogueRequest.current = controller;
    const requestId = ++catalogueRequestId.current;
    setLoading(true);
    setError(null);
    try {
      const list = await (mine ? shmpMyProducts : shmpInventory)(
        shmpCatalogueParams(search, shmpCompanyId),
        controller.signal,
      );
      if (
        !catalogueRequestIsCurrent(
          requestId,
          catalogueRequestId.current,
          controller.signal.aborted,
        )
      ) {
        return;
      }
      setProducts(Array.isArray(list) ? list : []);
    } catch (e) {
      if (
        !catalogueRequestIsCurrent(
          requestId,
          catalogueRequestId.current,
          controller.signal.aborted,
        )
      ) {
        return;
      }
      setError(e instanceof Error ? e.message : "Failed to load inventory");
    } finally {
      if (
        catalogueRequestIsCurrent(
          requestId,
          catalogueRequestId.current,
          controller.signal.aborted,
        )
      ) {
        setLoading(false);
      }
    }
  }, [mine, query, shmpCompanyId]);

  useEffect(() => {
    void loadMeta();
  }, [loadMeta]);

  useEffect(() => {
    if (!companiesLoaded) return;
    if (!shmpCompanyId) {
      setLoading(false);
      setProducts([]);
      setError("SHMP company was not found.");
      return;
    }
    void load("");
    return () => {
      catalogueRequest.current?.abort();
    };
    // Initial catalogue fetch only; later searches use load() directly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companiesLoaded, shmpCompanyId]);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    const payload = buildPayload(addForm, groups, {
      requireSellingPriceUnit: showPrice,
      companyId: shmpCompanyId,
    });
    if (!payload.ok) {
      toast(payload.error, "info");
      return;
    }
    setCreating(true);
    try {
      const created = await (mine ? shmpCreateMyProduct : shmpCreateInventory)(
        payload.data,
      );
      if (!mine && created?._id) rememberOwnShmpInventoryId(created._id);
      if (pendingImages.length > 0 && created?._id) {
        try {
          let savedPath: string | string[] | undefined;
          for (const file of pendingImages) {
            const saved = await uploadProductImage(created._id, file, file.name, {
              accessModule: "inventory",
            });
            savedPath = saved.imagePath;
          }
          if (savedPath !== undefined) created.imagePath = savedPath;
        } catch (imageError) {
          toast(
            imageError instanceof Error
              ? `Product saved, but the image upload failed: ${imageError.message}`
              : "Product saved, but the image upload failed",
            "error",
          );
        }
      }
      if (pendingArtwork.length > 0 && created?._id) {
        try {
          let savedArtwork = created.artwork;
          for (const file of pendingArtwork) {
            const saved = await uploadProductArtwork(created._id, file);
            savedArtwork = saved.artwork;
          }
          created.artwork = savedArtwork;
        } catch (artworkError) {
          toast(
            artworkError instanceof Error
              ? `Product saved, but the artwork upload failed: ${artworkError.message}`
              : "Product saved, but the artwork upload failed",
            "error",
          );
        }
      }
      toast("Product created", "success");
      setPendingImages([]);
      setPendingArtwork([]);
      setAddForm(blankForm(shmpCompanyId));
      setAdding(false);
      await load();
      if (created?._id) {
        setProducts((prev) =>
          prev.some((item) => item._id === created._id)
            ? prev
            : [created, ...prev],
        );
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : "Create failed", "error");
    } finally {
      setCreating(false);
    }
  }

  async function onDelete(product: ShmpInventoryProduct) {
    if (!confirm(`Delete ${product.itemName || product.itemRef || "product"}?`)) {
      return;
    }
    setDeletingId(product._id);
    try {
      await (mine ? shmpDeleteMyProduct : shmpDeleteInventory)(product._id);
      toast("Product deleted", "success");
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Delete failed", "error");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div>
      <PageHeader
        title={mine ? "My Products" : "Inventory"}
        subtitle={
          mine
            ? "A separate catalogue from Inventory. Salesmen see every product here when they place an SHMP order."
            : "Blank SHMP catalogue. Add production products, then choose which stores they are visible in."
        }
        actions={
          <div className="flex flex-wrap gap-2">
            {canCreate ? (
              <SecondaryButton
                type="button"
                onClick={() => {
                  setAdding((open) => {
                    setPendingImages([]);
                    setPendingArtwork([]);
                    if (!open) setAddForm(blankForm(shmpCompanyId));
                    return !open;
                  });
                }}
              >
                {adding ? "Close add" : "Add product"}
              </SecondaryButton>
            ) : null}
            <SecondaryButton
              type="button"
              disabled={loading || !companiesLoaded}
              onClick={() => void load()}
            >
              Refresh
            </SecondaryButton>
          </div>
        }
      />

      {adding ? (
        <Card className="mb-5">
          <p className="mb-3 text-sm font-semibold text-ink">Add product</p>
          <form onSubmit={onCreate} className="space-y-4">
            <ProductFields
              form={addForm}
              setForm={setAddForm}
              groups={groups}
              companies={companies}
              stores={stores}
              loadingCategories={loadingCategories}
              loadingCompanies={loadingCompanies}
            />
            <ProductImageField
              itemName={addForm.itemName}
              onPendingFiles={setPendingImages}
            />
            <ProductArtworkField onPendingFiles={setPendingArtwork} />
            <div className="flex flex-wrap gap-2">
              <PrimaryButton type="submit" disabled={creating}>
                {creating ? "Creating…" : "Create product"}
              </PrimaryButton>
              <SecondaryButton
                type="button"
                disabled={creating}
                onClick={() => {
                  setAddForm(blankForm(shmpCompanyId));
                  setPendingImages([]);
                  setPendingArtwork([]);
                  setAdding(false);
                }}
              >
                Cancel
              </SecondaryButton>
            </div>
          </form>
        </Card>
      ) : null}

      <Card className="mb-5">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-0 w-full flex-1 sm:min-w-[220px]">
            <TextField
              label="Search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Item name, ref, or item code"
              onKeyDown={(e) => {
                if (e.key === "Enter") void load();
              }}
            />
          </div>
          <PrimaryButton
            type="button"
            disabled={!companiesLoaded}
            onClick={() => void load()}
          >
            Search
          </PrimaryButton>
        </div>
      </Card>

      {!companiesLoaded || loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState
          message={error}
          onRetry={() => {
            if (!shmpCompanyId) {
              setLoading(true);
              setError(null);
              setCompaniesLoaded(false);
              void loadMeta();
              return;
            }
            void load();
          }}
        />
      ) : visibleProducts.length === 0 ? (
        <EmptyState
          title="No products yet"
          description={
            mine
              ? "Add a product to start this catalogue. It stays separate from Inventory."
              : "SHMP starts with a blank catalogue. Add a product to begin."
          }
        />
      ) : (
        <div className="space-y-3">
          {visibleProducts.map((product) => {
            const profiles = product.storeProfileList || [];
            const visibleStoreCount = profiles.filter(
              (row) => row.isDisplayed !== false,
            ).length;
            const baseCode = baseItemCodeOf(product);
            return (
              <Card
                key={product._id}
                className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <ProductThumb
                    imagePath={product.imagePath}
                    name={product.itemName || "Product"}
                  />
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900">
                    {product.itemName || "Unnamed"}
                  </p>
                  <p className="text-sm text-slate-500">
                    Ref: {product.itemRef || "—"}
                    {baseCode ? ` · Code: ${baseCode}` : ""} ·{" "}
                    {product.unit || "—"}
                    {showPrice
                      ? ` · ${salesMoney(Number(product.sellingPrice) || 0)}${
                          product.sellingPriceUnit
                            ? ` · ${product.sellingPriceUnit}`
                            : ""
                        }`
                      : ""}
                    {companyNameOf(product)
                      ? ` · ${companyNameOf(product)}`
                      : ""}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {showQty
                      ? `Qty: ${product.inQty?.amountInCartons ?? 0} CTN / ${product.inQty?.amountInUnits ?? 0} units`
                      : ""}
                    {product.isDisplay === false ? " · Hidden" : ""}
                    {mine
                      ? visibleStoreCount
                        ? ` · Store price in ${visibleStoreCount} store${visibleStoreCount === 1 ? "" : "s"} · Shown on every SHMP order`
                        : " · Shown on every SHMP order"
                      : visibleStoreCount
                        ? ` · Visible in ${visibleStoreCount} store${visibleStoreCount === 1 ? "" : "s"}`
                        : " · Not visible in any store"}
                  </p>
                </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link
                    href={`${basePath}/${product._id}`}
                    className="inline-flex min-h-10 items-center rounded-lg border border-line bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-[#f7f5f0]"
                  >
                    View
                  </Link>
                  {canUpdate ? (
                    <Link
                      href={`${basePath}/${product._id}?edit=1`}
                      className="inline-flex min-h-10 items-center rounded-lg border border-line bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-[#f7f5f0]"
                    >
                      Edit
                    </Link>
                  ) : null}
                  {canDelete ? (
                    <SecondaryButton
                      type="button"
                      className="border-red-200 text-red-700"
                      disabled={deletingId === product._id}
                      onClick={() => void onDelete(product)}
                    >
                      {deletingId === product._id ? "Deleting…" : "Delete"}
                    </SecondaryButton>
                  ) : null}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
