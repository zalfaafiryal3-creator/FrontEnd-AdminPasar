import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "../../../../lib/supabase-server";
import { getClientIp, logActivity } from "../../../../lib/server-activity";
import { jsonError, parsePositiveId, requireStaff } from "../../../../lib/server-auth";
import { parseStoreInput } from "../../../../lib/server-store-validation";
import { fetchStoreDetailDto, type DbStoreRow } from "../../../../lib/server-stores";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

const STORE_SELECT =
  "id, slug, name, ownerName, categoryId, zone, status, openTime, closeTime, establishedYear, phone, email, description, bannerUrl, logoUrl, sellerId, category:Category(id, name)";

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    const { id: key } = await context.params;
    const supabase = getSupabaseServerClient();

    let query = supabase
      .from("Store")
      .select(STORE_SELECT)
      .in("status", ["buka", "tutup"]);

    if (/^\d+$/.test(key)) {
      const id = parsePositiveId(key);
      if (id === null) return jsonError("ID toko tidak valid.", 400);
      query = query.eq("id", id);
    } else {
      if (key.length > 200 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(key)) {
        return jsonError("ID atau slug toko tidak valid.", 400);
      }
      query = query.eq("slug", key);
    }

    const { data: store, error } = await query.maybeSingle();
    if (error) return jsonError(error.message, 500);
    if (!store) return jsonError("Toko tidak ditemukan.", 404);

    return NextResponse.json(
      await fetchStoreDetailDto(supabase, store as unknown as DbStoreRow),
    );
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : "Terjadi kesalahan di server.",
      500,
    );
  }
}

export async function PUT(request: NextRequest, context: RouteContext) {
  const auth = await requireStaff(request);
  if ("response" in auth) return auth.response;

  const { id: rawId } = await context.params;
  const id = parsePositiveId(rawId);
  if (!id) return jsonError("ID tidak valid.", 400);

  try {
    const supabase = getSupabaseServerClient();
    const { data: existing, error: fetchError } = await supabase
      .from("Store")
      .select("id")
      .eq("id", id)
      .maybeSingle();

    if (fetchError) return jsonError(fetchError.message, 500);
    if (!existing) return jsonError("Toko tidak ditemukan.", 404);

    const user = auth.user;
    const rawBody: unknown = await request.json().catch(() => null);
    const { data, errors } = parseStoreInput(rawBody, "update");

    if (errors.length > 0) {
      return jsonError(errors[0], 400, errors);
    }

    if (user.role === "seller" && data.status !== undefined) {
      return jsonError("Status toko hanya dapat diubah oleh admin.", 403);
    }

    if (user.role !== "admin") {
      delete data.sellerId;
    }

    if (data.categoryId !== undefined) {
      const { data: category } = await supabase
        .from("Category")
        .select("id")
        .eq("id", data.categoryId)
        .maybeSingle();
      if (!category) return jsonError("Kategori tidak ditemukan.", 400);
    }

    const { products, ...fields } = data;
    if (products !== undefined) {
      const submittedIds = products.flatMap((p) => (p.id === undefined ? [] : [p.id]));
      if (submittedIds.length > 0) {
        const { count, error: countError } = await supabase
          .from("Product")
          .select("id", { count: "exact", head: true })
          .eq("storeId", id)
          .in("id", submittedIds);
        if (countError) return jsonError(countError.message, 500);
        if ((count ?? 0) !== submittedIds.length) {
          return jsonError("Salah satu produk tidak terdaftar pada toko ini.", 400);
        }
      }

      // Hapus produk yang dihilangkan
      if (submittedIds.length > 0) {
        const { error: delError } = await supabase
          .from("Product")
          .delete()
          .eq("storeId", id)
          .not("id", "in", `(${submittedIds.join(",")})`);
        if (delError) return jsonError(delError.message, 500);
      } else {
        const { error: delError } = await supabase
          .from("Product")
          .delete()
          .eq("storeId", id);
        if (delError) return jsonError(delError.message, 500);
      }

      // Update produk ber-ID
      for (const product of products) {
        if (product.id === undefined) continue;
        const { error: updProdError } = await supabase
          .from("Product")
          .update({
            name: product.name,
            price: product.price,
            description: product.description,
            photoUrl: product.photoUrl,
          })
          .eq("id", product.id)
          .eq("storeId", id);
        if (updProdError) return jsonError(updProdError.message, 500);
      }

      // Tambah produk baru
      const newProducts = products.filter((p) => p.id === undefined);
      if (newProducts.length > 0) {
        const { error: insProdError } = await supabase.from("Product").insert(
          newProducts.map((p) => ({
            storeId: id,
            name: p.name,
            price: p.price,
            description: p.description,
            photoUrl: p.photoUrl,
          })),
        );
        if (insProdError) return jsonError(insProdError.message, 500);
      }
    }

    let updatedRow: DbStoreRow | null = null;
    if (Object.keys(fields).length > 0) {
      const { data: updated, error: updError } = await supabase
        .from("Store")
        .update(fields)
        .eq("id", id)
        .select(STORE_SELECT)
        .single();

      if (updError) {
        if (updError.code === "23503") {
          return jsonError("Data terkait (penjual atau kategori) tidak ditemukan.", 400);
        }
        return jsonError(updError.message, 500);
      }
      updatedRow = updated as unknown as DbStoreRow;
    } else {
      const { data: fetched, error: refetchError } = await supabase
        .from("Store")
        .select(STORE_SELECT)
        .eq("id", id)
        .single();
      if (refetchError) return jsonError(refetchError.message, 500);
      updatedRow = fetched as unknown as DbStoreRow;
    }

    await logActivity({
      userId: auth.user.id,
      userName: auth.user.name,
      userRole: auth.user.role,
      action: `Memperbarui toko "${updatedRow.name}"`,
      status: "Update",
      details: `Toko ID ${id}`,
      ipAddress: getClientIp(request),
    });

    return NextResponse.json(await fetchStoreDetailDto(supabase, updatedRow));
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : "Terjadi kesalahan di server.",
      500,
    );
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const auth = await requireStaff(request);
  if ("response" in auth) return auth.response;

  const { id: rawId } = await context.params;
  const id = parsePositiveId(rawId);
  if (!id) return jsonError("ID tidak valid.", 400);

  const supabase = getSupabaseServerClient();
  const { data: deleted, error } = await supabase
    .from("Store")
    .delete()
    .eq("id", id)
    .select("id, name")
    .maybeSingle();

  if (error) return jsonError(error.message, 500);
  if (!deleted) return jsonError("Toko tidak ditemukan.", 404);

  await logActivity({
    userId: auth.user.id,
    userName: auth.user.name,
    userRole: auth.user.role,
    action: `Menghapus toko "${deleted.name}"`,
    status: "Success",
    details: `Toko ID ${id} dihapus`,
    ipAddress: getClientIp(request),
  });

  return NextResponse.json({ message: "Toko dihapus." });
}
