import type { NextRequest } from "next/server";
import type { LogActivityInput } from "./activity-log";
import { getSupabaseServerClient } from "./supabase-server";

export function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }

  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;

  return "127.0.0.1";
}

/**
 * Mencatat aktivitas admin/seller/login ke tabel "ActivityLog" di Supabase.
 * Kesalahan pencatatan log tidak boleh menggagalkan operasi utama.
 */
export async function logActivity(input: LogActivityInput): Promise<void> {
  try {
    const supabase = getSupabaseServerClient();
    const { error } = await supabase.from("ActivityLog").insert({
      userId: input.userId ?? null,
      userName: input.userName.trim() || "Sistem",
      userRole: input.userRole.trim() || "system",
      action: input.action.trim(),
      status: input.status.trim() || "Success",
      details: input.details ?? null,
      ipAddress: input.ipAddress ?? null,
    });

    if (error) {
      console.error("[ActivityLog] Gagal menyimpan log:", error.message);
    }
  } catch (err) {
    console.error(
      "[ActivityLog] Error:",
      err instanceof Error ? err.message : "Unknown error",
    );
  }
}
