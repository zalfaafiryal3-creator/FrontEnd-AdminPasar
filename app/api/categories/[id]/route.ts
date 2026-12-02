import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "../../../../lib/supabase-server";
import { getClientIp, logActivity } from "../../../../lib/server-activity";
import {
  cleanString,
  isRecord,
  jsonError,
  parsePositiveId,
  requireAdmin,
} from "../../../../lib/server-auth";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

export async function PUT(request: NextRequest, context: RouteContext) {
  const auth = await requireAdmin(request);
  if ("response" in auth) return auth.response;

  const { id: rawId } = await context.params;
  const id = parsePositiveId(rawId);
  if (id === null) return jsonError("ID tidak valid.", 400);

  const rawBody: unknown = await request.json().catch(() => null);
  const errors: string[] = [];
  if (!isRecord(rawBody)) errors.push("Data kategori harus berupa objek.");
  const body = isRecord(rawBody) ? rawBody : {};
  const name = cleanString(body.name);

  if (typeof body.name !== "string" || name.length < 2 || name.length > 40) {
    errors.push("Nama kategori harus 2 sampai 40 karakter.");
  }
  if (errors.length > 0) {
    return jsonError(errors[0], 400, errors);
  }

  const supabase = getSupabaseServerClient();
  const { data: row, error } = await supabase
    .from("Category")
    .update({ name })
    .eq("id", id)
    .select("id, name")
    .maybeSingle();

  if (error) {
    if (error.code === "23505") return jsonError("Nama kategori sudah ada.", 409);
    return jsonError(error.message, 500);
  }
  if (!row) return jsonError("Kategori tidak ditemukan.", 404);

  const { count } = await supabase
    .from("Store")
    .select("id", { count: "exact", head: true })
    .eq("categoryId", id);

  await logActivity({
    userId: auth.user.id,
    userName: auth.user.name,
    userRole: auth.user.role,
    action: `Memperbarui kategori "${row.name}"`,
    status: "Update",
    details: `Kategori ID ${id}`,
    ipAddress: getClientIp(request),
  });

  return NextResponse.json({
    id: row.id,
    name: row.name,
    storeCount: count ?? 0,
  });
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const auth = await requireAdmin(request);
  if ("response" in auth) return auth.response;

  const { id: rawId } = await context.params;
  const id = parsePositiveId(rawId);
  if (id === null) return jsonError("ID tidak valid.", 400);

  const supabase = getSupabaseServerClient();
  const { count: used, error: countError } = await supabase
    .from("Store")
    .select("id", { count: "exact", head: true })
    .eq("categoryId", id);

  if (countError) return jsonError(countError.message, 500);
  if ((used ?? 0) > 0) {
    return jsonError(`Kategori masih dipakai ${used} toko.`, 409);
  }

  const { data: deleted, error } = await supabase
    .from("Category")
    .delete()
    .eq("id", id)
    .select("id, name")
    .maybeSingle();

  if (error) return jsonError(error.message, 500);
  if (!deleted) return jsonError("Kategori tidak ditemukan.", 404);

  await logActivity({
    userId: auth.user.id,
    userName: auth.user.name,
    userRole: auth.user.role,
    action: `Menghapus kategori "${deleted.name}"`,
    status: "Success",
    details: `Kategori ID ${id} dihapus`,
    ipAddress: getClientIp(request),
  });

  return NextResponse.json({ message: "Kategori dihapus." });
}
