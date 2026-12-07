import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "../../../../lib/supabase-server";
import {
  buildRecommendationProductDto,
  listPublicCatalogProducts,
} from "../../../../lib/server-recommendations";

export const runtime = "nodejs";

const FEATURED_SORTS = [
  "best_selling",
  "highest_rating",
  "newest",
  "lowest_price",
  "highest_price",
] as const;

type FeaturedSort = (typeof FEATURED_SORTS)[number];

export async function GET(request: NextRequest) {
  try {
    const rawSort = request.nextUrl.searchParams.get("sort");
    if (
      rawSort !== null &&
      !FEATURED_SORTS.includes(rawSort as FeaturedSort)
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Sorting tidak valid.",
          data: { allowedSorts: FEATURED_SORTS },
          error: "Sorting tidak valid.",
        },
        { status: 400 },
      );
    }

    const sort: FeaturedSort = (rawSort as FeaturedSort | null) ?? "best_selling";
    const supabase = getSupabaseServerClient();
    const { products, metrics } = await listPublicCatalogProducts(supabase);

    const rows = products.map((product) => ({
      product,
      metric: metrics.get(product.storeId) ?? { rating: 0, reviewCount: 0 },
    }));

    rows.sort((first, second) => {
      switch (sort) {
        case "highest_rating":
          return (
            second.metric.rating - first.metric.rating ||
            second.metric.reviewCount - first.metric.reviewCount ||
            second.product.id - first.product.id
          );
        case "newest":
          return second.product.id - first.product.id;
        case "lowest_price":
          return (
            first.product.price - second.product.price ||
            second.product.id - first.product.id
          );
        case "highest_price":
          return (
            second.product.price - first.product.price ||
            second.product.id - first.product.id
          );
        case "best_selling":
        default:
          return (
            second.metric.reviewCount - first.metric.reviewCount ||
            second.metric.rating - first.metric.rating ||
            second.product.id - first.product.id
          );
      }
    });

    return NextResponse.json({
      success: true,
      message: "Produk pilihan berhasil dimuat.",
      data: {
        sort,
        sortFallback:
          sort === "best_selling"
            ? "aktivitas_ulasan_toko"
            : sort === "highest_rating"
              ? "rating_toko"
              : sort === "newest"
                ? "id_produk_desc"
                : null,
        metrics: {
          productRatingsAvailable: false,
          productReviewsAvailable: false,
          salesDataAvailable: false,
          inventoryTracked: false,
        },
        products: rows.map(({ product, metric }) =>
          buildRecommendationProductDto(product, metric),
        ),
      },
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Gagal memuat produk pilihan dari Supabase.";
    return NextResponse.json(
      { success: false, message, data: null, error: message },
      { status: 500 },
    );
  }
}
