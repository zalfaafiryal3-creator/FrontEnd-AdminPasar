import { NextRequest, NextResponse } from "next/server";
import { hash } from "bcryptjs";
import { getSupabaseServerClient } from "../../../lib/supabase-server";
import { getClientIp, logActivity } from "../../../lib/server-activity";
import {
  cleanString,
  isRecord,
  isValidEmail,
  isValidName,
  jsonError,
  requireAdmin,
} from "../../../lib/server-auth";

export const runtime = "nodejs";

const USER_COLUMNS = "id, name, email, role, phone, status, createdAt";

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if ("response" in auth) return auth.response;

  const supabase = getSupabaseServerClient();
  const { data: users, error } = await supabase
    .from("User")
    .select(USER_COLUMNS)
    .order("id", { ascending: false });

  if (error) return jsonError(error.message, 500);
  return NextResponse.json(users ?? []);
}

export async function POST(request: NextRequest) {
  const auth = await requireAdmin(request);
  if ("response" in auth) return auth.response;

  const rawBody: unknown = await request.json().catch(() => null);
  const errors: string[] = [];
  if (!isRecord(rawBody)) errors.push("Data pengguna harus berupa objek.");
  const body = isRecord(rawBody) ? rawBody : {};

  const name = cleanString(body.name);
  const email = cleanString(body.email).toLowerCase();
  const phone = cleanString(body.phone);
  const role = body.role === "admin" ? "admin" : "seller";
  const status = cleanString(body.status) || "Aktif";
  const rawPassword =
    typeof body.password === "string" && body.password.trim().length >= 8
      ? body.password.trim()
      : "PasarOro123!";

  if (typeof body.name !== "string" || !isValidName(name)) {
    errors.push("Nama harus 2 sampai 60 karakter.");
  }
  if (typeof body.email !== "string" || !isValidEmail(email)) {
    errors.push("Format email tidak valid.");
  }
  if (phone.length > 30) {
    errors.push("Nomor telepon maksimal 30 karakter.");
  }
  if (errors.length > 0) {
    return jsonError(errors[0], 400, errors);
  }

  const passwordHash = await hash(rawPassword, 10);
  const supabase = getSupabaseServerClient();
  const { data: user, error } = await supabase
    .from("User")
    .insert({ name, email, phone, role, status, passwordHash })
    .select(USER_COLUMNS)
    .single();

  if (error) {
    if (error.code === "23505") {
      return jsonError("Email sudah terdaftar.", 409);
    }
    return jsonError(error.message, 500);
  }

  await logActivity({
    userId: auth.user.id,
    userName: auth.user.name,
    userRole: auth.user.role,
    action: `Menambahkan pengguna "${user.name}"`,
    status: "Success",
    details: `${user.email} (${user.role})`,
    ipAddress: getClientIp(request),
  });

  return NextResponse.json(user, { status: 201 });
}
