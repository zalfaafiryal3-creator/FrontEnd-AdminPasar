import { NextRequest, NextResponse } from "next/server";
import { sign, verify, type JwtPayload } from "jsonwebtoken";
import { getSupabaseServerClient } from "./supabase-server";

export const COOKIE_NAME = "token";
export const SEVEN_DAYS_SECONDS = 7 * 24 * 60 * 60;

export type UserRole = "admin" | "seller";

export type AuthenticatedUser = {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  phone: string;
  status: string;
};

export function cleanString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parsePositiveId(value: unknown): number | null {
  let number: number;
  if (typeof value === "number") {
    number = value;
  } else if (typeof value === "string" && /^\d+$/.test(value)) {
    number = Number(value);
  } else {
    return null;
  }

  return Number.isSafeInteger(number) && number > 0 && number <= 2_147_483_647
    ? number
    : null;
}

export function isValidEmail(email: string): boolean {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function isValidName(name: string): boolean {
  return name.length >= 2 && name.length <= 60;
}

export function validatePassword(password: unknown): string[] {
  if (typeof password !== "string" || password.length === 0) {
    return ["Password wajib diisi."];
  }

  const errors: string[] = [];
  if (password.length < 8) errors.push("Password minimal 8 karakter.");
  if (Buffer.byteLength(password, "utf8") > 72) errors.push("Password maksimal 72 byte.");
  if (!/[A-Z]/.test(password)) errors.push("Password harus mengandung huruf besar.");
  if (!/[a-z]/.test(password)) errors.push("Password harus mengandung huruf kecil.");
  if (!/[0-9]/.test(password)) errors.push("Password harus mengandung angka.");
  return errors;
}

export function publicUser(u: {
  id: number;
  name: string;
  email: string;
  role: string;
  phone?: string | null;
  status?: string | null;
}) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: (u.role === "admin" ? "admin" : "seller") as UserRole,
    phone: u.phone ?? "",
    status: u.status ?? "Aktif",
  };
}

export function jsonError(message: string, status: number, errors?: string[]) {
  return NextResponse.json(
    errors ? { error: message, errors } : { error: message },
    { status },
  );
}

function getJwtSecret(): string {
  const secret = (
    process.env.JWT_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    ""
  ).trim();

  if (!secret) {
    throw new Error(
      "JWT_SECRET atau SUPABASE_SERVICE_ROLE_KEY belum dikonfigurasi di server.",
    );
  }
  return secret;
}

export function signAuthToken(user: { id: number; role: string }): string {
  return sign({ id: user.id, role: user.role }, getJwtSecret(), {
    expiresIn: "7d",
    algorithm: "HS256",
  });
}

export function getAuthCookieOptions(maxAge?: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    ...(maxAge === undefined ? {} : { maxAge }),
  };
}

function readClaims(
  decoded: string | JwtPayload,
): { id: number; role: UserRole } | null {
  if (typeof decoded !== "object" || decoded === null || Array.isArray(decoded)) {
    return null;
  }

  const { id, role } = decoded;
  if (
    typeof id !== "number" ||
    !Number.isSafeInteger(id) ||
    id < 1 ||
    (role !== "admin" && role !== "seller")
  ) {
    return null;
  }

  return { id, role };
}

export async function getAuthenticatedUser(
  request: NextRequest,
): Promise<{ user: AuthenticatedUser } | { response: NextResponse }> {
  const header = request.headers.get("authorization");
  const bearer = header?.startsWith("Bearer ") ? header.slice(7) : undefined;
  const token = request.cookies.get(COOKIE_NAME)?.value ?? bearer;

  if (!token) {
    return { response: jsonError("Silakan login terlebih dahulu.", 401) };
  }

  let claims: { id: number; role: UserRole } | null;
  try {
    claims = readClaims(verify(token, getJwtSecret(), { algorithms: ["HS256"] }));
  } catch {
    return {
      response: jsonError("Sesi tidak valid atau sudah habis. Silakan login ulang.", 401),
    };
  }

  if (!claims) {
    return {
      response: jsonError("Sesi tidak valid atau sudah habis. Silakan login ulang.", 401),
    };
  }

  const supabase = getSupabaseServerClient();
  const { data: user, error } = await supabase
    .from("User")
    .select("id, name, email, role, phone, status")
    .eq("id", claims.id)
    .maybeSingle();

  if (error) {
    return { response: jsonError(error.message, 500) };
  }

  if (!user || user.role !== claims.role) {
    return {
      response: jsonError("Sesi tidak valid atau sudah habis. Silakan login ulang.", 401),
    };
  }

  return {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role === "admin" ? "admin" : "seller",
      phone: user.phone ?? "",
      status: user.status ?? "Aktif",
    },
  };
}

export async function requireStaff(
  request: NextRequest,
): Promise<{ user: AuthenticatedUser } | { response: NextResponse }> {
  const auth = await getAuthenticatedUser(request);
  if ("response" in auth) return auth;

  if (auth.user.role !== "admin" && auth.user.role !== "seller") {
    return {
      response: jsonError("Kamu tidak punya izin untuk aksi ini.", 403),
    };
  }
  return auth;
}

export async function requireAdmin(
  request: NextRequest,
): Promise<{ user: AuthenticatedUser } | { response: NextResponse }> {
  const auth = await getAuthenticatedUser(request);
  if ("response" in auth) return auth;

  if (auth.user.role !== "admin") {
    return {
      response: jsonError("Kamu tidak punya izin untuk aksi ini.", 403),
    };
  }
  return auth;
}
