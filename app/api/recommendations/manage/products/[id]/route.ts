import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "../../../../../../lib/supabase-server";
import { getClientIp, logActivity } from "../../../../../../lib/server-activity";
import {
  cleanString,
  isRecord,
  jsonError,
  parsePositiveId,
  requireStaff,
} from "../../../../../../lib/server-auth";
import {
  isMissingRecommendationSchemaError,
  type RecommendationSection,
  reorderRecommendationRow,
  SCHEMA_MIGRATION_HINT,
} from "../../../../../../lib/server-recommendation-admin";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, context: RouteContext) {
  const auth = await requireStaff(request);
  if ("response" in auth) return auth.response;

  const { id: rawId } = await context.params;
  const id = parsePositiveId(rawId);
  if (!id) return jsonError("ID rekomendasi produk tidak valid.", 400);

  const rawBody: unknown = await request.json().catch(() => null);
  if (!isRecord(rawBody)) {
    return jsonError("Data pembaruan tidak valid.", 400);
  }

  const supabase = getSupabaseServerClient();
  const { data: existing, error: findError } = await supabase
    .from("RecommendedProduct")
    .select("id, productId, section, badgeLabel, shortDescription, sortOrder, isActive")
    .eq("id", id)
    .maybeSingle();

  if (findError) {
    if (isMissingRecommendationSchemaError(findError)) {
      return jsonError(SCHEMA_MIGRATION_HINT, 503);
    }
    return jsonError(findError.message, 500);
  }
  if (!existing) {
    return jsonError("Data rekomendasi produk tidak ditemukan.", 404);
  }

  if (rawBody.direction === "up" || rawBody.direction === "down") {
    const moved = await reorderRecommendationRow({
      table: "RecommendedProduct",
      id,
      section: existing.section as RecommendationSection,
      direction: rawBody.direction,
    });
    if (!moved) {
      return jsonError("Data rekomendasi produk tidak ditemukan.", 404);
    }
    await logActivity({
      userId: auth.user.id,
      userName: auth.user.name,
      userRole: auth.user.role,
      action:
        existing.section === "curated"
          ? "Mengubah urutan Kurasi Pilihan"
          : "Mengubah urutan Produk Pilihan",
      status: "Update",
      details: `Geser ${rawBody.direction === "up" ? "naik" : "turun"} item #${id}`,
      ipAddress: getClientIp(request),
    });
    return NextResponse.json({ success: true });
  }

  const updates: {
    badgeLabel?: string;
    shortDescription?: string;
    sortOrder?: number;
    isActive?: boolean;
    updatedAt: string;
  } = {
    updatedAt: new Date().toISOString(),
  };

  if (typeof rawBody.badgeLabel === "string") {
    updates.badgeLabel = cleanString(rawBody.badgeLabel);
  }
  if (typeof rawBody.shortDescription === "string") {
    updates.shortDescription = cleanString(rawBody.shortDescription);
  }
  if (typeof rawBody.isActive === "boolean") {
    updates.isActive = rawBody.isActive;
  }
  if (rawBody.sortOrder !== undefined) {
    const parsedOrder = Number(rawBody.sortOrder);
    if (!Number.isInteger(parsedOrder) || parsedOrder < 1) {
      return jsonError("Urutan tampil harus berupa angka minimal 1.", 400);
    }
    updates.sortOrder = parsedOrder;
  }

  const { data: updated, error: updateError } = await supabase
    .from("RecommendedProduct")
    .update(updates)
    .eq("id", id)
    .select("id, productId, section, badgeLabel, shortDescription, sortOrder, isActive")
    .single();

  if (updateError) return jsonError(updateError.message, 500);

  await logActivity({
    userId: auth.user.id,
    userName: auth.user.name,
    userRole: auth.user.role,
    action:
      existing.section === "curated"
        ? "Memperbarui Kurasi Pilihan"
        : "Memperbarui Produk Pilihan",
    status: "Update",
    details: `Item #${id} (Status: ${updated.isActive ? "Aktif" : "Nonaktif"}, Urutan: ${updated.sortOrder})`,
    ipAddress: getClientIp(request),
  });

  return NextResponse.json({ success: true, data: updated });
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const auth = await requireStaff(request);
  if ("response" in auth) return auth.response;

  const { id: rawId } = await context.params;
  const id = parsePositiveId(rawId);
  if (!id) return jsonError("ID rekomendasi produk tidak valid.", 400);

  const supabase = getSupabaseServerClient();
  const { data: deleted, error } = await supabase
    .from("RecommendedProduct")
    .delete()
    .eq("id", id)
    .select("id, productId, section")
    .maybeSingle();

  if (error) {
    if (isMissingRecommendationSchemaError(error)) {
      return jsonError(SCHEMA_MIGRATION_HINT, 503);
    }
    return jsonError(error.message, 500);
  }
  if (!deleted) {
    return jsonError("Data rekomendasi produk tidak ditemukan.", 404);
  }

  await logActivity({
    userId: auth.user.id,
    userName: auth.user.name,
    userRole: auth.user.role,
    action:
      deleted.section === "curated"
        ? "Menghapus Kurasi Pilihan"
        : "Menghapus Produk Pilihan",
    status: "Update",
    details: `Menghapus entri rekomendasi produk #${id} (Product ID ${deleted.productId})`,
    ipAddress: getClientIp(request),
  });

  return NextResponse.json({ success: true });
}
