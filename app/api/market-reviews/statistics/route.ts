import { NextResponse } from "next/server";
import { getSupabaseServerClient } from "../../../../lib/supabase-server";
import { jsonError } from "../../../../lib/server-auth";
import { roundAvg } from "../../../../lib/server-reviews";

export const runtime = "nodejs";

export async function GET() {
  const supabase = getSupabaseServerClient();
  const { data: reviews, error } = await supabase
    .from("Review")
    .select(
      "id, rating, overall_rating, rating_cleanliness, rating_variety, rating_hospitality, rating_parking",
    )
    .eq("type", "market")
    .eq("is_deleted", false)
    .eq("is_public", true);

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
      star_5: list.filter((r) => (r.overall_rating ?? r.rating) === 5).length,
      star_4: list.filter((r) => (r.overall_rating ?? r.rating) === 4).length,
      star_1_3: list.filter((r) => {
        const s = r.overall_rating ?? r.rating;
        return s >= 1 && s <= 3;
      }).length,
      average_rating: roundAvg(list.map((r) => r.overall_rating ?? r.rating)),
      aspect_cleanliness: roundAvg(
        list.map((r) =>
          r.rating_cleanliness && r.rating_cleanliness >= 1 && r.rating_cleanliness <= 5
            ? r.rating_cleanliness
            : null,
        ),
      ),
      aspect_variety: roundAvg(
        list.map((r) =>
          r.rating_variety && r.rating_variety >= 1 && r.rating_variety <= 5
            ? r.rating_variety
            : null,
        ),
      ),
      aspect_hospitality: roundAvg(
        list.map((r) =>
          r.rating_hospitality && r.rating_hospitality >= 1 && r.rating_hospitality <= 5
            ? r.rating_hospitality
            : null,
        ),
      ),
      aspect_parking: roundAvg(
        list.map((r) =>
          r.rating_parking && r.rating_parking >= 1 && r.rating_parking <= 5
            ? r.rating_parking
            : null,
        ),
      ),
    },
  });
}
