import { NextResponse } from "next/server";
import { getSupabaseServerClient } from "../../../../lib/supabase-server";
import {
  buildRecommendationProductDto,
  listPublicCatalogProducts,
} from "../../../../lib/server-recommendations";

export const runtime = "nodejs";

export async function GET() {
  try {
    const supabase = getSupabaseServerClient();
    const { products, metrics } = await listPublicCatalogProducts(supabase);

    const ranked = products.map((product) => ({
      product,
      metric: metrics.get(product.storeId) ?? { rating: 0, reviewCount: 0 },
    }));

    const withReviews = ranked.filter(({ metric }) => metric.reviewCount > 0);
    const pool = withReviews.length > 0 ? withReviews : ranked;

    const byRating = [...pool].sort(
      (a, b) =>
        b.metric.rating - a.metric.rating ||
        b.metric.reviewCount - a.metric.reviewCount ||
        b.product.id - a.product.id,
    );
    const byPopularity = [...pool].sort(
      (a, b) =>
        b.metric.reviewCount - a.metric.reviewCount ||
        b.metric.rating - a.metric.rating ||
        b.product.id - a.product.id,
    );
    const byCombined = [...pool].sort(
      (a, b) =>
        b.metric.rating * Math.log1p(b.metric.reviewCount) -
          a.metric.rating * Math.log1p(a.metric.reviewCount) ||
        b.metric.reviewCount - a.metric.reviewCount ||
        b.product.id - a.product.id,
    );

    const candidates = [
      {
        item: byRating[0],
        label: "WAJIB COBA",
        reason: "Produk dari toko dengan rating rata-rata tertinggi.",
      },
      {
        item: byPopularity[0],
        label: "PRODUK LOKAL FAVORIT",
        reason: "Produk dari toko dengan ulasan publik terbanyak.",
      },
      {
        item:
          byCombined.find(
            (c) =>
              ![byRating[0]?.product.id, byPopularity[0]?.product.id].includes(
                c.product.id,
              ),
          ) ?? byCombined[0],
        label: "PILIHAN PENGUNJUNG",
        reason: "Dipilih dari rating dan aktivitas ulasan toko pemilik.",
      },
    ];

    const seenIds = new Set<number>();
    const recommendations = candidates.flatMap(({ item, label, reason }) => {
      if (!item || seenIds.has(item.product.id)) return [];
      seenIds.add(item.product.id);
      return [
        {
          ...buildRecommendationProductDto(item.product, item.metric),
          recommendationLabel: label,
          recommendationReason: reason,
          recommendationBasis: "owner_store_reviews",
        },
      ];
    });

    return NextResponse.json({
      success: true,
      message:
        recommendations.length > 0
          ? "Rekomendasi produk berhasil dimuat."
          : "Belum ada produk di katalog publik.",
      data: {
        recommendations,
        metrics: {
          productRatingsAvailable: false,
          productReviewsAvailable: false,
          salesDataAvailable: false,
          fallback: "ulasan_toko_pemilik",
        },
      },
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Gagal memuat rekomendasi produk.";
    return NextResponse.json(
      { success: false, message, data: null, error: message },
      { status: 500 },
    );
  }
}
