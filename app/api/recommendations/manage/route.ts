import { NextRequest, NextResponse } from "next/server";
import { requireStaff, jsonError } from "../../../../lib/server-auth";
import { getAdminRecommendationsPayload } from "../../../../lib/server-recommendation-admin";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const auth = await requireStaff(request);
  if ("response" in auth) return auth.response;

  try {
    const payload = await getAdminRecommendationsPayload();
    return NextResponse.json({ success: true, data: payload });
  } catch (error) {
    return jsonError(
      error instanceof Error
        ? error.message
        : "Gagal memuat data rekomendasi.",
      500,
    );
  }
}
