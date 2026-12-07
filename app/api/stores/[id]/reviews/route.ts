import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "../../../../../lib/supabase-server";
import { cleanString, jsonError } from "../../../../../lib/server-auth";
import {
  normalizeReviewFilter,
  resolvePublicStoreId,
  validateReviewPayload,
} from "../../../../../lib/server-reviews";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

type PhotoRow = { id: number; review_id: number; url: string };

export async function GET(request: NextRequest, context: RouteContext) {
  const { id: key } = await context.params;
  const supabase = getSupabaseServerClient();
  const storeId = await resolvePublicStoreId(supabase, key);

  if (!storeId) {
    return NextResponse.json(
      { success: false, error: "Toko tidak ditemukan." },
      { status: 404 },
    );
  }

  const searchParams = request.nextUrl.searchParams;
  const filter = normalizeReviewFilter(searchParams.get("filter"));
  const search = cleanString(searchParams.get("search")).toLowerCase();
  const rawPage = Number(searchParams.get("page") ?? "1");
  const rawLimit = Number(searchParams.get("limit") ?? "20");
  const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  const limit =
    Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 100) : 20;

  const { data: reviewRows, error } = await supabase
    .from("Review")
    .select("id, store_id, name, text, date, rating, createdAt")
    .eq("type", "store")
    .eq("store_id", storeId)
    .eq("is_deleted", false)
    .eq("is_public", true)
    .gte("rating", 1)
    .lte("rating", 5)
    .order("createdAt", { ascending: false })
    .order("id", { ascending: false });

  if (error) return jsonError(error.message, 500);

  const allReviews = reviewRows ?? [];
  const reviewIds = allReviews.map((r) => r.id);
  const photoMap = new Map<number, Array<{ id: number; url: string }>>();

  if (reviewIds.length > 0) {
    const { data: photoRows } = await supabase
      .from("ReviewPhoto")
      .select("id, review_id, url")
      .in("review_id", reviewIds)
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
    if (filter === "photo" && photos.length === 0) return false;
    if (filter === "5" && r.rating !== 5) return false;
    if (filter === "4" && r.rating !== 4) return false;
    if (filter === "1-3" && (r.rating < 1 || r.rating > 3)) return false;
    if (search) {
      const hay = `${r.name} ${r.text}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  const skip = (page - 1) * limit;
  const paged = filtered.slice(skip, skip + limit).map((r) => ({
    id: r.id,
    storeId: r.store_id,
    name: r.name,
    text: r.text,
    date: r.date,
    rating: r.rating,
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

export async function POST(request: NextRequest, context: RouteContext) {
  const { id: key } = await context.params;
  const supabase = getSupabaseServerClient();
  const storeId = await resolvePublicStoreId(supabase, key);

  if (!storeId) {
    return NextResponse.json(
      { success: false, error: "Toko tidak ditemukan." },
      { status: 404 },
    );
  }

  const rawBody: unknown = await request.json().catch(() => null);
  const validation = validateReviewPayload(rawBody, "store");
  if (validation.errors.length > 0 || !validation.data) {
    return jsonError(validation.errors[0], 400, validation.errors);
  }

  const payload = validation.data;
  const { data: created, error } = await supabase
    .from("Review")
    .insert({
      type: "store",
      market_id: null,
      store_id: storeId,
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
    .eq("store_id", storeId)
    .eq("is_deleted", false)
    .eq("is_public", true)
    .order("createdAt", { ascending: false });

  if (listError) return jsonError(listError.message, 500);

  return NextResponse.json(
    { success: true, data: rows ?? [] },
    { status: 201 },
  );
}
