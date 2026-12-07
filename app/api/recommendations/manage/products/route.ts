import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "../../../../../lib/supabase-server";
import { getClientIp, logActivity } from "../../../../../lib/server-activity";
import {
  cleanString,
  isRecord,
  jsonError,
  parsePositiveId,
  requireStaff,
} from "../../../../../lib/server-auth";
import {
  getNextRecommendationSortOrder,
  isMissingRecommendationSchemaError,
  type RecommendationSection,
  SCHEMA_MIGRATION_HINT,
} from "../../../../../lib/server-recommendation-admin";

export const runtime = "nodejs";

function parseSection(value: unknown): RecommendationSection | null {
  return value === "curated" || value === "featured" ? value : null;
}

export async function POST(request: NextRequest) {
  const auth = await requireStaff(request);
  if ("response" in auth) return auth.response;

  const rawBody: unknown = await request.json().catch(() => null);
  if (!isRecord(rawBody)) {
    return jsonError("Payload rekomendasi produk tidak valid.", 400);
  }

  const productId = parsePositiveId(String(rawBody.productId ?? ""));
  const section = parseSection(rawBody.section);
  if (!productId || !section) {
    return jsonError("Pilih produk dan bagian rekomendasi yang valid.", 400);
  }

  const badgeLabel = cleanString(rawBody.badgeLabel);
  const shortDescription = cleanString(rawBody.shortDescription);
  const isActive =
    typeof rawBody.isActive === "boolean" ? rawBody.isActive : true;
  const requestedSort = Number(rawBody.sortOrder);

  if (section === "curated" && !badgeLabel) {
    return jsonError("Label badge untuk Kurasi Pilihan wajib diisi.", 400);
  }

  const supabase = getSupabaseServerClient();
  const { data: productRow, error: productError } = await supabase
    .from("Product")
    .select("id, name, description")
    .eq("id", productId)
    .maybeSingle();

  if (productError) return jsonError(productError.message, 500);
  if (!productRow) return jsonError("Produk tidak ditemukan di database.", 404);

  const sortOrder =
    Number.isInteger(requestedSort) && requestedSort > 0
      ? requestedSort
      : await getNextRecommendationSortOrder("RecommendedProduct", section);

  const nowIso = new Date().toISOString();
  const { data: created, error } = await supabase
    .from("RecommendedProduct")
    .insert({
      productId,
      section,
      badgeLabel: badgeLabel || (section === "featured" ? "TERLARIS" : "WAJIB COBA"),
      shortDescription: shortDescription || productRow.description || "",
      sortOrder,
      isActive,
      createdAt: nowIso,
      updatedAt: nowIso,
    })
    .select("id, productId, section, badgeLabel, shortDescription, sortOrder, isActive")
    .single();

  if (error) {
    if (isMissingRecommendationSchemaError(error)) {
      return jsonError(SCHEMA_MIGRATION_HINT, 503);
    }
    if (error.code === "23505") {
      return jsonError(
        section === "curated"
          ? "Produk ini sudah ada di Kurasi Pilihan."
          : "Produk ini sudah ada di Produk Pilihan.",
        409,
      );
    }
    return jsonError(error.message, 500);
  }

  await logActivity({
    userId: auth.user.id,
    userName: auth.user.name,
    userRole: auth.user.role,
    action:
      section === "curated"
        ? "Menambah Kurasi Pilihan"
        : "Menambah Produk Pilihan",
    status: "Success",
    details: `${productRow.name} (${created.badgeLabel})`,
    ipAddress: getClientIp(request),
  });

  return NextResponse.json({ success: true, data: created }, { status: 201 });
}
