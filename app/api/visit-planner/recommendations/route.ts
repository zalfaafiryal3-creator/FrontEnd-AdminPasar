import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "../../../../lib/supabase-server";

export const runtime = "nodejs";

type TastePreference = "manis" | "pedas" | "asin" | "gurih";
const VALID_TASTES: readonly TastePreference[] = ["manis", "pedas", "asin", "gurih"];

const NON_CULINARY_CATEGORIES = new Set([
  "sembako & perabotan",
  "sembako",
  "mainan & baju",
  "mainan",
  "pakaian",
  "daging & ikan",
  "sayur & buah",
]);

const TASTE_PATTERNS: Record<TastePreference, RegExp> = {
  manis: /(manis|gula|kue|lumpur|klepon|kismis|bikang|legit|cokelat|madu|pisang|selai|sirup|sweet|karamel|bolu|puding)/i,
  pedas: /(pedas|pedes|sambal|sambel|cabe|cabai|mercon|balado|rica|rawit|geprek|chili|spicy|level)/i,
  asin: /(asin|garam|gurih|keripik|teri|keju|telur asin|tahu|tempe|salted|salty)/i,
  gurih: /(gurih|savory|ayam|daging|kaldu|keju|bakso|pangsit|mie|lemper|bakar|goreng|kuah|santan|bawang|rendang|soto|rawon)/i,
};

type ProductDto = {
  id: number;
  name: string;
  price: number;
  description: string;
  photoUrl?: string | null;
};

type StoreRow = {
  id: number;
  name: string;
  zone: string;
  category?: { name: string } | { name: string }[] | null;
};

function parseAvailableTime(value: unknown): { minutes: number; label: string } | null {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    const minutes = Math.round(value);
    const label =
      minutes >= 120 ? "2 Jam +" : minutes >= 60 ? "1 Jam" : `${minutes} Menit`;
    return { minutes, label };
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const hourMatch = trimmed.match(/^(\d+)\s*jam/i);
    if (hourMatch) {
      const hours = parseInt(hourMatch[1], 10);
      if (hours > 0) {
        return {
          minutes: hours * 60,
          label: hours >= 2 ? "2 Jam +" : `${hours} Jam`,
        };
      }
    }
    const minMatch = trimmed.match(/^(\d+)\s*menit/i);
    if (minMatch) {
      const minutes = parseInt(minMatch[1], 10);
      if (minutes > 0) return { minutes, label: `${minutes} Menit` };
    }
    const numeric = Number(trimmed);
    if (!Number.isNaN(numeric) && numeric > 0) {
      const minutes = Math.round(numeric);
      const label =
        minutes >= 120 ? "2 Jam +" : minutes >= 60 ? "1 Jam" : `${minutes} Menit`;
      return { minutes, label };
    }
  }
  return null;
}

function parseBudget(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) && value > 0 ? Math.round(value) : null;
  }
  if (typeof value === "string") {
    const clean = value.replace(/[^0-9]/g, "");
    if (!clean) return null;
    const num = parseInt(clean, 10);
    return !Number.isNaN(num) && num > 0 ? num : null;
  }
  return null;
}

function capitalize(text: string): string {
  return text ? text.charAt(0).toUpperCase() + text.slice(1).toLowerCase() : "";
}

export async function POST(request: NextRequest) {
  try {
    const rawBody: unknown = await request.json().catch(() => null);
    if (!rawBody || typeof rawBody !== "object") {
      return NextResponse.json(
        {
          success: false,
          message: "Validasi input gagal.",
          errors: ["Data request harus berupa objek JSON."],
        },
        { status: 400 },
      );
    }

    const raw = rawBody as Record<string, unknown>;
    const errors: string[] = [];
    const parsedTime = parseAvailableTime(raw.availableTime);
    if (!parsedTime) {
      errors.push(
        "Waktu kunjungan wajib diisi dengan nilai yang valid (pilihan: 30 Menit, 1 Jam, 2 Jam + atau angka menit).",
      );
    }

    const rawTaste =
      typeof raw.tastePreference === "string"
        ? raw.tastePreference.trim().toLowerCase()
        : "";
    if (!rawTaste) {
      errors.push("Preferensi rasa wajib diisi.");
    } else if (!VALID_TASTES.includes(rawTaste as TastePreference)) {
      errors.push(
        "Preferensi rasa harus sesuai pilihan yang tersedia (Manis, Pedas, Asin, atau Gurih).",
      );
    }

    const parsedBudget = parseBudget(raw.budget);
    if (raw.budget === undefined || raw.budget === null || raw.budget === "") {
      errors.push("Budget tidak boleh kosong.");
    } else if (parsedBudget === null || parsedBudget <= 0) {
      errors.push("Budget harus berupa angka positif.");
    } else if (parsedBudget < 10000) {
      errors.push("Budget minimal adalah Rp10.000.");
    } else if (parsedBudget > 120000) {
      errors.push("Budget maksimal adalah Rp120.000.");
    } else if (parsedBudget % 5000 !== 0) {
      errors.push("Budget harus berupa kelipatan Rp5.000.");
    }

    if (errors.length > 0) {
      return NextResponse.json(
        { success: false, message: "Validasi input gagal.", errors },
        { status: 400 },
      );
    }

    const availableTime = parsedTime!.minutes;
    const tastePreference = rawTaste as TastePreference;
    const budget = parsedBudget!;
    const title = `Rute ${parsedTime!.label}, ${capitalize(tastePreference)} & Hemat`;

    const supabase = getSupabaseServerClient();
    const { data: storeRows, error: storeError } = await supabase
      .from("Store")
      .select("id, name, zone, category:Category(name)")
      .eq("status", "buka")
      .order("id", { ascending: true });

    if (storeError) throw new Error(storeError.message);

    const culinaryStores = ((storeRows ?? []) as unknown as StoreRow[])
      .map((s) => {
        const catObj = Array.isArray(s.category) ? s.category[0] : s.category;
        return {
          id: s.id,
          name: s.name,
          zone: s.zone,
          categoryName: catObj?.name ?? "",
        };
      })
      .filter((s) => !NON_CULINARY_CATEGORIES.has(s.categoryName.trim().toLowerCase()));

    if (culinaryStores.length === 0) {
      return NextResponse.json({
        success: true,
        message:
          "Rekomendasi belum dapat dibuat karena data katalog toko atau produk belum tersedia di pasar.",
        data: {
          title,
          budget,
          totalEstimatedCost: 0,
          remainingBudget: budget,
          totalEstimatedTime: 0,
          stops: [],
        },
      });
    }

    const { data: productRows, error: prodError } = await supabase
      .from("Product")
      .select("id, storeId, name, price, description, photoUrl")
      .in(
        "storeId",
        culinaryStores.map((s) => s.id),
      )
      .order("price", { ascending: true });

    if (prodError) throw new Error(prodError.message);

    const productsByStore = new Map<number, ProductDto[]>();
    for (const p of productRows ?? []) {
      const list = productsByStore.get(p.storeId) ?? [];
      list.push({
        id: p.id,
        name: p.name,
        price: p.price,
        description: p.description ?? "",
        photoUrl: p.photoUrl ?? null,
      });
      productsByStore.set(p.storeId, list);
    }

    const tasteRegex = TASTE_PATTERNS[tastePreference];
    type ScoredProduct = ProductDto & { score: number };
    type ScoredStore = {
      store: (typeof culinaryStores)[number];
      matchingProducts: ScoredProduct[];
      minPrice: number;
    };

    const eligibleStores: ScoredStore[] = [];
    for (const store of culinaryStores) {
      const products = productsByStore.get(store.id) ?? [];
      const matched: ScoredProduct[] = [];
      for (const prod of products) {
        let score = 0;
        if (tasteRegex.test(prod.name)) score += 5;
        if (tasteRegex.test(prod.description)) score += 3;
        if (score > 0) matched.push({ ...prod, score });
      }
      if (matched.length > 0) {
        matched.sort((a, b) => b.score - a.score || a.price - b.price);
        eligibleStores.push({
          store,
          matchingProducts: matched,
          minPrice: matched[0].price,
        });
      }
    }

    if (eligibleStores.length === 0) {
      return NextResponse.json({
        success: true,
        message: `Tidak ditemukan toko atau produk yang sesuai dengan preferensi rasa '${tastePreference}'.`,
        data: {
          title,
          budget,
          totalEstimatedCost: 0,
          remainingBudget: budget,
          totalEstimatedTime: 0,
          stops: [],
        },
      });
    }

    let minStops = 1;
    let maxStops = 2;
    if (availableTime <= 35) {
      minStops = 1;
      maxStops = Math.min(2, Math.max(1, Math.floor(availableTime / 15)));
    } else if (availableTime <= 75) {
      minStops = 2;
      maxStops = Math.min(4, Math.max(2, Math.floor(availableTime / 15)));
    } else {
      minStops = 3;
      maxStops = Math.min(5, Math.max(3, Math.floor(availableTime / 20)));
    }

    type StoreOffer = {
      store: (typeof culinaryStores)[number];
      products: ProductDto[];
      cost: number;
      tasteScore: number;
    };

    const storeMap = new Map<number, StoreOffer[]>();
    for (const item of eligibleStores) {
      const p1 = item.matchingProducts[0];
      const offers: StoreOffer[] = [
        {
          store: item.store,
          products: [p1],
          cost: p1.price,
          tasteScore: p1.score,
        },
      ];
      if (item.matchingProducts.length > 1) {
        const p2 = item.matchingProducts[1];
        const comboCost = p1.price + p2.price;
        if (comboCost <= budget) {
          offers.push({
            store: item.store,
            products: [p1, p2],
            cost: comboCost,
            tasteScore: p1.score + p2.score + 2,
          });
        }
      }
      storeMap.set(item.store.id, offers);
    }

    const uniqueStoreIds = Array.from(storeMap.keys());
    let bestRoute: { offers: StoreOffer[]; totalCost: number; score: number } | null = null;

    function search(
      startIndex: number,
      currentOffers: StoreOffer[],
      currentCost: number,
      currentTasteScore: number,
    ) {
      const count = currentOffers.length;
      if (count > 0 && currentCost <= budget) {
        const utilization = currentCost / budget;
        const stopFitness = count >= minStops && count <= maxStops ? 25 : -10;
        const score =
          utilization * 150 + currentTasteScore * 5 + stopFitness + count * 15;
        if (!bestRoute || score > bestRoute.score) {
          bestRoute = { offers: [...currentOffers], totalCost: currentCost, score };
        }
      }
      if (count >= maxStops) return;
      for (let i = startIndex; i < uniqueStoreIds.length; i++) {
        const offers = storeMap.get(uniqueStoreIds[i]) ?? [];
        for (const offer of offers) {
          if (currentCost + offer.cost <= budget) {
            currentOffers.push(offer);
            search(
              i + 1,
              currentOffers,
              currentCost + offer.cost,
              currentTasteScore + offer.tasteScore,
            );
            currentOffers.pop();
          }
        }
      }
    }

    search(0, [], 0, 0);

    const matched = bestRoute as { offers: StoreOffer[]; totalCost: number } | null;
    if (!matched || matched.offers.length === 0) {
      const lowestPrice = Math.min(...eligibleStores.map((e) => e.minPrice));
      return NextResponse.json({
        success: true,
        message: `Budget Rp${budget.toLocaleString("id-ID")} belum mencukupi. Produk rasa ${tastePreference} terendah mulai dari Rp${lowestPrice.toLocaleString("id-ID")}. Coba tingkatkan budget Anda.`,
        data: {
          title,
          budget,
          totalEstimatedCost: 0,
          remainingBudget: budget,
          totalEstimatedTime: 0,
          stops: [],
        },
      });
    }

    const selected = [...matched.offers].sort((a, b) => {
      const zA = (a.store.zone || "").toUpperCase();
      const zB = (b.store.zone || "").toUpperCase();
      if (zA < zB) return -1;
      if (zA > zB) return 1;
      return a.cost - b.cost;
    });

    const totalStopsCount = selected.length;
    const baseTime = Math.max(
      15,
      Math.min(30, Math.floor(availableTime / totalStopsCount)),
    );
    const allocatedTimeTotal = Math.min(availableTime, baseTime * totalStopsCount);
    const tasteLabel = capitalize(tastePreference);

    const stops = selected.map((offer, index) => {
      const order = index + 1;
      const stopTime =
        index === totalStopsCount - 1
          ? allocatedTimeTotal - baseTime * (totalStopsCount - 1)
          : baseTime;
      const productNames = offer.products.map((p) => p.name).join(", ");
      const zoneText = offer.store.zone ? ` di area ${offer.store.zone}` : "";
      const reason =
        totalStopsCount === 1
          ? `Rekomendasi utama di ${offer.store.name}${zoneText} menyajikan ${productNames} dengan cita rasa ${tasteLabel} khas yang pas di kantong.`
          : order === 1
            ? `Pemberhentian awal di ${offer.store.name}${zoneText} untuk menikmati ${productNames} dengan cita rasa ${tasteLabel} favorit.`
            : order === totalStopsCount
              ? `Penutup rute yang pas di ${offer.store.name} untuk melengkapi petualangan rasa ${tasteLabel} dengan ${productNames}.`
              : `Pemberhentian ke-${order} di ${offer.store.name} dengan pilihan ${productNames} bercita rasa ${tasteLabel} yang lezat.`;

      return {
        order,
        storeId: offer.store.id,
        storeName: offer.store.name,
        category: offer.store.categoryName,
        zone: offer.store.zone || "Pasar Oro-Oro Dowo",
        products: offer.products,
        estimatedCost: offer.cost,
        estimatedTime: stopTime,
        reason,
      };
    });

    const totalEstimatedCost = stops.reduce((sum, s) => sum + s.estimatedCost, 0);
    const totalEstimatedTime = stops.reduce((sum, s) => sum + s.estimatedTime, 0);

    return NextResponse.json({
      success: true,
      message: "Rekomendasi rute berhasil dibuat",
      data: {
        title,
        budget,
        totalEstimatedCost,
        remainingBudget: budget - totalEstimatedCost,
        totalEstimatedTime,
        stops,
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        message: "Terjadi kegagalan pada server saat memproses rekomendasi rute.",
        error: error instanceof Error ? error.message : "Internal Server Error",
      },
      { status: 500 },
    );
  }
}
