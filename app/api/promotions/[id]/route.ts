import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "../../../../lib/supabase-server";
import { getClientIp, logActivity } from "../../../../lib/server-activity";
import { jsonError, parsePositiveId, requireStaff } from "../../../../lib/server-auth";
import {
  findUniqueStoreId,
  parsePromotionInput,
  toPromotionDto,
  type PromotionRow,
} from "../../../../lib/server-promotions";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

export async function PUT(request: NextRequest, context: RouteContext) {
  const auth = await requireStaff(request);
  if ("response" in auth) return auth.response;

  const { id: rawId } = await context.params;
  const id = parsePositiveId(rawId);
  if (!id) return jsonError("ID promo tidak valid.", 400);

  const rawBody: unknown = await request.json().catch(() => null);
  const parsed = parsePromotionInput(rawBody, true);
  if (parsed.error || !parsed.data) {
    return jsonError(parsed.error ?? "Data promo tidak valid.", 400);
  }

  try {
    const supabase = getSupabaseServerClient();
    const { data: existing, error: findError } = await supabase
      .from("Promotion")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (findError) return jsonError(findError.message, 500);
    if (!existing) return jsonError("Promo tidak ditemukan.", 404);

    const existingRow = existing as PromotionRow;
    const user = auth.user;

    if (user.role !== "admin") {
      if (existingRow.store_id === null) {
        return jsonError("Kamu hanya dapat mengubah promo dari tokomu sendiri.", 403);
      }
      const { data: ownedStore } = await supabase
        .from("Store")
        .select("id")
        .eq("id", existingRow.store_id)
        .eq("sellerId", user.id)
        .maybeSingle();
      if (!ownedStore) {
        return jsonError("Kamu hanya dapat mengubah promo dari tokomu sendiri.", 403);
      }
      if (
        parsed.data.store !== undefined &&
        parsed.data.store !== existingRow.store
      ) {
        return jsonError("Promo tidak dapat dipindahkan ke toko lain.", 403);
      }
    }

    const updatePayload: Record<string, unknown> = {
      updatedAt: new Date().toISOString(),
    };
    if (parsed.data.title !== undefined) updatePayload.title = parsed.data.title;
    if (parsed.data.store !== undefined) updatePayload.store = parsed.data.store;
    if (parsed.data.owner !== undefined) updatePayload.owner = parsed.data.owner;
    if (parsed.data.category !== undefined) updatePayload.category = parsed.data.category;
    if (parsed.data.description !== undefined) updatePayload.description = parsed.data.description;
    if (parsed.data.bannerImage !== undefined) updatePayload.banner_image = parsed.data.bannerImage;
    if (parsed.data.periodType !== undefined) updatePayload.period_type = parsed.data.periodType;
    if (parsed.data.periodDisplay !== undefined) updatePayload.period_display = parsed.data.periodDisplay;
    if (parsed.data.operatingHours !== undefined) updatePayload.operating_hours = parsed.data.operatingHours;
    if (parsed.data.terms !== undefined) updatePayload.terms = parsed.data.terms;
    if (parsed.data.code !== undefined) updatePayload.code = parsed.data.code;
    if (parsed.data.quota !== undefined) updatePayload.quota = parsed.data.quota;
    if (parsed.data.discountType !== undefined) updatePayload.discount_type = parsed.data.discountType;

    if (user.role === "admin" && parsed.data.store !== undefined) {
      updatePayload.store_id = await findUniqueStoreId(supabase, parsed.data.store);
    }

    const requestedStatus = parsed.data.status;
    if (requestedStatus === "Ditangguhkan") {
      updatePayload.status = "Ditangguhkan";
      updatePayload.previous_status =
        existingRow.status === "Ditangguhkan"
          ? existingRow.previous_status
          : existingRow.status;
    } else if (requestedStatus === "Aktif") {
      updatePayload.status = existingRow.previous_status ?? "Sedang Berlangsung";
      updatePayload.previous_status = null;
    } else if (requestedStatus !== undefined) {
      updatePayload.status = requestedStatus;
    }

    const { data: updated, error: updateError } = await supabase
      .from("Promotion")
      .update(updatePayload)
      .eq("id", id)
      .select("*")
      .single();

    if (updateError) return jsonError(updateError.message, 500);

    await logActivity({
      userId: auth.user.id,
      userName: auth.user.name,
      userRole: auth.user.role,
      action: `Memperbarui promo "${updated.title}"`,
      status: "Update",
      details: `Status: ${updated.status}`,
      ipAddress: getClientIp(request),
    });

    return NextResponse.json(toPromotionDto(updated as PromotionRow));
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : "Terjadi kesalahan di server.",
      500,
    );
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const auth = await requireStaff(request);
  if ("response" in auth) return auth.response;

  const { id: rawId } = await context.params;
  const id = parsePositiveId(rawId);
  if (!id) return jsonError("ID promo tidak valid.", 400);

  try {
    const supabase = getSupabaseServerClient();
    const { data: existing, error: findError } = await supabase
      .from("Promotion")
      .select("id, title, store, store_id")
      .eq("id", id)
      .maybeSingle();

    if (findError) return jsonError(findError.message, 500);
    if (!existing) return jsonError("Promo tidak ditemukan.", 404);

    if (auth.user.role !== "admin") {
      if (existing.store_id === null) {
        return jsonError("Kamu hanya dapat menghapus promo dari tokomu sendiri.", 403);
      }
      const { data: ownedStore } = await supabase
        .from("Store")
        .select("id")
        .eq("id", existing.store_id)
        .eq("sellerId", auth.user.id)
        .maybeSingle();
      if (!ownedStore) {
        return jsonError("Kamu hanya dapat menghapus promo dari tokomu sendiri.", 403);
      }
    }

    const { error: delError } = await supabase
      .from("Promotion")
      .delete()
      .eq("id", id);

    if (delError) return jsonError(delError.message, 500);

    await logActivity({
      userId: auth.user.id,
      userName: auth.user.name,
      userRole: auth.user.role,
      action: `Menghapus promo "${existing.title}"`,
      status: "Success",
      details: `Toko: ${existing.store}`,
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({ message: "Promo berhasil dihapus." });
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : "Terjadi kesalahan di server.",
      500,
    );
  }
}
