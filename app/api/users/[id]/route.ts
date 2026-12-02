import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "../../../../lib/supabase-server";
import { getClientIp, logActivity } from "../../../../lib/server-activity";
import {
  cleanString,
  isRecord,
  isValidEmail,
  isValidName,
  jsonError,
  parsePositiveId,
  requireAdmin,
} from "../../../../lib/server-auth";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };
const USER_COLUMNS = "id, name, email, role, phone, status, createdAt";

export async function PUT(request: NextRequest, context: RouteContext) {
  const auth = await requireAdmin(request);
  if ("response" in auth) return auth.response;

  const { id: rawId } = await context.params;
  const id = parsePositiveId(rawId);
  if (id === null) return jsonError("ID pengguna tidak valid.", 400);

  const rawBody: unknown = await request.json().catch(() => null);
  const errors: string[] = [];
  if (!isRecord(rawBody)) errors.push("Data pengguna harus berupa objek.");
  const body = isRecord(rawBody) ? rawBody : {};

  const data: {
    name?: string;
    email?: string;
    phone?: string;
    status?: string;
    role?: string;
  } = {};

  if (body.name !== undefined) {
    const name = cleanString(body.name);
    if (typeof body.name !== "string" || !isValidName(name)) {
      errors.push("Nama harus 2 sampai 60 karakter.");
    } else {
      data.name = name;
    }
  }
  if (body.email !== undefined) {
    const email = cleanString(body.email).toLowerCase();
    if (typeof body.email !== "string" || !isValidEmail(email)) {
      errors.push("Format email tidak valid.");
    } else {
      data.email = email;
    }
  }
  if (body.phone !== undefined) {
    data.phone = cleanString(body.phone);
  }
  if (body.status !== undefined) {
    const status = cleanString(body.status);
    if (status) data.status = status;
  }
  if (body.role === "admin" || body.role === "seller") {
    data.role = body.role;
  }

  if (errors.length > 0) {
    return jsonError(errors[0], 400, errors);
  }

  const supabase = getSupabaseServerClient();
  const { data: user, error } = await supabase
    .from("User")
    .update(data)
    .eq("id", id)
    .select(USER_COLUMNS)
    .maybeSingle();

  if (error) {
    if (error.code === "23505") {
      return jsonError("Email sudah digunakan akun lain.", 409);
    }
    return jsonError(error.message, 500);
  }
  if (!user) return jsonError("Pengguna tidak ditemukan.", 404);

  await logActivity({
    userId: auth.user.id,
    userName: auth.user.name,
    userRole: auth.user.role,
    action: `Memperbarui pengguna "${user.name}"`,
    status: "Update",
    details: `${user.email} (${user.status})`,
    ipAddress: getClientIp(request),
  });

  return NextResponse.json(user);
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const auth = await requireAdmin(request);
  if ("response" in auth) return auth.response;

  const { id: rawId } = await context.params;
  const id = parsePositiveId(rawId);
  if (id === null) return jsonError("ID pengguna tidak valid.", 400);

  if (id === auth.user.id) {
    return jsonError("Tidak dapat menghapus akun yang sedang digunakan.", 400);
  }

  const supabase = getSupabaseServerClient();
  const { data: deleted, error } = await supabase
    .from("User")
    .delete()
    .eq("id", id)
    .select("id, name, email")
    .maybeSingle();

  if (error) return jsonError(error.message, 500);
  if (!deleted) return jsonError("Pengguna tidak ditemukan.", 404);

  await logActivity({
    userId: auth.user.id,
    userName: auth.user.name,
    userRole: auth.user.role,
    action: `Menghapus pengguna "${deleted.name}"`,
    status: "Success",
    details: `${deleted.email} dihapus`,
    ipAddress: getClientIp(request),
  });

  return NextResponse.json({ message: "Pengguna dihapus." });
}
