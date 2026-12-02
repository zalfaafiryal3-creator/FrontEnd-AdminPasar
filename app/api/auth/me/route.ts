import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "../../../../lib/supabase-server";
import {
  cleanString,
  getAuthenticatedUser,
  isRecord,
  isValidEmail,
  isValidName,
  jsonError,
  publicUser,
} from "../../../../lib/server-auth";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const auth = await getAuthenticatedUser(request);
  if ("response" in auth) return auth.response;
  return NextResponse.json({ user: publicUser(auth.user) });
}

export async function PUT(request: NextRequest) {
  const auth = await getAuthenticatedUser(request);
  if ("response" in auth) return auth.response;

  const rawBody: unknown = await request.json().catch(() => null);
  const errors: string[] = [];
  if (!isRecord(rawBody)) errors.push("Data profil harus berupa objek.");
  const body = isRecord(rawBody) ? rawBody : {};

  const name = cleanString(body.name);
  const email = cleanString(body.email).toLowerCase();
  const phone = body.phone;

  if (typeof body.name !== "string" || !isValidName(name)) {
    errors.push("Nama harus 2 sampai 60 karakter.");
  }
  if (typeof body.email !== "string" || !isValidEmail(email)) {
    errors.push("Format email tidak valid.");
  }
  if (
    phone !== undefined &&
    (typeof phone !== "string" || cleanString(phone).length > 30)
  ) {
    errors.push("Nomor telepon maksimal 30 karakter.");
  }

  if (errors.length > 0) {
    return jsonError(errors[0], 400, errors);
  }

  const supabase = getSupabaseServerClient();
  const { data: user, error } = await supabase
    .from("User")
    .update({
      name,
      email,
      ...(typeof phone === "string" ? { phone: cleanString(phone) } : {}),
    })
    .eq("id", auth.user.id)
    .select("id, name, email, role, phone, status")
    .single();

  if (error) {
    if (error.code === "23505") {
      return jsonError("Email sudah digunakan akun lain.", 409);
    }
    return jsonError(error.message, 500);
  }

  return NextResponse.json({ user: publicUser(user) });
}
