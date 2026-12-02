import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "../../../../lib/supabase-server";
import { getClientIp, logActivity } from "../../../../lib/server-activity";
import {
  cleanString,
  isRecord,
  jsonError,
  parsePositiveId,
  requireStaff,
} from "../../../../lib/server-auth";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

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

export async function PUT(request: NextRequest, context: RouteContext) {
  const auth = await requireStaff(request);
  if ("response" in auth) return auth.response;

  const { id: rawId } = await context.params;
  const id = parsePositiveId(rawId);
  if (id === null) return jsonError("ID penjual tidak valid.", 400);

  const rawBody: unknown = await request.json().catch(() => null);
  const errors: string[] = [];
  if (!isRecord(rawBody)) errors.push("Data penjual harus berupa objek.");
  const body = isRecord(rawBody) ? rawBody : {};

  const data: {
    name?: string;
    shop?: string;
    block?: string;
    status?: string;
    phone?: string;
    email?: string;
    type?: string;
    photo_url?: string | null;
    updatedAt: string;
  } = { updatedAt: new Date().toISOString() };

  if (body.name !== undefined) {
    const name = cleanString(body.name);
    if (name.length < 2 || name.length > 80) {
      errors.push("Nama penjual harus 2 sampai 80 karakter.");
    } else {
      data.name = name;
    }
  }
  if (body.shop !== undefined) {
    const shop = cleanString(body.shop);
    if (shop.length < 2 || shop.length > 100) {
      errors.push("Nama lapak/toko harus 2 sampai 100 karakter.");
    } else {
      data.shop = shop;
    }
  }
  if (body.block !== undefined) data.block = cleanString(body.block);
  if (body.status !== undefined) data.status = normalizeSellerStatus(body.status);
  if (body.phone !== undefined) data.phone = cleanString(body.phone);
  if (body.email !== undefined) data.email = cleanString(body.email);
  if (body.type !== undefined) data.type = cleanString(body.type) || "Zona Kuliner";
  if (body.photoUrl !== undefined) {
    data.photo_url =
      typeof body.photoUrl === "string" && body.photoUrl.trim()
        ? body.photoUrl.trim()
        : null;
  }

  if (errors.length > 0) {
    return jsonError(errors[0], 400, errors);
  }

  const supabase = getSupabaseServerClient();
  const { data: seller, error } = await supabase
    .from("Seller")
    .update(data)
    .eq("id", id)
    .select("id, name, shop, block, status, phone, email, type, photo_url")
    .maybeSingle();

  if (error) return jsonError(error.message, 500);
  if (!seller) return jsonError("Penjual tidak ditemukan.", 404);

  await logActivity({
    userId: auth.user.id,
    userName: auth.user.name,
    userRole: auth.user.role,
    action: `Memperbarui penjual "${seller.name}"`,
    status: "Update",
    details: `Lapak: ${seller.shop}`,
    ipAddress: getClientIp(request),
  });

  return NextResponse.json(toSellerDto(seller));
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const auth = await requireStaff(request);
  if ("response" in auth) return auth.response;

  const { id: rawId } = await context.params;
  const id = parsePositiveId(rawId);
  if (id === null) return jsonError("ID penjual tidak valid.", 400);

  const supabase = getSupabaseServerClient();
  const { data: deleted, error } = await supabase
    .from("Seller")
    .delete()
    .eq("id", id)
    .select("id, name, shop")
    .maybeSingle();

  if (error) return jsonError(error.message, 500);
  if (!deleted) return jsonError("Penjual tidak ditemukan.", 404);

  await logActivity({
    userId: auth.user.id,
    userName: auth.user.name,
    userRole: auth.user.role,
    action: `Menghapus penjual "${deleted.name}"`,
    status: "Success",
    details: `Lapak: ${deleted.shop} dihapus`,
    ipAddress: getClientIp(request),
  });

  return NextResponse.json({ message: "Penjual dihapus." });
}
