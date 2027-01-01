"use client";

import Link from "next/link";
import {
  FormEvent,
  Suspense,
  useCallback,
  useEffect,
  useState,
  type ReactNode,
  type SetStateAction,
} from "react";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  getCompanies,
  type CompanyRecord,
} from "@/lib/api";
import {
  ProductArtworkField,
  ProductArtworkGallery,
} from "@/components/ProductArtwork";
import { ProductImageField, ProductImageGallery } from "@/components/ProductImage";
import type { CategoryGroup } from "@/lib/categories";
import { shmpCategoryGroups } from "@/lib/shmp-category-groups";
import { useAuth } from "@/components/AuthProvider";
import { portalFieldVisible } from "@/lib/custom-users";
import { shmpActionOn } from "@/lib/shmp-permissions";
import { salesMoney } from "@/lib/sales";
import { resolveSalesCompanyByKey } from "@/lib/sales-selected-company";
import {
  baseItemCodeOf,
  shmpDeleteInventory,
  shmpDeleteMyProduct,
  shmpCategories,
  shmpInventoryProduct,
  shmpMyProduct,
  shmpPackagingMaps,
  shmpStores,
  shmpUpdateInventory,
  shmpUpdateMyProduct,
  type PackagingProductMap,
  type ShmpInventoryProduct,
  type ShmpStore,
} from "@/lib/shmp-api";
import { useToast } from "@/components/Toast";
import {
  Card,
  ErrorState,
  LoadingState,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
} from "@/components/ui";
import {
  ProductFields,
  buildPayload,
  companyNameOf,
  formFromProduct,
  matchCategory,
  storeIdOf,
  storeNameOf,
  type ProductFormState,
} from "../product-form";

function formatWhen(value?: string) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString();
}

function DetailField({
  label,
  value,
}: {
  label: string;
  value: ReactNode;
}) {
  const empty =
    value == null ||
    value === "" ||
    (typeof value === "number" && Number.isNaN(value));
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="mt-1 font-medium text-ink">{empty ? "—" : value}</dd>
    </div>
  );
}

export default function ShmpInventoryItemPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading product…" />}>
      <InventoryItemDetail />
    </Suspense>
  );
}

function InventoryItemDetail() {
  const params = useParams<{ id: string }>();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const mine = pathname.startsWith("/shmp/my-products");
  const listPath = mine ? "/shmp/my-products" : "/shmp/inventory";
  const { toast } = useToast();
  const { user } = useAuth();
  const showPrice = portalFieldVisible(user?.customAccess, "shmp", "inventory", "selling-price");
  const showQty = portalFieldVisible(user?.customAccess, "shmp", "inventory", "quantity");
  const accessModule = mine ? "my-products" : "inventory";
  const canUpdate = shmpActionOn(user?.customAccess, accessModule, "update");
  const canDelete = shmpActionOn(user?.customAccess, accessModule, "delete");
  const id = String(params?.id || "");

  const [product, setProduct] = useState<ShmpInventoryProduct | null>(null);
  const [packagingMaps, setPackagingMaps] = useState<PackagingProductMap[]>([]);
  const [groups, setGroups] = useState<CategoryGroup[]>([]);
  const [companies, setCompanies] = useState<CompanyRecord[]>([]);
  const [stores, setStores] = useState<ShmpStore[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingCategories, setLoadingCategories] = useState(true);
  const [loadingCompanies, setLoadingCompanies] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(searchParams.get("edit") === "1" && canUpdate);
  const [editForm, setEditForm] = useState<ProductFormState | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const [data, maps] = await Promise.all([
        (mine ? shmpMyProduct : shmpInventoryProduct)(id),
        shmpPackagingMaps(id).catch(() => [] as PackagingProductMap[]),
      ]);
      setProduct(data);
      setPackagingMaps(maps);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load product");
      setProduct(null);
    } finally {
      setLoading(false);
    }
  }, [id, mine]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    let cancelled = false;
    setLoadingCategories(true);
    setLoadingCompanies(true);
    void Promise.all([
      shmpCategories().catch(() => []),
      getCompanies().catch(() => [] as CompanyRecord[]),
      shmpStores().catch(() => [] as ShmpStore[]),
    ]).then(([cats, comps, storeList]) => {
      if (cancelled) return;
      setGroups(shmpCategoryGroups(Array.isArray(cats) ? cats : []));
      setCompanies(Array.isArray(comps) ? comps : []);
      setStores(Array.isArray(storeList) ? storeList : []);
      setLoadingCategories(false);
      setLoadingCompanies(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (product) setEditForm(formFromProduct(product, groups, packagingMaps));
  }, [product, groups, packagingMaps]);

  function startEdit() {
    if (!product) return;
    setEditForm(formFromProduct(product, groups, packagingMaps));
    setEditing(true);
  }

  async function onSave(e: FormEvent) {
    e.preventDefault();
    if (!editForm) return;
    const payload = buildPayload(editForm, groups, {
      requireSellingPriceUnit: showPrice,
      companyId: resolveSalesCompanyByKey("shmp", companies)?.id || "",
    });
    if (!payload.ok) {
      toast(payload.error, "info");
      return;
    }
    setSaving(true);
    try {
      const updated = await (mine ? shmpUpdateMyProduct : shmpUpdateInventory)(
        id,
        payload.data,
      );
      setProduct(updated);
      setEditing(false);
      toast("Product updated", "success");
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Update failed", "error");
    } finally {
      setSaving(false);
    }
  }

  async function onDelete() {
    if (!product) return;
    if (!confirm(`Delete ${product.itemName || product.itemRef || "product"}?`)) {
      return;
    }
    setDeleting(true);
    try {
      await (mine ? shmpDeleteMyProduct : shmpDeleteInventory)(product._id);
      toast("Product deleted", "success");
      router.push(listPath);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Delete failed", "error");
      setDeleting(false);
    }
  }

  const category = product ? matchCategory(product, groups) : null;
  const profiles = product?.storeProfileList || [];
  const baseCode = product ? baseItemCodeOf(product) : "";

  return (
    <div>
      <PageHeader
        title={product?.itemName || (mine ? "My product" : "Inventory item")}
        subtitle={
          product
            ? `Code ${product.itemRef || "—"} · full product details`
            : "Product details"
        }
        actions={
          <div className="flex flex-wrap gap-2">
            <Link
              href={listPath}
              className="inline-flex min-h-10 items-center rounded-lg border border-line bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-[#f7f5f0]"
            >
              {mine ? "Back to My Products" : "Back to inventory"}
            </Link>
            {product && !editing ? (
              <>
                {canUpdate ? (
                  <SecondaryButton type="button" onClick={startEdit}>
                    Edit
                  </SecondaryButton>
                ) : null}
                {canDelete ? (
                  <SecondaryButton
                    type="button"
                    className="border-red-200 text-red-700"
                    disabled={deleting}
                    onClick={() => void onDelete()}
                  >
                    {deleting ? "Deleting…" : "Delete"}
                  </SecondaryButton>
                ) : null}
              </>
            ) : null}
          </div>
        }
      />

      {loading ? (
        <LoadingState label="Loading product…" />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : !product ? (
        <ErrorState message="Product not found" />
      ) : editing && editForm && canUpdate ? (
        <Card>
          <form onSubmit={onSave} className="space-y-4">
            <ProductImageField
              itemName={editForm.itemName}
              imagePath={product.imagePath}
              productId={product._id}
              accessModule="inventory"
              onUploaded={(url) =>
                setProduct((current) =>
                  current ? { ...current, imagePath: url } : current,
                )
              }
            />
            <ProductArtworkField
              artwork={product.artwork}
              productId={product._id}
              onChange={(artwork) =>
                setProduct((current) =>
                  current ? { ...current, artwork } : current,
                )
              }
            />
            <ProductFields
              form={editForm}
              setForm={(next: SetStateAction<ProductFormState>) => {
                setEditForm((prev) => {
                  if (!prev) return prev;
                  return typeof next === "function" ? next(prev) : next;
                });
              }}
              groups={groups}
              companies={companies}
              stores={stores}
              loadingCategories={loadingCategories}
              loadingCompanies={loadingCompanies}
            />
            <div className="flex flex-wrap gap-2">
              <PrimaryButton type="submit" disabled={saving}>
                {saving ? "Saving…" : "Save changes"}
              </PrimaryButton>
              <SecondaryButton
                type="button"
                disabled={saving}
                onClick={() => setEditing(false)}
              >
                Cancel
              </SecondaryButton>
            </div>
          </form>
        </Card>
      ) : (
        <div className="space-y-4">
          <Card>
            <h2 className="mb-1 text-sm font-semibold text-ink">Product images</h2>
            <p className="mb-4 text-sm text-slate-500">
              All images for this product. Image 1 is the thumbnail. Open Edit
              to add, reorder, or remove images.
            </p>
            <ProductImageGallery
              name={product.itemName || "Product"}
              imagePath={product.imagePath}
            />
          </Card>
          <Card>
            <h2 className="mb-1 text-sm font-semibold text-ink">Artwork</h2>
            <p className="mb-4 text-sm text-slate-500">
              Design files for this product. These stay separate from the
              catalog photos. Open Edit to add or remove artwork.
            </p>
            <ProductArtworkGallery artwork={product.artwork} />
          </Card>
          <Card>
            <h2 className="mb-4 text-sm font-semibold text-ink">
              Product details
            </h2>
            <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <DetailField label="Item name" value={product.itemName} />
              <DetailField label="Item code" value={product.itemRef} />
              <DetailField label="Base item code" value={baseCode} />
              <DetailField
                label="Barcode"
                value={product.barCode || product.barcode}
              />
              <DetailField
                label="Category"
                value={category?.categoryName}
              />
              <DetailField
                label="Sub-category"
                value={category?.subCategoryName}
              />
              <DetailField
                label="Company"
                value={companyNameOf(product)}
              />
              <DetailField label="Unit" value={product.unit} />
              <DetailField
                label="Unit ratio"
                value={
                  product.unitRatioKind || product.unitRatioValue != null
                    ? `${product.unitRatioKind || "—"} · ${product.unitRatioValue ?? "—"}`
                    : "—"
                }
              />
              <DetailField
                label="Carton ratio"
                value={
                  product.cartonRatioKind || product.cartonRatioValue != null
                    ? `${product.cartonRatioKind || "—"} · ${product.cartonRatioValue ?? "—"}`
                    : "—"
                }
              />
              <DetailField
                label="Pieces per carton"
                value={product.ratio}
              />
              <DetailField
                label="Packaging per carton"
                value={
                  packagingMaps.length
                    ? packagingMaps
                        .map(
                          (row) =>
                            `${row.itemNumber} ${row.name} × ${row.quantity}`,
                        )
                        .join(", ")
                    : "None"
                }
              />
              {showPrice ? (
              <DetailField
                label="Base selling price"
                value={
                  product.sellingPriceUnit
                    ? `${salesMoney(Number(product.sellingPrice) || 0)} · ${product.sellingPriceUnit}`
                    : salesMoney(Number(product.sellingPrice) || 0)
                }
              />
              ) : null}
              {showQty ? (
              <DetailField
                label="Quantity (cartons)"
                value={product.inQty?.amountInCartons ?? 0}
              />
              ) : null}
              {showQty ? (
              <DetailField
                label="Quantity (units)"
                value={product.inQty?.amountInUnits ?? 0}
              />
              ) : null}
              <DetailField
                label="Display in catalog"
                value={product.isDisplay === false ? "Hidden" : "Visible"}
              />
              <DetailField label="Description" value={product.description} />
              <div className="sm:col-span-2 lg:col-span-3">
                <DetailField
                  label="Notes"
                  value={
                    product.notes ? (
                      <span className="whitespace-pre-wrap">{product.notes}</span>
                    ) : (
                      "—"
                    )
                  }
                />
              </div>
              <DetailField label="Dimensions" value={product.dimensions} />
              <DetailField label="Weight" value={product.weight} />
              <DetailField
                label="Created"
                value={formatWhen(product.createdAt)}
              />
              <DetailField
                label="Updated"
                value={formatWhen(product.updatedAt)}
              />
            </dl>
          </Card>

          <Card>
            <h2 className="mb-4 text-sm font-semibold text-ink">
              Store visibility
            </h2>
            {profiles.filter((row) => row.isDisplayed !== false).length === 0 ? (
              <p className="text-sm text-slate-500">
                Not visible in any store.
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {profiles
                  .filter((row) => row.isDisplayed !== false)
                  .map((row, index) => {
                    const price = Number(row.storePrice);
                    const base = Number(product.sellingPrice) || 0;
                    const usesBase =
                      !Number.isFinite(price) || price === base;
                    return (
                      <li
                        key={`${storeIdOf(row.store)}-${index}`}
                        className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
                      >
                        <div>
                          <p className="font-medium text-ink">
                            {storeNameOf(row.store) ||
                              storeIdOf(row.store) ||
                              "Store"}
                          </p>
                          <p className="text-sm text-slate-500">
                            Item code: {row.storeItemCode || "—"}
                          </p>
                        </div>
                        {showPrice ? (
                        <p className="text-right font-medium text-ink">
                          {salesMoney(usesBase ? base : price)}
                          {usesBase ? (
                            <span className="mt-0.5 block text-xs font-normal text-slate-500">
                              Base selling price
                            </span>
                          ) : null}
                        </p>
                        ) : null}
                      </li>
                    );
                  })}
              </ul>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
