import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "../../../lib/supabase-server";
import { jsonError } from "../../../lib/server-auth";
import { validateReviewPayload } from "../../../lib/server-reviews";

export const runtime = "nodejs";

export async function GET() {
  const supabase = getSupabaseServerClient();
  const { data, error } = await supabase
    .from("Review")
    .select("id, name, date, text, rating")
    .eq("type", "store")
    .eq("is_deleted", false)
    .eq("is_public", true)
    .order("id", { ascending: false });

  if (error) return jsonError(error.message, 500);
  return NextResponse.json(data ?? []);
}

export async function POST(request: NextRequest) {
  const rawBody: unknown = await request.json().catch(() => null);
  const validation = validateReviewPayload(rawBody, "store");
  if (validation.errors.length > 0 || !validation.data) {
    return jsonError(validation.errors[0], 400, validation.errors);
  }

  const supabase = getSupabaseServerClient();
  const payload = validation.data;
  const { data: created, error } = await supabase
    .from("Review")
    .insert({
      type: "store",
      market_id: null,
      store_id: null,
      name: payload.name,
      date: payload.date,
      text: payload.text,
      rating: payload.rating,
      overall_rating: payload.overallRating,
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
    .select("id, name, date, text, rating")
    .eq("type", "store")
    .eq("is_deleted", false)
    .eq("is_public", true)
    .order("id", { ascending: false });

  if (listError) return jsonError(listError.message, 500);
  return NextResponse.json(rows ?? [], { status: 201 });
}
