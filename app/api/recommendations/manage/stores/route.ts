import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "../../../../../lib/supabase-server";
import { getClientIp, logActivity } from "../../../../../lib/server-activity";
import {
  isRecord,
  jsonError,
  parsePositiveId,
  requireStaff,
} from "../../../../../lib/server-auth";
import {
  getNextRecommendationSortOrder,
  isMissingRecommendationSchemaError,
  SCHEMA_MIGRATION_HINT,
} from "../../../../../lib/server-recommendation-admin";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const auth = await requireStaff(request);
  if ("response" in auth) return auth.response;

  const rawBody: unknown = await request.json().catch(() => null);
  if (!isRecord(rawBody)) {
    return jsonError("Payload rekomendasi toko tidak valid.", 400);
  }

  const storeId = parsePositiveId(String(rawBody.storeId ?? ""));
  if (!storeId) {
    return jsonError("Pilih toko yang valid terlebih dahulu.", 400);
  }

  const isActive =
    typeof rawBody.isActive === "boolean" ? rawBody.isActive : true;
  const requestedSort = Number(rawBody.sortOrder);

  const supabase = getSupabaseServerClient();
  const { data: storeRow, error: storeError } = await supabase
    .from("Store")
    .select("id, name")
    .eq("id", storeId)
    .maybeSingle();

  if (storeError) return jsonError(storeError.message, 500);
  if (!storeRow) return jsonError("Toko tidak ditemukan di database.", 404);

  const sortOrder =
    Number.isInteger(requestedSort) && requestedSort > 0
      ? requestedSort
      : await getNextRecommendationSortOrder("RecommendedStore").catch((err) => {
          throw err;
        });

  const nowIso = new Date().toISOString();
  const { data: created, error } = await supabase
    .from("RecommendedStore")
    .insert({
      storeId,
      sortOrder,
      isActive,
      createdAt: nowIso,
      updatedAt: nowIso,
    })
    .select("id, storeId, sortOrder, isActive")
    .single();

  if (error) {
    if (isMissingRecommendationSchemaError(error)) {
      return jsonError(SCHEMA_MIGRATION_HINT, 503);
    }
    if (error.code === "23505") {
      return jsonError("Toko ini sudah masuk daftar Toko Rekomendasi.", 409);
    }
    return jsonError(error.message, 500);
  }

  await logActivity({
    userId: auth.user.id,
    userName: auth.user.name,
    userRole: auth.user.role,
    action: "Menambah Toko Rekomendasi",
    status: "Success",
    details: `${storeRow.name} (Urutan #${created.sortOrder})`,
    ipAddress: getClientIp(request),
  });

  return NextResponse.json({ success: true, data: created }, { status: 201 });
}
