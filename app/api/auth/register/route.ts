import { NextRequest, NextResponse } from "next/server";
import { hash } from "bcryptjs";
import { getSupabaseServerClient } from "../../../../lib/supabase-server";
import {
  cleanString,
  COOKIE_NAME,
  getAuthCookieOptions,
  isRecord,
  isValidEmail,
  isValidName,
  jsonError,
  publicUser,
  SEVEN_DAYS_SECONDS,
  signAuthToken,
  validatePassword,
} from "../../../../lib/server-auth";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const rawBody: unknown = await request.json().catch(() => null);
    const errors: string[] = [];
    if (!isRecord(rawBody)) {
      errors.push("Data pendaftaran harus berupa objek.");
    }

    const body = isRecord(rawBody) ? rawBody : {};
    const name = cleanString(body.name);
    const email = cleanString(body.email).toLowerCase();
    const password = body.password;
    const passwordValue = typeof password === "string" ? password : "";
    const confirmPassword = body.confirmPassword;

    if (typeof body.name !== "string" || !isValidName(name)) {
      errors.push("Nama harus 2 sampai 60 karakter.");
    }
    if (typeof body.email !== "string" || !isValidEmail(email)) {
      errors.push("Format email tidak valid.");
    }
    errors.push(...validatePassword(password));
    if (typeof confirmPassword !== "string" || confirmPassword.length === 0) {
      errors.push("Konfirmasi password wajib diisi.");
    } else if (confirmPassword !== password) {
      errors.push("Konfirmasi password tidak sama.");
    }
    if (
      body.role !== undefined &&
      body.role !== "admin" &&
      body.role !== "seller"
    ) {
      errors.push("Role tidak valid.");
    }

    if (errors.length > 0) {
      return jsonError(errors[0], 400, errors);
    }

    // Selalu daftarkan sebagai seller untuk mencegah privilege escalation dari endpoint publik
    const role = "seller";
    const passwordHash = await hash(passwordValue, 10);
    const supabase = getSupabaseServerClient();

    const { data: user, error } = await supabase
      .from("User")
      .insert({ name, email, passwordHash, role, phone: "", status: "Aktif" })
      .select("id, name, email, role, phone, status")
      .single();

    if (error) {
      if (error.code === "23505") {
        return jsonError("Email sudah terdaftar.", 409);
      }
      return jsonError(error.message, 500);
    }

    const token = signAuthToken({ id: user.id, role: user.role });
    const response = NextResponse.json(
      { user: publicUser(user), token },
      { status: 201 },
    );
    response.cookies.set(COOKIE_NAME, token, getAuthCookieOptions(SEVEN_DAYS_SECONDS));
    return response;
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : "Terjadi kesalahan di server.",
      500,
    );
  }
}
