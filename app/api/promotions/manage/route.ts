import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "../../../../lib/supabase-server";
import { jsonError, requireStaff } from "../../../../lib/server-auth";
import { toPromotionDto, type PromotionRow } from "../../../../lib/server-promotions";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const auth = await requireStaff(request);
  if ("response" in auth) return auth.response;

  try {
    const supabase = getSupabaseServerClient();
    const user = auth.user;

    let ownedStoreIds = new Set<number>();
    if (user.role !== "admin") {
      const { data: ownedStores } = await supabase
        .from("Store")
        .select("id")
        .eq("sellerId", user.id);
      ownedStoreIds = new Set((ownedStores ?? []).map((s) => s.id));
    }

    const { data, error } = await supabase
      .from("Promotion")
      .select("*")
      .order("createdAt", { ascending: false })
      .order("id", { ascending: false });

    if (error) return jsonError(error.message, 500);

    return NextResponse.json(
      ((data ?? []) as PromotionRow[]).map((promotion) =>
        toPromotionDto(
          promotion,
          user.role === "admin" ||
            (promotion.store_id !== null && ownedStoreIds.has(promotion.store_id)),
        ),
      ),
    );
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : "Terjadi kesalahan di server.",
      500,
    );
  }
}
