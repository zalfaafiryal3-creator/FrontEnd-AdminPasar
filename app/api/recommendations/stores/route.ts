import { NextResponse } from "next/server";
import { getSupabaseServerClient } from "../../../../lib/supabase-server";
import { resolveStoreImageUrl } from "../../../../lib/server-store-validation";
import {
  getStoreProductsMap,
  getStoreReviewMetrics,
  type DbStoreRow,
} from "../../../../lib/server-stores";
import {
  PUBLIC_STORE_STATUSES,
  RECOMMENDED_STORE_NAMES,
} from "../../../../lib/server-recommendations";

export const runtime = "nodejs";

function categoryNameOf(store: DbStoreRow): string {
  const cat = store.category;
  if (Array.isArray(cat)) return cat[0]?.name ?? "Pasar";
  return cat?.name ?? "Pasar";
}

export async function GET() {
  try {
    const supabase = getSupabaseServerClient();
    const { data, error } = await supabase
      .from("Store")
      .select(
        "id, slug, name, ownerName, categoryId, zone, status, openTime, closeTime, establishedYear, phone, email, description, bannerUrl, logoUrl, sellerId, category:Category(id, name)",
      )
      .in("status", [...PUBLIC_STORE_STATUSES])
      .order("id", { ascending: true });

    if (error) {
      return NextResponse.json(
        { success: false, message: error.message, data: null, error: error.message },
        { status: 500 },
      );
    }

    const stores = (data ?? []) as unknown as DbStoreRow[];
    const storeIds = stores.map((s) => s.id);
    const [metrics, productMap] = await Promise.all([
      getStoreReviewMetrics(supabase, storeIds),
      getStoreProductsMap(supabase, storeIds),
    ]);

    const byName = new Map(
      stores.map((store) => [store.name.trim().toLowerCase(), store]),
    );

    const selectedStores: DbStoreRow[] = [];
    const selectedIds = new Set<number>();

    for (const curatedName of RECOMMENDED_STORE_NAMES) {
      const match = byName.get(curatedName.toLowerCase());
      if (match && !selectedIds.has(match.id)) {
        selectedStores.push(match);
        selectedIds.add(match.id);
      }
    }

    // Fallback: jika ada toko kurasi yang diubah/dihapus dari Kelola Toko,
    // lengkapi hingga 4 toko terbaik dari Supabase agar mobile tetap tampil mulus.
    if (selectedStores.length < 4) {
      const remaining = stores
        .filter((s) => !selectedIds.has(s.id))
        .sort((a, b) => {
          const ma = metrics.get(a.id) ?? { rating: 0, reviewCount: 0 };
          const mb = metrics.get(b.id) ?? { rating: 0, reviewCount: 0 };
          return (
            mb.rating - ma.rating ||
            mb.reviewCount - ma.reviewCount ||
            (productMap.get(b.id)?.length ?? 0) - (productMap.get(a.id)?.length ?? 0) ||
            a.id - b.id
          );
        });
      for (const store of remaining) {
        if (selectedStores.length >= 4) break;
        selectedStores.push(store);
        selectedIds.add(store.id);
      }
    }

    const recommended = selectedStores.map((store) => {
      const metric = metrics.get(store.id);
      const products = productMap.get(store.id) ?? [];
      const fallbackZone = store.zone?.trim() || "Pasar Oro-Oro Dowo";
      return {
        id: store.id,
        slug: store.slug,
        name: store.name,
        photoUrl: resolveStoreImageUrl(store.bannerUrl ?? store.logoUrl),
        bannerUrl: resolveStoreImageUrl(store.bannerUrl),
        logoUrl: resolveStoreImageUrl(store.logoUrl),
        categoryId: store.categoryId,
        category: categoryNameOf(store),
        location: fallbackZone,
        zone: fallbackZone,
        status: store.status,
        openTime: store.openTime,
        closeTime: store.closeTime,
        rating: metric?.rating ?? 0,
        reviewCount: metric?.reviewCount ?? 0,
        productCount: products.length,
      };
    });

    return NextResponse.json({
      success: true,
      message: "Toko rekomendasi berhasil dimuat.",
      data: recommended,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Gagal memuat toko rekomendasi dari Supabase.";
    return NextResponse.json(
      { success: false, message, data: null, error: message },
      { status: 500 },
    );
  }
}
