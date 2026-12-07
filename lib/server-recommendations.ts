import type { SupabaseClient } from "@supabase/supabase-js";
import { resolveStoreImageUrl } from "./server-store-validation";
import {
  getStoreReviewMetrics,
  type StoreReviewMetric,
} from "./server-stores";

export const PUBLIC_STORE_STATUSES = ["buka", "tutup"] as const;

export const RECOMMENDED_STORE_NAMES = [
  "Bakso Goreng Bagoplek",
  "Lumpur Kentang 27",
  "Sego Liwet Bakar Kemangi",
  "Klepon-ku",
] as const;

type StoreRelation = {
  id: number;
  slug: string;
  name: string;
  categoryId: number;
  zone: string;
  status: string;
  bannerUrl: string | null;
  logoUrl: string | null;
  category?: { id: number; name: string } | { id: number; name: string }[] | null;
};

export type CatalogProductRow = {
  id: number;
  storeId: number;
  name: string;
  price: number;
  description: string;
  photoUrl: string | null;
  store: StoreRelation;
};

function unwrapCategoryName(cat: StoreRelation["category"]): string {
  if (Array.isArray(cat)) return cat[0]?.name ?? "";
  return cat?.name ?? "";
}

export async function listPublicCatalogProducts(
  supabase: SupabaseClient,
): Promise<{
  products: CatalogProductRow[];
  metrics: Map<number, StoreReviewMetric>;
}> {
  const { data: stores, error: storeError } = await supabase
    .from("Store")
    .select(
      "id, slug, name, categoryId, zone, status, bannerUrl, logoUrl, category:Category(id, name)",
    )
    .in("status", [...PUBLIC_STORE_STATUSES])
    .order("id", { ascending: true });

  if (storeError) {
    throw new Error(storeError.message);
  }

  const storeList = (stores ?? []) as unknown as StoreRelation[];
  if (storeList.length === 0) {
    return { products: [], metrics: new Map() };
  }

  const storeById = new Map(storeList.map((s) => [s.id, s]));
  const storeIds = storeList.map((s) => s.id);

  const [{ data: productRows, error: prodError }, metrics] = await Promise.all([
    supabase
      .from("Product")
      .select("id, storeId, name, price, description, photoUrl")
      .in("storeId", storeIds)
      .order("id", { ascending: false }),
    getStoreReviewMetrics(supabase, storeIds),
  ]);

  if (prodError) {
    throw new Error(prodError.message);
  }

  const products: CatalogProductRow[] = [];
  for (const row of productRows ?? []) {
    const store = storeById.get(row.storeId);
    if (!store) continue;
    products.push({
      id: row.id,
      storeId: row.storeId,
      name: row.name,
      price: row.price,
      description: row.description ?? "",
      photoUrl: row.photoUrl ?? null,
      store,
    });
  }

  return { products, metrics };
}

export function buildRecommendationProductDto(
  product: CatalogProductRow,
  storeMetric?: StoreReviewMetric,
) {
  const isAvailable = (PUBLIC_STORE_STATUSES as readonly string[]).includes(
    product.store.status,
  );
  const storeImage = resolveStoreImageUrl(
    product.photoUrl ?? product.store.bannerUrl ?? product.store.logoUrl,
  );

  return {
    id: product.id,
    name: product.name,
    photoUrl: storeImage,
    storeId: product.storeId,
    storeName: product.store.name,
    description: product.description,
    categoryId: product.store.categoryId,
    category: unwrapCategoryName(product.store.category),
    price: product.price,
    rating: null,
    reviewCount: 0,
    storeRating: storeMetric?.rating ?? 0,
    storeReviewCount: storeMetric?.reviewCount ?? 0,
    isAvailable,
    availabilityStatus: isAvailable ? "catalog_listed" : "unavailable",
    inventoryTracked: false,
    salesCount: null,
  };
}
