import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "../../../lib/supabase-server";
import { getClientIp, logActivity } from "../../../lib/server-activity";
import { jsonError, requireStaff } from "../../../lib/server-auth";
import {
  findUniqueStoreId,
  parsePromotionInput,
  toPromotionDto,
  type PromotionRow,
} from "../../../lib/server-promotions";

export const runtime = "nodejs";

export async function GET() {
  try {
    const supabase = getSupabaseServerClient();
    const { data, error } = await supabase
      .from("Promotion")
      .select("*")
      .neq("status", "Ditangguhkan")
      .order("createdAt", { ascending: false })
      .order("id", { ascending: false });

    if (error) return jsonError(error.message, 500);
    return NextResponse.json(
      ((data ?? []) as PromotionRow[]).map((p) => toPromotionDto(p)),
    );
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : "Terjadi kesalahan di server.",
      500,
    );
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireStaff(request);
  if ("response" in auth) return auth.response;

  const rawBody: unknown = await request.json().catch(() => null);
  const parsed = parsePromotionInput(rawBody);
  if (parsed.error || !parsed.data) {
    return jsonError(parsed.error ?? "Data promo tidak valid.", 400);
  }

  try {
    const supabase = getSupabaseServerClient();
    const user = auth.user;
    let storeId: number | null = null;
    let promotionData = parsed.data;

    if (user.role === "seller") {
      const { data: store } = await supabase
        .from("Store")
        .select("id, name, ownerName, category:Category(name)")
        .eq("sellerId", user.id)
        .eq("name", promotionData.store!)
        .maybeSingle();

      if (!store) {
        return jsonError(
          "Promo hanya dapat dibuat untuk toko milikmu yang terdaftar.",
          403,
        );
      }

      storeId = store.id;
      const catObj = Array.isArray(store.category) ? store.category[0] : store.category;
      promotionData = {
        ...promotionData,
        store: store.name,
        owner: store.ownerName || promotionData.owner,
        category: catObj?.name ?? promotionData.category,
      };
    } else {
      storeId = await findUniqueStoreId(supabase, promotionData.store!);
    }

    const { data: created, error } = await supabase
      .from("Promotion")
      .insert({
        title: promotionData.title!,
        store: promotionData.store!,
        store_id: storeId,
        owner: promotionData.owner ?? "Pedagang Pasar",
        category: promotionData.category!,
        description: promotionData.description!,
        banner_image: promotionData.bannerImage ?? null,
        status: promotionData.status!,
        period_type: promotionData.periodType!,
        period_display: promotionData.periodDisplay!,
        operating_hours: promotionData.operatingHours!,
        terms: promotionData.terms ?? "",
        code: promotionData.code ?? "",
        quota: promotionData.quota ?? "0 / 100",
        discount_type: promotionData.discountType ?? "",
      })
      .select("*")
      .single();

    if (error) return jsonError(error.message, 500);

    await logActivity({
      userId: auth.user.id,
      userName: auth.user.name,
      userRole: auth.user.role,
      action: `Menambahkan promo "${created.title}"`,
      status: "Success",
      details: `Toko: ${created.store}`,
      ipAddress: getClientIp(request),
    });

    return NextResponse.json(toPromotionDto(created as PromotionRow), {
      status: 201,
    });
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : "Terjadi kesalahan di server.",
      500,
    );
  }
}
