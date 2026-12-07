import { NextResponse } from "next/server";
import { jsonError } from "../../../../lib/server-auth";
import {
  listPublicCuratedProducts,
  listPublicFallbackCuratedProducts,
} from "../../../../lib/server-recommendation-admin";

export const runtime = "nodejs";

export async function GET() {
  try {
    const managed = await listPublicCuratedProducts();
    if (managed.fromManagedTable) {
      return NextResponse.json({
        success: true,
        data: managed.items,
      });
    }

    const fallbackItems = await listPublicFallbackCuratedProducts();
    return NextResponse.json({
      success: true,
      data: fallbackItems,
    });
  } catch (error) {
    return jsonError(
      error instanceof Error
        ? error.message
        : "Gagal memuat daftar kurasi pilihan.",
      500,
    );
  }
}
