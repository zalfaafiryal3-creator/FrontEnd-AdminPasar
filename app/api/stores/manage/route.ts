import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "../../../../lib/supabase-server";
import { jsonError, parsePositiveId, requireStaff } from "../../../../lib/server-auth";
import { STORE_STATUSES } from "../../../../lib/server-store-validation";
import { toStoreDtos, type DbStoreRow } from "../../../../lib/server-stores";

export const runtime = "nodejs";

const STORE_SELECT =
  "id, slug, name, ownerName, categoryId, zone, status, openTime, closeTime, establishedYear, phone, email, description, bannerUrl, logoUrl, sellerId, category:Category(id, name)";

export async function GET(request: NextRequest) {
  const auth = await requireStaff(request);
  if ("response" in auth) return auth.response;

  try {
    const searchParams = request.nextUrl.searchParams;
    const q = (searchParams.get("q") ?? "").trim();
    const category = (searchParams.get("category") ?? "").trim();
    const status = (searchParams.get("status") ?? "").trim();

    if (q.length > 100) return jsonError("Pencarian maksimal 100 karakter.", 400);
    if (category.length > 80) return jsonError("Kategori maksimal 80 karakter.", 400);
    if (status && !(STORE_STATUSES as readonly string[]).includes(status)) {
      return jsonError("Status harus buka, tutup, atau menunggu_verifikasi.", 400);
    }

    const supabase = getSupabaseServerClient();
    let query = supabase
      .from("Store")
      .select(STORE_SELECT)
      .order("id", { ascending: false })
      .limit(200);

    if (status) {
      query = query.eq("status", status);
    }

    if (q) {
      const safeQ = q.replace(/[,()]/g, " ").trim();
      if (safeQ) {
        query = query.or(
          `name.ilike.%${safeQ}%,ownerName.ilike.%${safeQ}%,zone.ilike.%${safeQ}%`,
        );
      }
    }

    if (category) {
      if (/^\d+$/.test(category)) {
        const categoryId = parsePositiveId(category);
        if (categoryId === null) return jsonError("ID kategori tidak valid.", 400);
        query = query.eq("categoryId", categoryId);
      } else {
        const { data: cat } = await supabase
          .from("Category")
          .select("id")
          .eq("name", category)
          .maybeSingle();
        if (!cat) return NextResponse.json([]);
        query = query.eq("categoryId", cat.id);
      }
    }

    const { data, error } = await query;
    if (error) return jsonError(error.message, 500);

    return NextResponse.json(
      await toStoreDtos(supabase, (data ?? []) as unknown as DbStoreRow[]),
    );
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : "Terjadi kesalahan di server.",
      500,
    );
  }
}
