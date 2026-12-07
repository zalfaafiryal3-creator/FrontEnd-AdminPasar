import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "../../../../lib/supabase-server";
import { cleanString, jsonError } from "../../../../lib/server-auth";
import { normalizeReviewFilter } from "../../../../lib/server-reviews";

export const runtime = "nodejs";

type PhotoRow = { id: number; review_id: number; url: string };

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const filter = normalizeReviewFilter(searchParams.get("filter"));
  const search = cleanString(searchParams.get("search")).toLowerCase();
  const rawPage = Number(searchParams.get("page") ?? "1");
  const rawLimit = Number(searchParams.get("limit") ?? "10");
  const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  const limit =
    Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 10) : 10;

  const supabase = getSupabaseServerClient();
  const { data: reviewRows, error } = await supabase
    .from("Review")
    .select(
      "id, name, text, date, rating, overall_rating, rating_cleanliness, rating_variety, rating_hospitality, rating_parking, createdAt",
    )
    .eq("type", "market")
    .eq("is_deleted", false)
    .eq("is_public", true)
    .order("createdAt", { ascending: false })
    .order("id", { ascending: false });

  if (error) return jsonError(error.message, 500);

  const allReviews = reviewRows ?? [];
  const ids = allReviews.map((r) => r.id);
  const photoMap = new Map<number, Array<{ id: number; url: string }>>();

  if (ids.length > 0) {
    const { data: photoRows } = await supabase
      .from("ReviewPhoto")
      .select("id, review_id, url")
      .in("review_id", ids)
      .eq("is_public", true)
      .order("id", { ascending: true });

    for (const p of (photoRows ?? []) as PhotoRow[]) {
      const list = photoMap.get(p.review_id) ?? [];
      list.push({ id: p.id, url: p.url });
      photoMap.set(p.review_id, list);
    }
  }

  const filtered = allReviews.filter((r) => {
    const photos = photoMap.get(r.id) ?? [];
    const score = r.overall_rating ?? r.rating;
    if (filter === "photo" && photos.length === 0) return false;
    if (filter === "5" && score !== 5) return false;
    if (filter === "4" && score !== 4) return false;
    if (filter === "1-3" && (score < 1 || score > 3)) return false;
    if (search) {
      const hay = `${r.name} ${r.text}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  const skip = (page - 1) * limit;
  const paged = filtered.slice(skip, skip + limit).map((r) => ({
    id: r.id,
    name: r.name,
    text: r.text,
    date: r.date,
    rating: r.rating,
    overallRating: r.overall_rating,
    ratingCleanliness: r.rating_cleanliness,
    ratingVariety: r.rating_variety,
    ratingHospitality: r.rating_hospitality,
    ratingParking: r.rating_parking,
    createdAt: r.createdAt,
    photos: photoMap.get(r.id) ?? [],
  }));

  return NextResponse.json({
    success: true,
    data: paged,
    total_count: filtered.length,
    current_page_count: paged.length,
    page,
    limit,
    filter,
  });
}
