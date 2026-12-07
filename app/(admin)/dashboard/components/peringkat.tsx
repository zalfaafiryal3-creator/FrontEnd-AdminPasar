"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import LightbulbIcon from "../../../../components/LightbulbIcon";
import {
  getRecommendationsAdminData,
  type AdminRecommendationsData,
} from "../../../../lib/recommendation-api";

type RecommendationRankItem = {
  key: string;
  title: string;
  subtitle: string;
  typeLabel: string;
  sortOrder: number;
  isActive: boolean;
  score: number;
  photoUrl: string | null;
  updatedAtMs: number;
  updatedAtLabel: string;
};

function parseTimestampMs(value?: string): number {
  if (!value) return 0;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function formatUpdatedTime(value?: string): string {
  const ms = parseTimestampMs(value);
  if (!ms) return "Baru diperbarui";
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Jakarta",
  })
    .format(new Date(ms))
    .replace(".", ":");
}

function computeRecommendationScore(sortOrder: number, rating?: number): number {
  if (typeof rating === "number" && rating > 0) {
    return Math.min(100, Math.round(rating * 20));
  }
  return Math.max(70, 100 - Math.min(6, Math.max(0, sortOrder - 1)) * 5);
}

export default function Peringkat() {
  const [data, setData] = useState<AdminRecommendationsData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [dataError, setDataError] = useState("");

  const loadRecommendations = useCallback(async () => {
    try {
      const payload = await getRecommendationsAdminData();
      setData(payload);
      setDataError("");
    } catch (error: unknown) {
      setDataError(
        error instanceof Error
          ? error.message
          : "Daftar rekomendasi terbaru gagal dimuat.",
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRecommendations();
    const handleFocus = () => {
      void loadRecommendations();
    };
    window.addEventListener("focus", handleFocus);
    return () => window.removeEventListener("focus", handleFocus);
  }, [loadRecommendations]);

  const latestItems = useMemo<RecommendationRankItem[]>(() => {
    if (!data) return [];

    const storeItems: RecommendationRankItem[] = data.recommendedStores
      .filter((item) => item.isActive)
      .map((item) => {
        const ts = item.updatedAt || item.createdAt;
        return {
          key: `store-${item.id}`,
          title: item.storeName,
          subtitle: `${item.categoryName} • ${item.zone}`,
          typeLabel: "Toko Rekomendasi",
          sortOrder: item.sortOrder,
          isActive: item.isActive,
          score: computeRecommendationScore(item.sortOrder, item.rating),
          photoUrl: item.photoUrl,
          updatedAtMs: parseTimestampMs(ts),
          updatedAtLabel: formatUpdatedTime(ts),
        };
      });

    const productItems: RecommendationRankItem[] = [
      ...data.curatedProducts,
      ...data.featuredProducts,
    ]
      .filter((item) => item.isActive)
      .map((item) => {
        const ts = item.updatedAt || item.createdAt;
        return {
          key: `product-${item.id}`,
          title: item.productName,
          subtitle: `${item.storeName} • ${item.categoryName}`,
          typeLabel:
            item.section === "curated" ? "Rekomendasi Pilihan" : "Produk Pilihan",
          sortOrder: item.sortOrder,
          isActive: item.isActive,
          score: computeRecommendationScore(item.sortOrder),
          photoUrl: item.photoUrl,
          updatedAtMs: parseTimestampMs(ts),
          updatedAtLabel: formatUpdatedTime(ts),
        };
      });

    return [...storeItems, ...productItems]
      .sort(
        (a, b) =>
          b.updatedAtMs - a.updatedAtMs ||
          a.sortOrder - b.sortOrder ||
          a.title.localeCompare(b.title, "id"),
      )
      .slice(0, 3);
  }, [data]);

  return (
    <section className="min-w-0 rounded-xl bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[#C2DC80]/40 text-[#4B6515]">
            <LightbulbIcon size={16} />
          </span>
          <div className="min-w-0">
            <h2 className="m-0 text-sm font-semibold leading-tight text-[#181D1A]">
              Peringkat Terupdate Rekomendasi
            </h2>
            <p className="mt-0.5 mb-0 text-xs leading-normal text-[#414941]">
              3 daftar rekomendasi terbaru yang diperbarui di Kelola Rekomendasi
            </p>
          </div>
        </div>
        <Link
          href="/kelola-rekomendasi"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#C2DC80]/40 px-3 py-1.5 text-xs font-semibold text-[#204E2B] transition hover:bg-[#C2DC80]/70"
        >
          <span>Kelola Semua</span>
          <i className="fa-solid fa-arrow-right text-[10px]" aria-hidden="true" />
        </Link>
      </div>

      {dataError && (
        <p className="mt-3 rounded-lg bg-red-50 p-3 text-xs text-red-800" role="alert">
          {dataError}
        </p>
      )}

      <div className="mt-4 flex flex-col gap-3">
        {latestItems.map((item, index) => (
          <article
            className="relative flex flex-col gap-2.5 rounded-xl bg-[#F4F8EC] p-3.5 transition-colors hover:bg-[#EAF2DA]"
            key={item.key}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-3">
                <div className="relative shrink-0">
                  {item.photoUrl ? (
                    <Image
                      src={item.photoUrl}
                      alt={item.title}
                      width={40}
                      height={40}
                      unoptimized
                      className="h-10 w-10 rounded-full border border-[#DFE4DF] bg-white object-cover"
                    />
                  ) : (
                    <span className="grid h-10 w-10 place-items-center rounded-full bg-[#DFE4DF] text-sm text-[#4B6515]">
                      <i className="fa-solid fa-store" />
                    </span>
                  )}
                  <span
                    className={`absolute -bottom-1 -left-1 grid h-5 w-5 place-items-center rounded-full text-[11px] font-semibold ${
                      index === 0
                        ? "bg-[#204E2B] text-white"
                        : "bg-[#DFE4DF] text-[#181D1A]"
                    }`}
                  >
                    {index + 1}
                  </span>
                </div>
                <div className="min-w-0">
                  <strong className="block truncate text-sm font-semibold leading-snug text-[#181D1A]">
                    {item.title}
                  </strong>
                  <span className="block truncate text-xs text-[#414941]">
                    {item.subtitle}
                  </span>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-4 text-right">
                <div>
                  <span className="block text-[10px] font-semibold text-[#414941]">
                    {item.typeLabel}
                  </span>
                  <strong className="text-xs font-semibold text-[#181D1A]">
                    Urutan #{item.sortOrder}
                  </strong>{" "}
                  <span className="text-[11px] font-medium text-[#204E2B]">
                    • {item.updatedAtLabel}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] font-semibold text-[#204E2B]">
                    Skor
                  </span>
                  <strong className="text-sm font-bold text-[#204E2B]">
                    {item.score}%
                  </strong>
                </div>
              </div>
            </div>

            <div className="h-2 w-full overflow-hidden rounded-full bg-[#EBEFEA]">
              <div
                className="h-full rounded-full bg-[#FBBF24] transition-all"
                style={{ width: `${item.score}%` }}
              />
            </div>
          </article>
        ))}

        {!isLoading && !latestItems.length && !dataError && (
          <p className="rounded-lg bg-[#F4F8EC] p-4 text-center text-xs text-[#414941]">
            Belum ada rekomendasi aktif yang ditambahkan di menu Kelola Rekomendasi.
          </p>
        )}

        {isLoading && !latestItems.length && (
          <p className="rounded-lg bg-[#F4F8EC] p-4 text-center text-xs text-[#414941]">
            Memuat daftar rekomendasi terbaru...
          </p>
        )}
      </div>

      <Link
        className="mt-4 flex min-h-9 items-center justify-center gap-2 rounded-lg bg-[#FBBF24] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#f59e0b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4B6515]"
        href="/kelola-rekomendasi"
      >
        Kelola Rekomendasi <i className="fa-solid fa-arrow-right text-[11px]" />
      </Link>
    </section>
  );
}
