import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "../../../../../../lib/supabase-server";
import { jsonError } from "../../../../../../lib/server-auth";
import { resolvePublicStoreId } from "../../../../../../lib/server-reviews";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, context: RouteContext) {
  const { id: key } = await context.params;
  const supabase = getSupabaseServerClient();
  const storeId = await resolvePublicStoreId(supabase, key);

  if (!storeId) {
    return NextResponse.json(
      { success: false, error: "Toko tidak ditemukan." },
      { status: 404 },
    );
  }

  const { data: reviews, error } = await supabase
    .from("Review")
    .select("id, rating")
    .eq("type", "store")
    .eq("store_id", storeId)
    .eq("is_deleted", false)
    .eq("is_public", true)
    .gte("rating", 1)
    .lte("rating", 5);

  if (error) return jsonError(error.message, 500);

  const list = reviews ?? [];
  const ids = list.map((r) => r.id);
  const photoReviewIds = new Set<number>();

  if (ids.length > 0) {
    const { data: photos } = await supabase
      .from("ReviewPhoto")
      .select("review_id")
      .in("review_id", ids)
      .eq("is_public", true);
    for (const p of photos ?? []) {
      photoReviewIds.add(p.review_id);
    }
  }

  return NextResponse.json({
    success: true,
    data: {
      total_reviews: list.length,
      with_photo: photoReviewIds.size,
      star_5: list.filter((r) => r.rating === 5).length,
      star_4: list.filter((r) => r.rating === 4).length,
      star_1_3: list.filter((r) => r.rating >= 1 && r.rating <= 3).length,
    },
  });
}
