import { NextResponse } from "next/server";
import { getSupabaseServerClient } from "../../../../lib/supabase-server";
import { jsonError } from "../../../../lib/server-auth";
import { listPublicRecommendedStores } from "../../../../lib/server-recommendation-admin";
import {
  PUBLIC_STORE_STATUSES,
  RECOMMENDED_STORE_NAMES,
} from "../../../../lib/server-recommendations";

export const runtime = "nodejs";

type FallbackStoreRow = {
  id: number;
  slug: string;
  name: string;
  categoryId: number;
  zone: string;
  status: string;
  openTime: string | null;
  closeTime: string | null;
  description: string;
  bannerUrl: string | null;
  logoUrl: string | null;
};

export async function GET() {
  try {
    const managed = await listPublicRecommendedStores();
    if (managed.fromManagedTable) {
      return NextResponse.json({
        success: true,
        data: managed.stores,
      });
    }

    const supabase = getSupabaseServerClient();
    const [storesRes, categoriesRes, productsRes, reviewsRes] = await Promise.all([
      supabase
        .from("Store")
        .select(
          "id, slug, name, categoryId, zone, status, openTime, closeTime, description, bannerUrl, logoUrl",
        )
        .in("status", [...PUBLIC_STORE_STATUSES])
        .order("id", { ascending: true }),
      supabase.from("Category").select("id, name"),
      supabase.from("Product").select("storeId"),
      supabase
        .from("Review")
        .select("store_id, rating, overall_rating")
        .eq("type", "store")
        .eq("is_public", true)
        .eq("is_deleted", false),
    ]);

    if (storesRes.error) return jsonError(storesRes.error.message, 500);
    if (categoriesRes.error) return jsonError(categoriesRes.error.message, 500);
    if (productsRes.error) return jsonError(productsRes.error.message, 500);
    if (reviewsRes.error) return jsonError(reviewsRes.error.message, 500);

    const categoryById = new Map<number, string>(
      ((categoriesRes.data ?? []) as Array<{ id: number; name: string }>).map(
        (item) => [item.id, item.name],
      ),
    );

    const productCountByStore = new Map<number, number>();
    for (const row of (productsRes.data ?? []) as Array<{ storeId: number }>) {
      productCountByStore.set(
        row.storeId,
        (productCountByStore.get(row.storeId) ?? 0) + 1,
      );
    }

    const reviewAccumulator = new Map<number, { sum: number; count: number }>();
    for (const row of (reviewsRes.data ?? []) as Array<{
      store_id: number | null;
      rating: number | null;
      overall_rating: number | null;
    }>) {
      if (!row.store_id) continue;
      const score = row.overall_rating ?? row.rating;
      if (typeof score !== "number" || Number.isNaN(score)) continue;
      const prev = reviewAccumulator.get(row.store_id) ?? { sum: 0, count: 0 };
      reviewAccumulator.set(row.store_id, {
        sum: prev.sum + score,
        count: prev.count + 1,
      });
    }

    const recommendedOrder = new Map<string, number>(
      RECOMMENDED_STORE_NAMES.map((name, index) => [name.toLowerCase(), index]),
    );

    const allStores = (storesRes.data ?? []) as FallbackStoreRow[];
    const prioritized = allStores.filter((store) =>
      recommendedOrder.has(store.name.toLowerCase()),
    );
    const chosenStores = (prioritized.length > 0 ? prioritized : allStores)
      .slice()
      .sort((a, b) => {
        const orderA = recommendedOrder.get(a.name.toLowerCase()) ?? 999;
        const orderB = recommendedOrder.get(b.name.toLowerCase()) ?? 999;
        return orderA - orderB || a.id - b.id;
      });

    const data = chosenStores.map((store, index) => {
      const reviewMetric = reviewAccumulator.get(store.id);
      const rating = reviewMetric
        ? Number((reviewMetric.sum / reviewMetric.count).toFixed(1))
        : 0;
      return {
        id: store.id,
        recommendationId: store.id,
        slug: store.slug,
        name: store.name,
        category: categoryById.get(store.categoryId) ?? "Lainnya",
        location: store.zone || "Pasar Oro-Oro Dowo",
        zone: store.zone || "Pasar Oro-Oro Dowo",
        status: store.status,
        rating,
        reviewCount: reviewMetric?.count ?? 0,
        productCount: productCountByStore.get(store.id) ?? 0,
        photoUrl: store.logoUrl || store.bannerUrl || null,
        openTime: store.openTime,
        closeTime: store.closeTime,
        description: store.description,
        sortOrder: index + 1,
      };
    });

    return NextResponse.json({ success: true, data });
  } catch (error) {
    return jsonError(
      error instanceof Error
        ? error.message
        : "Gagal memuat daftar toko rekomendasi.",
      500,
    );
  }
}
