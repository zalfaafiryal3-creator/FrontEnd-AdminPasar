import { NextRequest, NextResponse } from "next/server";
import { compare, hashSync } from "bcryptjs";
import { getSupabaseServerClient } from "../../../../lib/supabase-server";
import { getClientIp, logActivity } from "../../../../lib/server-activity";
import {
  cleanString,
  COOKIE_NAME,
  getAuthCookieOptions,
  isRecord,
  isValidEmail,
  jsonError,
  publicUser,
  SEVEN_DAYS_SECONDS,
  signAuthToken,
} from "../../../../lib/server-auth";

export const runtime = "nodejs";

const DUMMY_HASH = hashSync("password-palsu", 10);

export async function POST(request: NextRequest) {
  try {
    const rawBody: unknown = await request.json().catch(() => null);
    const errors: string[] = [];
    if (!isRecord(rawBody)) errors.push("Data login harus berupa objek.");

    const body = isRecord(rawBody) ? rawBody : {};
    const email = cleanString(body.email).toLowerCase();
    const password = body.password;
    const passwordValue = typeof password === "string" ? password : "";

    if (typeof body.email !== "string" || !email) {
      errors.push("Email wajib diisi.");
    } else if (!isValidEmail(email)) {
      errors.push("Format email tidak valid.");
    }

    if (!passwordValue) {
      errors.push("Password wajib diisi.");
    } else if (Buffer.byteLength(passwordValue, "utf8") > 72) {
      errors.push("Password maksimal 72 byte.");
    }

    if (errors.length > 0) {
      return jsonError(errors[0], 400, errors);
    }

    const supabase = getSupabaseServerClient();
    const { data: user, error } = await supabase
      .from("User")
      .select("id, name, email, passwordHash, role, phone, status")
      .eq("email", email)
      .maybeSingle();

    if (error) {
      return jsonError(error.message, 500);
    }

    const ipAddress = getClientIp(request);
    const valid = await compare(passwordValue, user ? user.passwordHash : DUMMY_HASH);
    if (!user || !valid) {
      await logActivity({
        userId: user?.id ?? null,
        userName: user?.name ?? email,
        userRole: user?.role ?? "guest",
        action: "Gagal login (Password salah)",
        status: "Gagal",
        details: user ? `Percobaan login gagal untuk ${email}` : `Email tidak terdaftar: ${email}`,
        ipAddress,
      });
      return jsonError("Email atau password salah.", 401);
    }

    await logActivity({
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      action: "Berhasil login",
      status: "Success",
      details: `Login ke panel admin (${user.email})`,
      ipAddress,
    });

    const token = signAuthToken({ id: user.id, role: user.role });
    const response = NextResponse.json({ user: publicUser(user), token });
    response.cookies.set(COOKIE_NAME, token, getAuthCookieOptions(SEVEN_DAYS_SECONDS));
    return response;
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : "Terjadi kesalahan di server.",
      500,
    );
  }
}
