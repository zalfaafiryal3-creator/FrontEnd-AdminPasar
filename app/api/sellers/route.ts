import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "../../../lib/supabase-server";
import { getClientIp, logActivity } from "../../../lib/server-activity";
import {
  cleanString,
  isRecord,
  jsonError,
  requireStaff,
} from "../../../lib/server-auth";

export const runtime = "nodejs";

const VALID_STATUSES = new Set([
  "Lapak Buka",
  "Tutup Sementara",
  "Menunggu Verifikasi",
]);

function normalizeSellerStatus(raw: unknown): string {
  const s = cleanString(raw);
  if (s === "Aktif") return "Lapak Buka";
  if (s === "Nonaktif") return "Tutup Sementara";
  if (VALID_STATUSES.has(s)) return s;
  return "Lapak Buka";
}

function toSellerDto(row: {
  id: number;
  name: string;
  shop: string;
  block: string;
  status: string;
  phone: string;
  email: string;
  type: string;
  photo_url: string | null;
}) {
  return {
    id: row.id,
    name: row.name,
    shop: row.shop,
    block: row.block,
    status: row.status,
    phone: row.phone,
    email: row.email,
    type: row.type,
    photoUrl: row.photo_url,
  };
}

export async function GET(request: NextRequest) {
  const auth = await requireStaff(request);
  if ("response" in auth) return auth.response;

  const supabase = getSupabaseServerClient();
  const { data, error } = await supabase
    .from("Seller")
    .select("id, name, shop, block, status, phone, email, type, photo_url")
    .order("id", { ascending: false });

  if (error) return jsonError(error.message, 500);
  return NextResponse.json((data ?? []).map(toSellerDto));
}

export async function POST(request: NextRequest) {
  const auth = await requireStaff(request);
  if ("response" in auth) return auth.response;

  const rawBody: unknown = await request.json().catch(() => null);
  const errors: string[] = [];
  if (!isRecord(rawBody)) errors.push("Data penjual harus berupa objek.");
  const body = isRecord(rawBody) ? rawBody : {};

  const name = cleanString(body.name);
  const shop = cleanString(body.shop);
  const block = cleanString(body.block);
  const status = normalizeSellerStatus(body.status);
  const phone = cleanString(body.phone);
  const email = cleanString(body.email);
  const type = cleanString(body.type) || "Zona Kuliner";
  const photoUrl =
    typeof body.photoUrl === "string" && body.photoUrl.trim()
      ? body.photoUrl.trim()
      : null;

  if (name.length < 2 || name.length > 80) {
    errors.push("Nama penjual harus 2 sampai 80 karakter.");
  }
  if (shop.length < 2 || shop.length > 100) {
    errors.push("Nama lapak/toko harus 2 sampai 100 karakter.");
  }
  if (errors.length > 0) {
    return jsonError(errors[0], 400, errors);
  }

  const supabase = getSupabaseServerClient();
  const { data, error } = await supabase
    .from("Seller")
    .insert({
      name,
      shop,
      block,
      status,
      phone,
      email,
      type,
      photo_url: photoUrl,
    })
    .select("id, name, shop, block, status, phone, email, type, photo_url")
    .single();

  if (error) return jsonError(error.message, 500);

  await logActivity({
    userId: auth.user.id,
    userName: auth.user.name,
    userRole: auth.user.role,
    action: `Menambahkan penjual "${data.name}"`,
    status: "Success",
    details: `Lapak: ${data.shop}`,
    ipAddress: getClientIp(request),
  });

  return NextResponse.json(toSellerDto(data), { status: 201 });
}
