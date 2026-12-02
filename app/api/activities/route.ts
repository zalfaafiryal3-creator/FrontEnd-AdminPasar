import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "../../../lib/supabase-server";
import {
  cleanString,
  isRecord,
  jsonError,
  requireStaff,
} from "../../../lib/server-auth";
import { getClientIp, logActivity } from "../../../lib/server-activity";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const auth = await requireStaff(request);
  if ("response" in auth) return auth.response;

  const rawLimit = Number(request.nextUrl.searchParams.get("limit") ?? "50");
  const limit =
    Number.isFinite(rawLimit) && rawLimit >= 1
      ? Math.min(200, Math.floor(rawLimit))
      : 50;

  const supabase = getSupabaseServerClient();
  const { data, error } = await supabase
    .from("ActivityLog")
    .select("id, userId, userName, userRole, action, status, details, ipAddress, createdAt")
    .order("createdAt", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit);

  if (error) return jsonError(error.message, 500);
  return NextResponse.json(data ?? []);
}

export async function POST(request: NextRequest) {
  const auth = await requireStaff(request);
  if ("response" in auth) return auth.response;

  const rawBody: unknown = await request.json().catch(() => null);
  if (!isRecord(rawBody)) {
    return jsonError("Data log aktivitas harus berupa objek.", 400);
  }

  const action = cleanString(rawBody.action);
  if (!action) {
    return jsonError("Action wajib diisi.", 400);
  }

  const status = cleanString(rawBody.status) || "Success";
  const details =
    typeof rawBody.details === "string" && rawBody.details.trim()
      ? rawBody.details.trim()
      : null;

  await logActivity({
    userId: auth.user.id,
    userName: cleanString(rawBody.userName) || auth.user.name,
    userRole: cleanString(rawBody.userRole) || auth.user.role,
    action,
    status,
    details,
    ipAddress: cleanString(rawBody.ipAddress) || getClientIp(request),
  });

  return NextResponse.json({ message: "Aktivitas tercatat." }, { status: 201 });
}
