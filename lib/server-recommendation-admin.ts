import { getSupabaseServerClient } from "./supabase-server";
import { cleanString } from "./server-auth";
import { PUBLIC_STORE_STATUSES } from "./server-recommendations";

export type RecommendationSection = "curated" | "featured";

export const MAX_RECOMMENDED_STORE_SLOTS = 10;
export const SCHEMA_MIGRATION_HINT =
  "Tabel rekomendasi belum tersedia di Supabase. Jalankan file supabase_recommendations_migration.sql di Supabase SQL Editor terlebih dahulu.";

type StoreRow = {
  id: number;
  slug: string;
  name: string;
  ownerName: string;
  categoryId: number;
  zone: string;
  status: string;
  openTime: string | null;
  closeTime: string | null;
  description: string;
  bannerUrl: string | null;
  logoUrl: string | null;
};

type CategoryRow = {
  id: number;
  name: string;
};

type ProductRow = {
  id: number;
  storeId: number;
  name: string;
  price: number;
  description: string;
  photoUrl: string | null;
};

type ReviewRow = {
  store_id: number | null;
  rating: number | null;
  overall_rating: number | null;
};

type RecommendedStoreRow = {
  id: number;
  storeId: number;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

type RecommendedProductRow = {
  id: number;
  productId: number;
  section: RecommendationSection;
  badgeLabel: string;
  shortDescription: string;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type AdminRecommendedStoreDto = {
  id: number;
  storeId: number;
  storeName: string;
  storeSlug: string;
  zone: string;
  categoryName: string;
  storeStatus: string;
  photoUrl: string | null;
  rating: number;
  reviewCount: number;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type AdminRecommendedProductDto = {
  id: number;
  productId: number;
  section: RecommendationSection;
  productName: string;
  storeId: number;
  storeName: string;
  categoryName: string;
  price: number;
  photoUrl: string | null;
  badgeLabel: string;
  shortDescription: string;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type RecommendationStoreOption = {
  id: number;
  name: string;
  slug: string;
  zone: string;
  categoryName: string;
  status: string;
  photoUrl: string | null;
};

export type RecommendationProductOption = {
  id: number;
  name: string;
  storeId: number;
  storeName: string;
  categoryName: string;
  price: number;
  description: string;
  photoUrl: string | null;
};

export function isMissingRecommendationSchemaError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const record = error as { code?: unknown; message?: unknown };
  const code = typeof record.code === "string" ? record.code : "";
  const message = typeof record.message === "string" ? record.message : "";
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    /does not exist/i.test(message) ||
    /could not find the table/i.test(message) ||
    /schema cache/i.test(message)
  );
}

async function fetchStoreCatalogMaps() {
  const supabase = getSupabaseServerClient();
  const [storesRes, categoriesRes, productsRes, reviewsRes] = await Promise.all([
    supabase
      .from("Store")
      .select(
        "id, slug, name, ownerName, categoryId, zone, status, openTime, closeTime, description, bannerUrl, logoUrl",
      )
      .order("name", { ascending: true }),
    supabase.from("Category").select("id, name"),
    supabase
      .from("Product")
      .select("id, storeId, name, price, description, photoUrl")
      .order("name", { ascending: true }),
    supabase
      .from("Review")
      .select("store_id, rating, overall_rating")
      .eq("type", "store")
      .eq("is_public", true)
      .eq("is_deleted", false),
  ]);

  if (storesRes.error) throw new Error(storesRes.error.message);
  if (categoriesRes.error) throw new Error(categoriesRes.error.message);
  if (productsRes.error) throw new Error(productsRes.error.message);
  if (reviewsRes.error) throw new Error(reviewsRes.error.message);

  const categoryById = new Map<number, string>();
  for (const row of (categoriesRes.data ?? []) as CategoryRow[]) {
    categoryById.set(row.id, row.name);
  }

  const storeById = new Map<number, StoreRow>();
  for (const row of (storesRes.data ?? []) as StoreRow[]) {
    storeById.set(row.id, row);
  }

  const productById = new Map<number, ProductRow>();
  const productCountByStore = new Map<number, number>();
  for (const row of (productsRes.data ?? []) as ProductRow[]) {
    productById.set(row.id, row);
    productCountByStore.set(
      row.storeId,
      (productCountByStore.get(row.storeId) ?? 0) + 1,
    );
  }

  const reviewAccumulator = new Map<number, { sum: number; count: number }>();
  for (const row of (reviewsRes.data ?? []) as ReviewRow[]) {
    if (!row.store_id) continue;
    const score = row.overall_rating ?? row.rating;
    if (typeof score !== "number" || Number.isNaN(score)) continue;
    const current = reviewAccumulator.get(row.store_id) ?? { sum: 0, count: 0 };
    reviewAccumulator.set(row.store_id, {
      sum: current.sum + score,
      count: current.count + 1,
    });
  }

  const ratingByStore = new Map<number, { rating: number; reviewCount: number }>();
  for (const [storeId, acc] of reviewAccumulator.entries()) {
    ratingByStore.set(storeId, {
      rating: Number((acc.sum / acc.count).toFixed(1)),
      reviewCount: acc.count,
    });
  }

  return {
    stores: (storesRes.data ?? []) as StoreRow[],
    products: (productsRes.data ?? []) as ProductRow[],
    categoryById,
    storeById,
    productById,
    productCountByStore,
    ratingByStore,
  };
}

export async function getAdminRecommendationsPayload() {
  const supabase = getSupabaseServerClient();
  const [catalog, recStoresRes, recProductsRes] = await Promise.all([
    fetchStoreCatalogMaps(),
    supabase
      .from("RecommendedStore")
      .select("id, storeId, sortOrder, isActive, createdAt, updatedAt")
      .order("sortOrder", { ascending: true })
      .order("id", { ascending: true }),
    supabase
      .from("RecommendedProduct")
      .select(
        "id, productId, section, badgeLabel, shortDescription, sortOrder, isActive, createdAt, updatedAt",
      )
      .order("sortOrder", { ascending: true })
      .order("id", { ascending: true }),
  ]);

  const missingSchema =
    isMissingRecommendationSchemaError(recStoresRes.error) ||
    isMissingRecommendationSchemaError(recProductsRes.error);

  if (!missingSchema) {
    if (recStoresRes.error) throw new Error(recStoresRes.error.message);
    if (recProductsRes.error) throw new Error(recProductsRes.error.message);
  }

  const recommendedStores: AdminRecommendedStoreDto[] = missingSchema
    ? []
    : ((recStoresRes.data ?? []) as RecommendedStoreRow[]).flatMap((item) => {
        const store = catalog.storeById.get(item.storeId);
        if (!store) return [];
        const metric = catalog.ratingByStore.get(store.id);
        return [
          {
            id: item.id,
            storeId: item.storeId,
            storeName: store.name,
            storeSlug: store.slug,
            zone: store.zone || "Lokasi belum diatur",
            categoryName: catalog.categoryById.get(store.categoryId) ?? "Lainnya",
            storeStatus: store.status,
            photoUrl: store.logoUrl || store.bannerUrl || null,
            rating: metric?.rating ?? 0,
            reviewCount: metric?.reviewCount ?? 0,
            sortOrder: item.sortOrder,
            isActive: item.isActive,
            createdAt: item.createdAt,
            updatedAt: item.updatedAt,
          },
        ];
      });

  const recommendedProducts: AdminRecommendedProductDto[] = missingSchema
    ? []
    : ((recProductsRes.data ?? []) as RecommendedProductRow[]).flatMap((item) => {
        const product = catalog.productById.get(item.productId);
        if (!product) return [];
        const store = catalog.storeById.get(product.storeId);
        if (!store) return [];
        return [
          {
            id: item.id,
            productId: item.productId,
            section: item.section,
            productName: product.name,
            storeId: store.id,
            storeName: store.name,
            categoryName: catalog.categoryById.get(store.categoryId) ?? "Lainnya",
            price: product.price,
            photoUrl: product.photoUrl || store.logoUrl || null,
            badgeLabel: item.badgeLabel,
            shortDescription: item.shortDescription || product.description,
            sortOrder: item.sortOrder,
            isActive: item.isActive,
            createdAt: item.createdAt,
            updatedAt: item.updatedAt,
          },
        ];
      });

  const storeOptions: RecommendationStoreOption[] = catalog.stores.map((store) => ({
    id: store.id,
    name: store.name,
    slug: store.slug,
    zone: store.zone || "Lokasi belum diatur",
    categoryName: catalog.categoryById.get(store.categoryId) ?? "Lainnya",
    status: store.status,
    photoUrl: store.logoUrl || store.bannerUrl || null,
  }));

  const productOptions: RecommendationProductOption[] = catalog.products.flatMap(
    (product) => {
      const store = catalog.storeById.get(product.storeId);
      if (!store) return [];
      return [
        {
          id: product.id,
          name: product.name,
          storeId: store.id,
          storeName: store.name,
          categoryName: catalog.categoryById.get(store.categoryId) ?? "Lainnya",
          price: product.price,
          description: product.description,
          photoUrl: product.photoUrl || store.logoUrl || null,
        },
      ];
    },
  );

  return {
    tableReady: !missingSchema,
    warning: missingSchema ? SCHEMA_MIGRATION_HINT : null,
    recommendedStores,
    curatedProducts: recommendedProducts.filter((item) => item.section === "curated"),
    featuredProducts: recommendedProducts.filter((item) => item.section === "featured"),
    storeOptions,
    productOptions,
    maxStoreSlots: MAX_RECOMMENDED_STORE_SLOTS,
  };
}

export async function getNextRecommendationSortOrder(
  table: "RecommendedStore" | "RecommendedProduct",
  section?: RecommendationSection,
): Promise<number> {
  const supabase = getSupabaseServerClient();
  let query = supabase
    .from(table)
    .select("sortOrder")
    .order("sortOrder", { ascending: false })
    .limit(1);

  if (table === "RecommendedProduct" && section) {
    query = query.eq("section", section);
  }

  const { data, error } = await query;
  if (error) {
    if (isMissingRecommendationSchemaError(error)) {
      throw new Error(SCHEMA_MIGRATION_HINT);
    }
    throw new Error(error.message);
  }

  const maxSort = (data?.[0] as { sortOrder?: number } | undefined)?.sortOrder ?? 0;
  return maxSort + 1;
}

export async function reorderRecommendationRow(options: {
  table: "RecommendedStore" | "RecommendedProduct";
  id: number;
  direction: "up" | "down";
  section?: RecommendationSection;
}): Promise<boolean> {
  const supabase = getSupabaseServerClient();
  let query = supabase
    .from(options.table)
    .select("id, sortOrder")
    .order("sortOrder", { ascending: true })
    .order("id", { ascending: true });

  if (options.table === "RecommendedProduct" && options.section) {
    query = query.eq("section", options.section);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);

  const rows = (data ?? []) as Array<{ id: number; sortOrder: number }>;
  const currentIndex = rows.findIndex((row) => row.id === options.id);
  if (currentIndex < 0) return false;

  const swapIndex =
    options.direction === "up" ? currentIndex - 1 : currentIndex + 1;
  if (swapIndex < 0 || swapIndex >= rows.length) {
    return true;
  }

  const reordered = [...rows];
  const [moved] = reordered.splice(currentIndex, 1);
  reordered.splice(swapIndex, 0, moved);

  const nowIso = new Date().toISOString();
  await Promise.all(
    reordered.map((row, index) =>
      supabase
        .from(options.table)
        .update({ sortOrder: index + 1, updatedAt: nowIso })
        .eq("id", row.id),
    ),
  );

  return true;
}

export async function listPublicRecommendedStores() {
  const supabase = getSupabaseServerClient();
  const { data: recRows, error } = await supabase
    .from("RecommendedStore")
    .select("id, storeId, sortOrder, isActive")
    .eq("isActive", true)
    .order("sortOrder", { ascending: true })
    .order("id", { ascending: true });

  if (error) {
    if (isMissingRecommendationSchemaError(error)) {
      return { fromManagedTable: false as const, stores: [] };
    }
    throw new Error(error.message);
  }

  const catalog = await fetchStoreCatalogMaps();
  const stores = ((recRows ?? []) as Array<{
    id: number;
    storeId: number;
    sortOrder: number;
  }>).flatMap((rec) => {
    const store = catalog.storeById.get(rec.storeId);
    if (!store) return [];
    const metric = catalog.ratingByStore.get(store.id);
    return [
      {
        id: store.id,
        recommendationId: rec.id,
        slug: store.slug,
        name: store.name,
        category: catalog.categoryById.get(store.categoryId) ?? "Lainnya",
        location: store.zone || "Pasar Oro-Oro Dowo",
        zone: store.zone || "Pasar Oro-Oro Dowo",
        status: store.status,
        rating: metric?.rating ?? 0,
        reviewCount: metric?.reviewCount ?? 0,
        productCount: catalog.productCountByStore.get(store.id) ?? 0,
        photoUrl: store.logoUrl || store.bannerUrl || null,
        openTime: store.openTime,
        closeTime: store.closeTime,
        description: store.description,
        sortOrder: rec.sortOrder,
      },
    ];
  });

  return { fromManagedTable: true as const, stores };
}

export async function listPublicCuratedProducts() {
  const supabase = getSupabaseServerClient();
  const { data: recRows, error } = await supabase
    .from("RecommendedProduct")
    .select(
      "id, productId, section, badgeLabel, shortDescription, sortOrder, isActive",
    )
    .eq("section", "curated")
    .eq("isActive", true)
    .order("sortOrder", { ascending: true })
    .order("id", { ascending: true });

  if (error) {
    if (isMissingRecommendationSchemaError(error)) {
      return { fromManagedTable: false as const, items: [] };
    }
    throw new Error(error.message);
  }

  const catalog = await fetchStoreCatalogMaps();
  const items = ((recRows ?? []) as RecommendedProductRow[]).flatMap((rec) => {
    const product = catalog.productById.get(rec.productId);
    if (!product) return [];
    const store = catalog.storeById.get(product.storeId);
    if (!store) return [];

    const metric = catalog.ratingByStore.get(store.id);
    const shortDescription = cleanString(rec.shortDescription) || product.description;
    const isAvailable = PUBLIC_STORE_STATUSES.includes(
      store.status as (typeof PUBLIC_STORE_STATUSES)[number],
    );

    return [
      {
        id: product.id,
        recommendationId: rec.id,
        productId: product.id,
        storeId: store.id,
        storeSlug: store.slug,
        name: product.name,
        storeName: store.name,
        storeStatus: store.status,
        category: catalog.categoryById.get(store.categoryId) ?? "Lainnya",
        badgeLabel: cleanString(rec.badgeLabel) || "PILIHAN PENGUNJUNG",
        shortDescription,
        description: shortDescription,
        price: product.price,
        photoUrl: product.photoUrl || store.logoUrl || null,
        rating: metric?.rating ?? null,
        storeRating: metric?.rating ?? 0,
        storeReviewCount: metric?.reviewCount ?? 0,
        isAvailable,
        sortOrder: rec.sortOrder,
      },
    ];
  });

  return { fromManagedTable: true as const, items };
}

export type PublicProductRecommendationDto = {
  id: number;
  recommendationId: number;
  storeId: number;
  name: string;
  storeName: string;
  storeSlug: string;
  categoryName: string;
  description: string;
  photoUrl: string | null;
  price: number;
  rating: number | null;
  reviewCount: number;
  storeRating: number;
  storeReviewCount: number;
  isAvailable: boolean;
  availabilityStatus: "catalog_listed" | "unavailable";
  inventoryTracked: false;
  salesCount: null;
  badgeLabel: string;
  sortOrder: number;
};

function toPublicFeaturedDto(options: {
  product: ProductRow;
  store: StoreRow;
  categoryName: string;
  metric?: { rating: number; reviewCount: number };
  recommendationId?: number;
  badgeLabel?: string;
  shortDescription?: string;
  sortOrder?: number;
}): PublicProductRecommendationDto {
  const { product, store, categoryName, metric } = options;
  const isAvailable = PUBLIC_STORE_STATUSES.includes(
    store.status as (typeof PUBLIC_STORE_STATUSES)[number],
  );
  const description =
    cleanString(options.shortDescription) || product.description || "";

  return {
    id: product.id,
    recommendationId: options.recommendationId ?? product.id,
    storeId: store.id,
    name: product.name,
    storeName: store.name,
    storeSlug: store.slug,
    categoryName,
    description,
    photoUrl: product.photoUrl || store.logoUrl || null,
    price: product.price,
    rating: null,
    reviewCount: 0,
    storeRating: metric?.rating ?? 0,
    storeReviewCount: metric?.reviewCount ?? 0,
    isAvailable,
    availabilityStatus: isAvailable ? "catalog_listed" : "unavailable",
    inventoryTracked: false,
    salesCount: null,
    badgeLabel: cleanString(options.badgeLabel) || "TERLARIS",
    sortOrder: options.sortOrder ?? product.id,
  };
}

export async function listPublicFallbackCuratedProducts() {
  const catalog = await fetchStoreCatalogMaps();
  const fallbackBadges = [
    "WAJIB COBA",
    "PRODUK LOKAL FAVORIT",
    "PILIHAN PENGUNJUNG",
  ];

  return catalog.products
    .filter((product) => {
      const store = catalog.storeById.get(product.storeId);
      return Boolean(
        store &&
          PUBLIC_STORE_STATUSES.includes(
            store.status as (typeof PUBLIC_STORE_STATUSES)[number],
          ),
      );
    })
    .slice(0, 3)
    .map((product, index) => {
      const store = catalog.storeById.get(product.storeId)!;
      const metric = catalog.ratingByStore.get(store.id);
      const isAvailable = PUBLIC_STORE_STATUSES.includes(
        store.status as (typeof PUBLIC_STORE_STATUSES)[number],
      );
      return {
        id: product.id,
        recommendationId: product.id,
        productId: product.id,
        storeId: store.id,
        storeSlug: store.slug,
        name: product.name,
        storeName: store.name,
        storeStatus: store.status,
        category: catalog.categoryById.get(store.categoryId) ?? "Lainnya",
        badgeLabel: fallbackBadges[index] ?? "PILIHAN PENGUNJUNG",
        shortDescription: product.description,
        description: product.description,
        price: product.price,
        photoUrl: product.photoUrl || store.logoUrl || null,
        rating: metric?.rating ?? null,
        storeRating: metric?.rating ?? 0,
        storeReviewCount: metric?.reviewCount ?? 0,
        isAvailable,
        sortOrder: index + 1,
      };
    });
}

function sortPublicFeaturedItems(
  items: PublicProductRecommendationDto[],
  sortParam: string,
  preserveCustomOrder: boolean,
) {
  return [...items].sort((a, b) => {
    if (sortParam === "highest_rating") {
      return (
        b.storeRating - a.storeRating ||
        b.storeReviewCount - a.storeReviewCount ||
        a.sortOrder - b.sortOrder
      );
    }
    if (sortParam === "lowest_price") {
      return a.price - b.price || a.sortOrder - b.sortOrder;
    }
    if (sortParam === "highest_price") {
      return b.price - a.price || a.sortOrder - b.sortOrder;
    }
    if (sortParam === "newest") {
      return b.id - a.id;
    }
    return preserveCustomOrder
      ? a.sortOrder - b.sortOrder || b.storeRating - a.storeRating
      : b.storeRating - a.storeRating || a.id - b.id;
  });
}

export async function listPublicFallbackFeaturedProducts(sortParam: string) {
  const catalog = await fetchStoreCatalogMaps();
  const mapped = catalog.products.flatMap((product) => {
    const store = catalog.storeById.get(product.storeId);
    if (
      !store ||
      !PUBLIC_STORE_STATUSES.includes(
        store.status as (typeof PUBLIC_STORE_STATUSES)[number],
      )
    ) {
      return [];
    }
    return [
      toPublicFeaturedDto({
        product,
        store,
        categoryName: catalog.categoryById.get(store.categoryId) ?? "Lainnya",
        metric: catalog.ratingByStore.get(store.id),
      }),
    ];
  });

  return sortPublicFeaturedItems(mapped, sortParam, false).slice(0, 20);
}

export async function listPublicFeaturedProducts(sortParam: string) {
  const supabase = getSupabaseServerClient();
  const { data: recRows, error } = await supabase
    .from("RecommendedProduct")
    .select(
      "id, productId, section, badgeLabel, shortDescription, sortOrder, isActive",
    )
    .eq("section", "featured")
    .eq("isActive", true)
    .order("sortOrder", { ascending: true })
    .order("id", { ascending: true });

  if (error) {
    if (isMissingRecommendationSchemaError(error)) {
      return { fromManagedTable: false as const, items: [] };
    }
    throw new Error(error.message);
  }

  const catalog = await fetchStoreCatalogMaps();
  const mapped = ((recRows ?? []) as RecommendedProductRow[]).flatMap((rec) => {
    const product = catalog.productById.get(rec.productId);
    if (!product) return [];
    const store = catalog.storeById.get(product.storeId);
    if (!store) return [];
    return [
      toPublicFeaturedDto({
        product,
        store,
        categoryName: catalog.categoryById.get(store.categoryId) ?? "Lainnya",
        metric: catalog.ratingByStore.get(store.id),
        recommendationId: rec.id,
        badgeLabel: rec.badgeLabel,
        shortDescription: rec.shortDescription,
        sortOrder: rec.sortOrder,
      }),
    ];
  });

  return {
    fromManagedTable: true as const,
    items: sortPublicFeaturedItems(mapped, sortParam, true),
  };
}
