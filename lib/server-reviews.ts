import type { SupabaseClient } from "@supabase/supabase-js";
import { cleanString, isRecord } from "./server-auth";

export type ReviewType = "store" | "market";
export type ReviewFilter = "all" | "photo" | "5" | "4" | "1-3";

export function normalizeReviewFilter(value?: string | null): ReviewFilter {
  const normalized = (value ?? "all").trim().toLowerCase();
  switch (normalized) {
    case "photo":
    case "with_photo":
      return "photo";
    case "5":
    case "star_5":
      return "5";
    case "4":
    case "star_4":
      return "4";
    case "1-3":
    case "1_3":
    case "star_1_3":
    case "low":
      return "1-3";
    default:
      return "all";
  }
}

export async function resolvePublicStoreId(
  supabase: SupabaseClient,
  key: string,
): Promise<number | null> {
  if (!key) return null;
  if (/^\d+$/.test(key)) {
    const id = Number(key);
    if (!Number.isSafeInteger(id) || id <= 0) return null;
    const { data } = await supabase
      .from("Store")
      .select("id")
      .eq("id", id)
      .maybeSingle();
    return data?.id ?? null;
  }
  if (key.length > 200 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(key)) {
    return null;
  }
  const { data } = await supabase
    .from("Store")
    .select("id")
    .eq("slug", key)
    .maybeSingle();
  return data?.id ?? null;
}

export function validateReviewPayload(
  rawBody: unknown,
  type: ReviewType,
): {
  errors: string[];
  data?: {
    name: string;
    date: string;
    text: string;
    rating: number;
    overallRating: number;
    marketId: number | null;
    ratingCleanliness: number | null;
    ratingVariety: number | null;
    ratingHospitality: number | null;
    ratingParking: number | null;
    isPublic: boolean;
    isDeleted: boolean;
    photos: string[];
  };
} {
  const errors: string[] = [];
  if (!isRecord(rawBody)) {
    errors.push("Data ulasan harus berupa objek.");
    return { errors };
  }

  const body = rawBody;
  const text = cleanString(body.text);
  const name = cleanString(body.name) || "Anonim";
  const date = cleanString(body.date);
  const rating = body.rating;
  const ratingValue = typeof rating === "number" ? rating : Number.NaN;
  const rawOverall = body.overallRating ?? body.overall_rating;
  const overallRatingValue =
    typeof rawOverall === "number" && Number.isInteger(rawOverall)
      ? rawOverall
      : Number.NaN;
  const hasValidOverall =
    typeof rawOverall === "number" &&
    Number.isInteger(rawOverall) &&
    rawOverall >= 1 &&
    rawOverall <= 5;
  const rawMarketId =
    body.marketId !== undefined || body.market_id !== undefined
      ? Number(body.marketId ?? body.market_id)
      : undefined;
  const isPublic = body.isPublic ?? body.is_public ?? true;
  const isDeleted = body.isDeleted ?? body.is_deleted ?? false;
  const photos = Array.isArray(body.photos) ? body.photos : [];

  const parseAspect = (val: unknown): number | null => {
    if (typeof val !== "number" || !Number.isInteger(val) || val < 1 || val > 5) {
      return null;
    }
    return val;
  };

  if (typeof body.text !== "string" || !text) {
    errors.push("Ulasan wajib berupa teks dan tidak boleh kosong.");
  } else if (text.length > 1000) {
    errors.push("Ulasan maksimal 1000 karakter.");
  }

  if (body.name !== undefined && typeof body.name !== "string") {
    errors.push("Nama harus berupa teks.");
  } else if (name.length > 60) {
    errors.push("Nama maksimal 60 karakter.");
  }

  if (body.date !== undefined && typeof body.date !== "string") {
    errors.push("Tanggal ulasan harus berupa teks.");
  } else if (date.length > 100) {
    errors.push("Tanggal ulasan maksimal 100 karakter.");
  }

  if (
    typeof rating !== "number" ||
    !Number.isInteger(rating) ||
    rating < 1 ||
    rating > 5
  ) {
    errors.push("Rating harus berupa bilangan bulat 1 sampai 5.");
  }

  if (rawOverall !== undefined && !hasValidOverall) {
    errors.push("Overall rating harus berupa bilangan bulat 1 sampai 5.");
  }

  if (
    rawMarketId !== undefined &&
    (!Number.isInteger(rawMarketId) || rawMarketId <= 0)
  ) {
    errors.push("ID pasar tidak valid.");
  }

  if (typeof isPublic !== "boolean") {
    errors.push("Status publik harus berupa boolean.");
  }
  if (typeof isDeleted !== "boolean") {
    errors.push("Status dihapus harus berupa boolean.");
  }
  if (photos.some((entry) => typeof entry !== "string")) {
    errors.push("URL foto harus berupa string.");
  }

  if (errors.length > 0) {
    return { errors };
  }

  return {
    errors: [],
    data: {
      name,
      date,
      text,
      rating: ratingValue,
      overallRating: Number.isNaN(overallRatingValue)
        ? ratingValue
        : overallRatingValue,
      marketId: type === "market" ? (rawMarketId ?? null) : null,
      ratingCleanliness:
        type === "market"
          ? parseAspect(body.ratingCleanliness ?? body.rating_cleanliness)
          : null,
      ratingVariety:
        type === "market"
          ? parseAspect(body.ratingVariety ?? body.rating_variety)
          : null,
      ratingHospitality:
        type === "market"
          ? parseAspect(body.ratingHospitality ?? body.rating_hospitality)
          : null,
      ratingParking:
        type === "market"
          ? parseAspect(body.ratingParking ?? body.rating_parking)
          : null,
      isPublic: Boolean(isPublic),
      isDeleted: Boolean(isDeleted),
      photos: photos as string[],
    },
  };
}

export function roundAvg(values: Array<number | null | undefined>): number {
  const nums = values.filter(
    (v): v is number => typeof v === "number" && Number.isFinite(v),
  );
  if (nums.length === 0) return 0;
  const avg = nums.reduce((sum, v) => sum + v, 0) / nums.length;
  return Math.round(avg * 10) / 10;
}
