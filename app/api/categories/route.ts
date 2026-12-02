import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "../../../lib/supabase-server";
import { getClientIp, logActivity } from "../../../lib/server-activity";
import {
  cleanString,
  isRecord,
  jsonError,
  requireAdmin,
} from "../../../lib/server-auth";

export const runtime = "nodejs";

export async function GET() {
  try {
    const supabase = getSupabaseServerClient();
    const [{ data: categories, error: catError }, { data: stores, error: storeError }] =
      await Promise.all([
        supabase.from("Category").select("id, name").order("id", { ascending: true }),
        supabase.from("Store").select("categoryId"),
      ]);

    if (catError) return jsonError(catError.message, 500);
    if (storeError) return jsonError(storeError.message, 500);

    const counts = new Map<number, number>();
    for (const store of stores ?? []) {
      if (typeof store.categoryId === "number") {
        counts.set(store.categoryId, (counts.get(store.categoryId) ?? 0) + 1);
      }
    }

    return NextResponse.json(
      (categories ?? []).map((c) => ({
        id: c.id,
        name: c.name,
        storeCount: counts.get(c.id) ?? 0,
      })),
    );
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : "Terjadi kesalahan di server.",
      500,
    );
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireAdmin(request);
  if ("response" in auth) return auth.response;

  try {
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
      .insert({ name })
      .select("id, name")
      .single();

    if (error) {
      if (error.code === "23505") {
        return jsonError("Nama kategori sudah ada.", 409);
      }
      return jsonError(error.message, 500);
    }

    await logActivity({
      userId: auth.user.id,
      userName: auth.user.name,
      userRole: auth.user.role,
      action: `Menambahkan kategori "${row.name}"`,
      status: "Success",
      details: `Kategori ID ${row.id}`,
      ipAddress: getClientIp(request),
    });

    return NextResponse.json(
      { id: row.id, name: row.name, storeCount: 0 },
      { status: 201 },
    );
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : "Terjadi kesalahan di server.",
      500,
    );
  }
}
