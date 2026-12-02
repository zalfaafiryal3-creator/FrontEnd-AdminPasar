import type { SupabaseClient } from "@supabase/supabase-js";
import { resolveStoreImageUrl } from "./server-store-validation";

export type StoreReviewMetric = {
  rating: number;
  reviewCount: number;
};

type DbCategory = { id: number; name: string };
type DbProduct = {
  id: number;
  storeId: number;
  name: string;
  price: number;
  description: string;
  photoUrl: string | null;
};

export type DbStoreRow = {
  id: number;
  slug: string;
  name: string;
  ownerName: string;
  categoryId: number;
  zone: string;
  status: string;
  openTime: string | null;
  closeTime: string | null;
  establishedYear: number | null;
  phone: string;
  email: string;
  description: string;
  bannerUrl: string | null;
  logoUrl: string | null;
  sellerId: number | null;
  category?: DbCategory | DbCategory[] | null;
};

export async function getStoreReviewMetrics(
  supabase: SupabaseClient,
  storeIds: number[],
): Promise<Map<number, StoreReviewMetric>> {
  const ids = [...new Set(storeIds)];
  const map = new Map<number, StoreReviewMetric>();
  if (ids.length === 0) return map;

  const { data, error } = await supabase
    .from("Review")
    .select("store_id, rating")
    .in("store_id", ids)
    .eq("type", "store")
    .eq("is_public", true)
    .eq("is_deleted", false)
    .gte("rating", 1)
    .lte("rating", 5);

  if (error || !data) return map;

  const totals = new Map<number, { sum: number; count: number }>();
  for (const row of data) {
    if (typeof row.store_id !== "number") continue;
    const prev = totals.get(row.store_id) ?? { sum: 0, count: 0 };
    prev.sum += Number(row.rating) || 0;
    prev.count += 1;
    totals.set(row.store_id, prev);
  }

  for (const [storeId, { sum, count }] of totals.entries()) {
    map.set(storeId, {
      rating: count > 0 ? sum / count : 0,
      reviewCount: count,
    });
  }
  return map;
}

export async function getStoreProductsMap(
  supabase: SupabaseClient,
  storeIds: number[],
): Promise<Map<number, Omit<DbProduct, "storeId">[]>> {
  const ids = [...new Set(storeIds)];
  const productMap = new Map<number, Omit<DbProduct, "storeId">[]>();
  if (ids.length === 0) return productMap;

  const { data, error } = await supabase
    .from("Product")
    .select("id, storeId, name, price, description, photoUrl")
    .in("storeId", ids)
    .order("id", { ascending: true });

  if (error || !data) return productMap;

  for (const row of data) {
    if (typeof row.storeId !== "number") continue;
    const list = productMap.get(row.storeId) ?? [];
    list.push({
      id: row.id,
      name: row.name,
      price: row.price,
      description: row.description,
      photoUrl: row.photoUrl,
    });
    productMap.set(row.storeId, list);
  }
  return productMap;
}

function unwrapCategory(cat: DbStoreRow["category"]): DbCategory {
  if (Array.isArray(cat)) {
    return cat[0] ?? { id: 0, name: "" };
  }
  return cat ?? { id: 0, name: "" };
}

export function toStoreDto(
  s: DbStoreRow,
  options: {
    reviewMetric?: StoreReviewMetric;
    productCount?: number;
    products?: Omit<DbProduct, "storeId">[];
  } = {},
) {
  const category = unwrapCategory(s.category);
  const { reviewMetric, productCount, products } = options;

  return {
    id: s.id,
    slug: s.slug,
    name: s.name,
    owner: s.ownerName,
    category: category.name,
    categoryId: category.id || s.categoryId,
    zone: s.zone,
    status: s.status,
    openTime: s.openTime,
    closeTime: s.closeTime,
    operatingHours:
      s.openTime !== null && s.closeTime !== null
        ? `${s.openTime} - ${s.closeTime}`
        : null,
    establishedYear: s.establishedYear,
    phone: s.phone,
    email: s.email,
    description: s.description,
    bannerUrl: resolveStoreImageUrl(s.bannerUrl),
    logoUrl: resolveStoreImageUrl(s.logoUrl),
    sellerId: s.sellerId,
    rating: reviewMetric?.rating ?? 0,
    reviewCount: reviewMetric?.reviewCount ?? 0,
    productCount: products ? products.length : productCount ?? 0,
    ...(products ? { products } : {}),
  };
}

export async function toStoreDtos(
  supabase: SupabaseClient,
  stores: DbStoreRow[],
) {
  const ids = stores.map((store) => store.id);
  const [metrics, productMap] = await Promise.all([
    getStoreReviewMetrics(supabase, ids),
    getStoreProductsMap(supabase, ids),
  ]);

  return stores.map((store) => {
    const products = productMap.get(store.id) ?? [];
    return toStoreDto(store, {
      reviewMetric: metrics.get(store.id),
      productCount: products.length,
      products,
    });
  });
}

export async function fetchStoreDetailDto(
  supabase: SupabaseClient,
  store: DbStoreRow,
) {
  const [{ data: productRows }, metrics] = await Promise.all([
    supabase
      .from("Product")
      .select("id, name, price, description, photoUrl")
      .eq("storeId", store.id)
      .order("id", { ascending: true }),
    getStoreReviewMetrics(supabase, [store.id]),
  ]);

  return toStoreDto(store, {
    reviewMetric: metrics.get(store.id),
    products: (productRows ?? []).map((p) => ({
      id: p.id,
      name: p.name,
      price: p.price,
      description: p.description,
      photoUrl: p.photoUrl,
    })),
  });
}

export async function uniqueSlug(
  supabase: SupabaseClient,
  base: string,
): Promise<string> {
  let slug = base;
  let n = 2;

  for (;;) {
    const { data } = await supabase
      .from("Store")
      .select("id")
      .eq("slug", slug)
      .maybeSingle();
    if (!data) return slug;
    slug = `${base}-${n++}`;
  }
}
