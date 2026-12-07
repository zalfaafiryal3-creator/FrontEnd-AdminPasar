import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "../../../lib/supabase-server";
import { jsonError } from "../../../lib/server-auth";
import { validateReviewPayload } from "../../../lib/server-reviews";

export const runtime = "nodejs";

export async function GET() {
  const supabase = getSupabaseServerClient();
  const { data, error } = await supabase
    .from("Review")
    .select(
      "id, name, date, text, rating, rating_cleanliness, rating_variety, rating_hospitality, rating_parking",
    )
    .eq("type", "market")
    .eq("is_deleted", false)
    .eq("is_public", true)
    .order("id", { ascending: false });

  if (error) return jsonError(error.message, 500);

  return NextResponse.json(
    (data ?? []).map((r) => ({
      id: r.id,
      name: r.name,
      date: r.date,
      text: r.text,
      rating: r.rating,
      ratingCleanliness: r.rating_cleanliness,
      ratingVariety: r.rating_variety,
      ratingHospitality: r.rating_hospitality,
      ratingParking: r.rating_parking,
    })),
  );
}

export async function POST(request: NextRequest) {
  const rawBody: unknown = await request.json().catch(() => null);
  const validation = validateReviewPayload(rawBody, "market");
  if (validation.errors.length > 0 || !validation.data) {
    return jsonError(validation.errors[0], 400, validation.errors);
  }

  const supabase = getSupabaseServerClient();
  const payload = validation.data;
  const { data: created, error } = await supabase
    .from("Review")
    .insert({
      type: "market",
      market_id: payload.marketId,
      store_id: null,
      name: payload.name,
      date: payload.date,
      text: payload.text,
      rating: payload.rating,
      overall_rating: payload.overallRating,
      rating_cleanliness: payload.ratingCleanliness,
      rating_variety: payload.ratingVariety,
      rating_hospitality: payload.ratingHospitality,
      rating_parking: payload.ratingParking,
      is_public: payload.isPublic,
      is_deleted: payload.isDeleted,
    })
    .select("id")
    .single();

  if (error) return jsonError(error.message, 500);

  if (payload.photos.length > 0) {
    await supabase.from("ReviewPhoto").insert(
      payload.photos.map((url) => ({
        review_id: created.id,
        url,
        is_public: true,
      })),
    );
  }

  const { data: rows, error: listError } = await supabase
    .from("Review")
    .select(
      "id, name, date, text, rating, rating_cleanliness, rating_variety, rating_hospitality, rating_parking",
    )
    .eq("type", "market")
    .eq("is_deleted", false)
    .eq("is_public", true)
    .order("id", { ascending: false });

  if (listError) return jsonError(listError.message, 500);

  return NextResponse.json(
    (rows ?? []).map((r) => ({
      id: r.id,
      name: r.name,
      date: r.date,
      text: r.text,
      rating: r.rating,
      ratingCleanliness: r.rating_cleanliness,
      ratingVariety: r.rating_variety,
      ratingHospitality: r.rating_hospitality,
      ratingParking: r.rating_parking,
    })),
    { status: 201 },
  );
}
