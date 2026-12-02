import type { SupabaseClient } from "@supabase/supabase-js";
import { cleanString, isRecord } from "./server-auth";

export const PROMO_STATUSES = [
  "Sedang Berlangsung",
  "Akan Datang",
  "Setiap Akhir Pekan",
  "Hari Pasaran Khusus",
  "Hampir Habis",
  "Ditangguhkan",
] as const;

export const PERIOD_TYPES = ["range", "days", "specific"] as const;

export type PromotionRow = {
  id: number;
  title: string;
  store: string;
  store_id: number | null;
  owner: string;
  category: string;
  description: string;
  banner_image: string | null;
  status: string;
  period_type: string;
  period_display: string;
  operating_hours: string;
  terms: string;
  code: string;
  quota: string;
  discount_type: string;
  previous_status: string | null;
  createdAt: string;
  updatedAt: string;
};

export type PromotionInputData = {
  title: string;
  store: string;
  owner: string;
  category: string;
  description: string;
  bannerImage: string | null;
  status: string;
  periodType: string;
  periodDisplay: string;
  operatingHours: string;
  terms: string;
  code: string;
  quota: string;
  discountType: string;
};

export function toPromotionDto(promotion: PromotionRow, canManage?: boolean) {
  return {
    id: promotion.id,
    title: promotion.title,
    store: promotion.store,
    owner: promotion.owner,
    category: promotion.category,
    description: promotion.description,
    bannerImage: promotion.banner_image,
    status: promotion.status,
    periodType: promotion.period_type,
    periodDisplay: promotion.period_display,
    operatingHours: promotion.operating_hours,
    terms: promotion.terms,
    code: promotion.code,
    quota: promotion.quota,
    discountType: promotion.discount_type,
    createdAt: promotion.createdAt,
    ...(canManage === undefined ? {} : { canManage }),
  };
}

export function parsePromotionInput(
  input: unknown,
  partial = false,
): { data?: Partial<PromotionInputData>; error?: string } {
  if (!isRecord(input)) return { error: "Data promo tidak valid." };
  const body = input;

  let error: string | undefined;
  function readText(
    field: string,
    max: number,
    required = false,
    fallback = "",
  ): string | undefined {
    if (partial && !(field in body)) return undefined;
    const text = cleanString(body[field]);
    if (required && !text) error = `${field} wajib diisi.`;
    else if (text.length > max) error = `${field} maksimal ${max} karakter.`;
    return text || fallback;
  }

  const title = readText("title", 100, true);
  const store = readText("store", 100, true);
  const owner = readText("owner", 100, false, "Pedagang Pasar");
  const category = readText("category", 100, true);
  const description = readText("description", 2000, true);
  const status = readText("status", 40, true);
  const periodType = readText("periodType", 20, true);
  const periodDisplay = readText("periodDisplay", 120, true);
  const operatingHours = readText("operatingHours", 120, true);
  const terms = readText("terms", 1000, false, "");
  const code = readText("code", 40, false, "");
  const quota = readText("quota", 40, false, "0 / 100");
  const discountType = readText("discountType", 60, false, "");

  let bannerImage: string | null | undefined;
  if (!partial || "bannerImage" in input) {
    const rawBanner = body.bannerImage;
    if (rawBanner === null || rawBanner === "") bannerImage = null;
    else {
      bannerImage = cleanString(rawBanner);
      if (typeof rawBanner !== "string") error = "bannerImage harus berupa URL atau null.";
      else if (bannerImage.length > 2000) error = "bannerImage maksimal 2000 karakter.";
    }
  }

  if (
    status &&
    !PROMO_STATUSES.includes(status as (typeof PROMO_STATUSES)[number]) &&
    !(partial && status === "Aktif")
  ) {
    error = "Status promo tidak valid.";
  }
  if (periodType && !PERIOD_TYPES.includes(periodType as (typeof PERIOD_TYPES)[number])) {
    error = "Jenis periode promo tidak valid.";
  }
  if (error) return { error };

  if (!partial) {
    if (
      !title ||
      !store ||
      !category ||
      !description ||
      !status ||
      !periodType ||
      !periodDisplay ||
      !operatingHours
    ) {
      return { error: "Data promo belum lengkap." };
    }
    return {
      data: {
        title,
        store,
        owner: owner ?? "Pedagang Pasar",
        category,
        description,
        bannerImage: bannerImage ?? null,
        status,
        periodType,
        periodDisplay,
        operatingHours,
        terms: terms ?? "",
        code: code ?? "",
        quota: quota ?? "0 / 100",
        discountType: discountType ?? "",
      },
    };
  }

  const data: Partial<PromotionInputData> = {};
  if (title !== undefined) data.title = title;
  if (store !== undefined) data.store = store;
  if (owner !== undefined) data.owner = owner;
  if (category !== undefined) data.category = category;
  if (description !== undefined) data.description = description;
  if (bannerImage !== undefined) data.bannerImage = bannerImage;
  if (status !== undefined) data.status = status;
  if (periodType !== undefined) data.periodType = periodType;
  if (periodDisplay !== undefined) data.periodDisplay = periodDisplay;
  if (operatingHours !== undefined) data.operatingHours = operatingHours;
  if (terms !== undefined) data.terms = terms;
  if (code !== undefined) data.code = code;
  if (quota !== undefined) data.quota = quota;
  if (discountType !== undefined) data.discountType = discountType;

  if (Object.keys(data).length === 0) return { error: "Tidak ada perubahan promo." };
  return { data };
}

export async function findUniqueStoreId(
  supabase: SupabaseClient,
  name: string,
): Promise<number | null> {
  const { data } = await supabase
    .from("Store")
    .select("id")
    .eq("name", name)
    .limit(2);
  return data && data.length === 1 ? data[0].id : null;
}
