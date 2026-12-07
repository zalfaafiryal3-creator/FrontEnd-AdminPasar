import { NextRequest, NextResponse } from "next/server";
import { jsonError } from "../../../../lib/server-auth";
import {
  listPublicFallbackFeaturedProducts,
  listPublicFeaturedProducts,
} from "../../../../lib/server-recommendation-admin";

export const runtime = "nodejs";

const ALLOWED_SORTS = new Set([
  "best_selling",
  "highest_rating",
  "newest",
  "lowest_price",
  "highest_price",
]);

export async function GET(request: NextRequest) {
  try {
    const rawSort = request.nextUrl.searchParams.get("sort") ?? "best_selling";
    const sort = ALLOWED_SORTS.has(rawSort) ? rawSort : "best_selling";

    const managed = await listPublicFeaturedProducts(sort);
    if (managed.fromManagedTable) {
      return NextResponse.json({
        success: true,
        data: {
          sort,
          products: managed.items,
        },
      });
    }

    const fallbackItems = await listPublicFallbackFeaturedProducts(sort);
    return NextResponse.json({
      success: true,
      data: {
        sort,
        products: fallbackItems,
      },
    });
  } catch (error) {
    return jsonError(
      error instanceof Error
        ? error.message
        : "Gagal memuat produk pilihan.",
      500,
    );
  }
}
