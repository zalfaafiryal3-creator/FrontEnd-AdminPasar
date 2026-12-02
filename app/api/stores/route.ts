import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "../../../lib/supabase-server";
import { getClientIp, logActivity } from "../../../lib/server-activity";
import { jsonError, parsePositiveId, requireStaff } from "../../../lib/server-auth";
import { parseStoreInput, slugify, STORE_STATUSES } from "../../../lib/server-store-validation";
import {
  fetchStoreDetailDto,
  toStoreDtos,
  uniqueSlug,
  type DbStoreRow,
} from "../../../lib/server-stores";

export const runtime = "nodejs";

const STORE_SELECT =
  "id, slug, name, ownerName, categoryId, zone, status, openTime, closeTime, establishedYear, phone, email, description, bannerUrl, logoUrl, sellerId, category:Category(id, name)";

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const q = (searchParams.get("q") ?? "").trim();
    const category = (searchParams.get("category") ?? "").trim();

    if (q.length > 100) return jsonError("Pencarian maksimal 100 karakter.", 400);
    if (category.length > 80) return jsonError("Kategori maksimal 80 karakter.", 400);

    const supabase = getSupabaseServerClient();
    let query = supabase
      .from("Store")
      .select(STORE_SELECT)
      .in("status", ["buka", "tutup"])
      .order("id", { ascending: true })
      .limit(200);

    if (q) {
      const safeQ = q.replace(/[,()]/g, " ").trim();
      if (safeQ) {
        query = query.or(
          `name.ilike.%${safeQ}%,ownerName.ilike.%${safeQ}%,zone.ilike.%${safeQ}%`,
        );
      }
    }

    if (category) {
      if (/^\d+$/.test(category)) {
        const categoryId = parsePositiveId(category);
        if (categoryId === null) return jsonError("ID kategori tidak valid.", 400);
        query = query.eq("categoryId", categoryId);
      } else {
        const { data: cat } = await supabase
          .from("Category")
          .select("id")
          .eq("name", category)
          .maybeSingle();
        if (!cat) return NextResponse.json([]);
        query = query.eq("categoryId", cat.id);
      }
    }

    const { data, error } = await query;
    if (error) return jsonError(error.message, 500);

    return NextResponse.json(
      await toStoreDtos(supabase, (data ?? []) as unknown as DbStoreRow[]),
    );
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : "Terjadi kesalahan di server.",
      500,
    );
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireStaff(request);
  if ("response" in auth) return auth.response;

  try {
    const rawBody: unknown = await request.json().catch(() => null);
    const { data, errors } = parseStoreInput(rawBody, "create");

    if (errors.length > 0) {
      return jsonError(errors[0], 400, errors);
    }

    const user = auth.user;
    const isAdmin = user.role === "admin";
    const supabase = getSupabaseServerClient();

    const { data: category, error: catError } = await supabase
      .from("Category")
      .select("id")
      .eq("id", data.categoryId!)
      .maybeSingle();

    if (catError) return jsonError(catError.message, 500);
    if (!category) return jsonError("Kategori tidak ditemukan.", 400);

    const status =
      isAdmin && data.status && (STORE_STATUSES as readonly string[]).includes(data.status)
        ? data.status
        : isAdmin
          ? "buka"
          : "menunggu_verifikasi";
    const sellerId = isAdmin ? data.sellerId ?? null : user.id;
    const slug = await uniqueSlug(supabase, slugify(data.name!));

    const { data: created, error: createError } = await supabase
      .from("Store")
      .insert({
        slug,
        name: data.name!,
        ownerName: data.ownerName ?? "",
        categoryId: data.categoryId!,
        zone: data.zone ?? "",
        status,
        openTime: data.openTime === undefined ? "06:00" : data.openTime,
        closeTime: data.closeTime === undefined ? "17:00" : data.closeTime,
        establishedYear: data.establishedYear ?? null,
        phone: data.phone ?? "",
        email: data.email ?? "",
        description: data.description ?? "",
        bannerUrl: data.bannerUrl ?? null,
        logoUrl: data.logoUrl ?? null,
        sellerId,
      })
      .select(STORE_SELECT)
      .single();

    if (createError) {
      if (createError.code === "23503") {
        return jsonError("Data terkait (penjual atau kategori) tidak ditemukan.", 400);
      }
      return jsonError(createError.message, 500);
    }

    if (data.products && data.products.length > 0) {
      const { error: prodError } = await supabase.from("Product").insert(
        data.products.map((product) => ({
          storeId: created.id,
          name: product.name,
          price: product.price,
          description: product.description,
          photoUrl: product.photoUrl,
        })),
      );
      if (prodError) return jsonError(prodError.message, 500);
    }

    await logActivity({
      userId: auth.user.id,
      userName: auth.user.name,
      userRole: auth.user.role,
      action: `Menambahkan toko "${created.name}"`,
      status: "Success",
      details: `Status: ${status}`,
      ipAddress: getClientIp(request),
    });

    return NextResponse.json(
      await fetchStoreDetailDto(supabase, created as unknown as DbStoreRow),
      { status: 201 },
    );
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : "Terjadi kesalahan di server.",
      500,
    );
  }
}
