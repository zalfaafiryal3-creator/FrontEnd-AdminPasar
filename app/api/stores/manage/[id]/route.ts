import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "../../../../../lib/supabase-server";
import { jsonError, parsePositiveId, requireStaff } from "../../../../../lib/server-auth";
import { fetchStoreDetailDto, type DbStoreRow } from "../../../../../lib/server-stores";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

const STORE_SELECT =
  "id, slug, name, ownerName, categoryId, zone, status, openTime, closeTime, establishedYear, phone, email, description, bannerUrl, logoUrl, sellerId, category:Category(id, name)";

export async function GET(request: NextRequest, context: RouteContext) {
  const auth = await requireStaff(request);
  if ("response" in auth) return auth.response;

  const { id: rawId } = await context.params;
  const id = parsePositiveId(rawId);
  if (id === null) return jsonError("ID toko tidak valid.", 400);

  const supabase = getSupabaseServerClient();
  const { data: store, error } = await supabase
    .from("Store")
    .select(STORE_SELECT)
    .eq("id", id)
    .maybeSingle();

  if (error) return jsonError(error.message, 500);
  if (!store) return jsonError("Toko tidak ditemukan.", 404);

  if (auth.user.role !== "admin" && store.sellerId !== auth.user.id) {
    return jsonError("Kamu hanya dapat mengelola toko milikmu sendiri.", 403);
  }

  return NextResponse.json(
    await fetchStoreDetailDto(supabase, store as unknown as DbStoreRow),
  );
}
