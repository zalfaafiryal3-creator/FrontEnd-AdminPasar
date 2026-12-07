"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useState } from "react";
import AdminLayout from "../../../../components/AdminLayout";
import { ApiError } from "../../../../lib/api";
import { getManagedStores, type Store } from "../../../../lib/store-api";
import { useAuth } from "../../../../lib/user-auth";
import {
  initialPromoRecords,
  readAdminRecords,
  type AdminPromoRecord,
} from "../../../../lib/admin-records";
import {
  createPromotion,
  deletePromotion,
  getManagedPromotions,
  updatePromotion,
  type Promotion,
  type PromotionInput,
} from "../../../../lib/promotion-api";
import TambahKelolaPromo, { type PromoData } from "./tambahkelolapromo";

type PromotionItem = {
  id: string;
  numericId: number | null;
  store: string;
  owner: string;
  phone: string;
  zone: string;
  category: string;
  title: string;
  description: string;
  bannerImage: string;
  status: string;
  periodType: "range" | "days" | "specific";
  periodDisplay: string;
  operatingHours: string;
  terms: string;
  code: string;
  quota: string;
  discountType: string;
  canManage: boolean;
};

type LegacyPromoRecord = AdminPromoRecord & {
  description?: string;
  code?: string;
  discountType?: string;
  periodType?: string;
  periodDisplay?: string;
  operatingHours?: string;
};

type ViewMode = "tabel" | "kalender";

const PROMO_BOOTSTRAP_KEY = "pasar-admin-promos-bootstrap-complete";
const PROMO_BOOTSTRAP_PENDING_KEY = "pasar-admin-promos-bootstrap-pending";

function normalizeStoreName(name: string): string {
  return name.trim().toLocaleLowerCase("id").replace(/[^a-z0-9]/g, "");
}

function isHttpImageUrl(value: string | undefined | null): value is string {
  if (!value) return false;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function parsePromotionStatus(value: string): PromotionInput["status"] {
  switch (value) {
    case "Sedang Berlangsung":
    case "Akan Datang":
    case "Setiap Akhir Pekan":
    case "Hari Pasaran Khusus":
    case "Hampir Habis":
    case "Ditangguhkan":
      return value;
    default:
      return "Sedang Berlangsung";
  }
}

function parsePeriodType(value: string): PromotionInput["periodType"] {
  if (value === "days" || value === "specific") return value;
  return "range";
}

function toPromotionItem(
  promotion: Promotion,
  storeMetaByName: ReadonlyMap<string, Store>,
): PromotionItem {
  const matchedStore = storeMetaByName.get(normalizeStoreName(promotion.store));
  return {
    id: String(promotion.id),
    numericId: promotion.id,
    store: promotion.store,
    owner: promotion.owner || matchedStore?.owner || "Pedagang Pasar",
    phone: matchedStore?.phone || "—",
    zone: matchedStore?.zone || "Area Pasar",
    category: promotion.category,
    title: promotion.title,
    description: promotion.description,
    bannerImage: promotion.bannerImage ?? matchedStore?.logoUrl ?? "",
    status: promotion.status,
    periodType: promotion.periodType,
    periodDisplay: promotion.periodDisplay,
    operatingHours: promotion.operatingHours,
    terms: promotion.terms,
    code: promotion.code,
    quota: promotion.quota,
    discountType: promotion.discountType,
    canManage: promotion.canManage !== false,
  };
}

function toLegacyInput(record: LegacyPromoRecord): PromotionInput {
  const [storedPeriod, storedHours] = (record.period ?? "").split(" • ", 2);
  return {
    title: record.discount || "Promo",
    store: record.store || "Toko Pasar",
    owner: record.owner || "Pedagang Pasar",
    category: record.category || "Promo",
    description:
      record.description ||
      `${record.discount || "Promo"} di ${record.store || "toko"}.`,
    bannerImage: record.bannerImage || null,
    status: parsePromotionStatus(record.status),
    periodType: parsePeriodType(record.periodType || "range"),
    periodDisplay: record.periodDisplay || storedPeriod || "Periode promo",
    operatingHours: record.operatingHours || storedHours || "06.00 - 17.00 WIB",
    terms: record.requirements || "Berlaku langsung di kios.",
    code: record.code || "",
    quota: record.quota || "0 / 100",
    discountType: record.discountType || "",
  };
}

function toLegacyItem(
  record: LegacyPromoRecord,
  storeMetaByName: ReadonlyMap<string, Store>,
): PromotionItem {
  const input = toLegacyInput(record);
  const matchedStore = storeMetaByName.get(normalizeStoreName(input.store));
  return {
    id: `local-${record.id}`,
    numericId: null,
    store: input.store,
    owner: input.owner,
    phone: matchedStore?.phone || "—",
    zone: matchedStore?.zone || "Area Pasar",
    category: input.category,
    title: input.title,
    description: input.description,
    bannerImage: input.bannerImage ?? matchedStore?.logoUrl ?? "",
    status: input.status,
    periodType: input.periodType,
    periodDisplay: input.periodDisplay,
    operatingHours: input.operatingHours,
    terms: input.terms,
    code: input.code,
    quota: input.quota,
    discountType: input.discountType,
    canManage: true,
  };
}

function readLegacyPromotions(includeInitialRecords: boolean): LegacyPromoRecord[] {
  const records = readAdminRecords<LegacyPromoRecord>(
    "pasar-admin-promos",
    initialPromoRecords,
    "pasar-admin-deleted-promos",
  );
  if (includeInitialRecords) return records;
  const initialIds = new Set(initialPromoRecords.map((record) => record.id));
  return records.filter((record) => !initialIds.has(record.id));
}

function samePromotion(left: Promotion, right: PromotionInput): boolean {
  return (
    normalizeStoreName(left.store) === normalizeStoreName(right.store) &&
    left.title.trim().toLocaleLowerCase("id") ===
      right.title.trim().toLocaleLowerCase("id") &&
    left.periodDisplay.trim().toLocaleLowerCase("id") ===
      right.periodDisplay.trim().toLocaleLowerCase("id")
  );
}

function parseQuotaStats(rawQuota: string) {
  const cleaned = rawQuota || "0 / 100";
  const [claimedRaw, totalRaw] = cleaned.split("/");
  const claimed = Number.parseInt(claimedRaw?.trim() || "0", 10) || 0;
  const total = Math.max(1, Number.parseInt(totalRaw?.trim() || "100", 10) || 100);
  const pct = Math.min(100, Math.max(0, Math.round((claimed / total) * 100)));
  return {
    ratioText: `${claimed}/${total}`,
    pct,
  };
}

function getCategoryIconStyle(category: string) {
  if (/sayur|buah|organic/i.test(category)) {
    return { bg: "bg-[#BCEFC0]", fg: "text-[#204E2B]", icon: "fa-leaf" };
  }
  if (/daging|ikan/i.test(category)) {
    return { bg: "bg-[#FFDAD6]", fg: "text-[#BA1A1A]", icon: "fa-drumstick-bite" };
  }
  return { bg: "bg-[#EAE2D0]", fg: "text-[#594045]", icon: "fa-store" };
}

function getStatusPillStyle(status: string) {
  if (status === "Sedang Berlangsung" || status === "Setiap Akhir Pekan") {
    return "bg-[#C8F17A] text-[#364E00]";
  }
  if (status === "Akan Datang") {
    return "bg-[#DFE4DF] text-[#414941]";
  }
  if (status === "Hari Pasaran Khusus" || status === "Hari Pasaran") {
    return "bg-[#D1D5DB] text-[#494438]";
  }
  if (status === "Hampir Habis") {
    return "bg-[#FEF3C7] text-[#92400E]";
  }
  return "bg-[#FFDAD6] text-[#BA1A1A]";
}

function toPromoFormData(item: PromotionItem): PromoData {
  const safeStatus: PromoData["status"] =
    item.status === "Akan Datang" ||
    item.status === "Setiap Akhir Pekan" ||
    item.status === "Hari Pasaran Khusus"
      ? item.status
      : "Sedang Berlangsung";

  return {
    id: item.id,
    title: item.title,
    store: item.store,
    owner: item.owner,
    category: item.category,
    description: item.description,
    bannerImage: item.bannerImage || null,
    status: safeStatus,
    periodType: item.periodType,
    periodDisplay: item.periodDisplay,
    operatingHours: item.operatingHours,
    terms: item.terms,
    code: item.code,
    quota: item.quota,
    discountType: item.discountType,
  };
}

function toPromotionInputFromModal(data: PromoData): PromotionInput {
  return {
    title: data.title,
    store: data.store,
    owner: data.owner || "Pedagang Pasar",
    category: data.category,
    description: data.description,
    bannerImage: data.bannerImage || null,
    status: parsePromotionStatus(data.status),
    periodType: parsePeriodType(data.periodType),
    periodDisplay: data.periodDisplay,
    operatingHours: data.operatingHours,
    terms: data.terms,
    code: data.code ?? "",
    quota: data.quota || "0 / 100",
    discountType: data.discountType ?? "",
  };
}

export default function KelolaPromo() {
  const { currentUser, isInitialized } = useAuth();
  const [stores, setStores] = useState<Store[]>([]);
  const [storeLoadError, setStoreLoadError] = useState("");
  const [rawPromotions, setRawPromotions] = useState<Promotion[]>([]);
  const [legacyFallback, setLegacyFallback] = useState<LegacyPromoRecord[] | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [isMutating, setIsMutating] = useState(false);

  // Filters & view state
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState<ViewMode>("tabel");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [discountTypeFilter, setDiscountTypeFilter] = useState("");
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [onlyWithCode, setOnlyWithCode] = useState(false);
  const [onlyNearLimit, setOnlyNearLimit] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Modal state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<PromotionItem | null>(null);

  const isSeller = currentUser?.role === "seller";

  const storeMetaByName = useMemo(() => {
    const map = new Map<string, Store>();
    for (const store of stores) {
      map.set(normalizeStoreName(store.name), store);
    }
    return map;
  }, [stores]);

  const ownedStoreNames = useMemo(() => {
    if (!currentUser) return [];
    return stores
      .filter(
        (store) =>
          currentUser.role === "admin" ||
          String(store.sellerId) === String(currentUser.id),
      )
      .map((store) => store.name);
  }, [currentUser, stores]);

  useEffect(() => {
    let active = true;
    if (!isInitialized || !currentUser) return () => { active = false; };

    getManagedStores()
      .then((loadedStores) => {
        if (!active) return;
        setStores(loadedStores);
        setStoreLoadError("");
      })
      .catch((loadError: unknown) => {
        if (active) {
          setStoreLoadError(
            loadError instanceof Error ? loadError.message : "Data toko gagal dimuat.",
          );
        }
      });

    return () => {
      active = false;
    };
  }, [currentUser, isInitialized]);

  const loadPromotions = useCallback(async () => {
    if (!isInitialized || !currentUser) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    try {
      let items = await getManagedPromotions();
      const bootstrapPending =
        localStorage.getItem(PROMO_BOOTSTRAP_PENDING_KEY) === "true";
      const shouldBootstrap =
        currentUser.role === "admin" &&
        (localStorage.getItem(PROMO_BOOTSTRAP_KEY) !== "true" || bootstrapPending);

      if (shouldBootstrap) {
        localStorage.setItem(PROMO_BOOTSTRAP_PENDING_KEY, "true");
        const legacyRecords = readLegacyPromotions(true);
        for (const legacyRecord of legacyRecords) {
          const input = toLegacyInput(legacyRecord);
          if (items.some((item) => samePromotion(item, input))) continue;
          const created = await createPromotion(input);
          items = [created, ...items];
        }
        localStorage.setItem(PROMO_BOOTSTRAP_KEY, "true");
        localStorage.removeItem(PROMO_BOOTSTRAP_PENDING_KEY);
      }

      setRawPromotions(items);
      setLegacyFallback(null);
      setError(null);
    } catch (loadError: unknown) {
      setError(
        loadError instanceof Error ? loadError.message : "Promo gagal dimuat.",
      );
      try {
        setLegacyFallback(readLegacyPromotions(true));
      } catch {
        setLegacyFallback(initialPromoRecords);
      }
    } finally {
      setIsLoading(false);
    }
  }, [currentUser, isInitialized]);

  useEffect(() => {
    void loadPromotions();
  }, [loadPromotions]);

  const promotions: PromotionItem[] = useMemo(() => {
    if (legacyFallback) {
      return legacyFallback.map((item) => toLegacyItem(item, storeMetaByName));
    }
    return rawPromotions.map((item) => toPromotionItem(item, storeMetaByName));
  }, [legacyFallback, rawPromotions, storeMetaByName]);

  const activeCount = useMemo(
    () =>
      promotions.filter((promo) => promo.status !== "Ditangguhkan").length,
    [promotions],
  );

  const endingSoonCount = useMemo(
    () =>
      promotions.filter((promo) => {
        if (promo.status === "Hampir Habis") return true;
        const { pct } = parseQuotaStats(promo.quota);
        return promo.status !== "Ditangguhkan" && pct >= 85;
      }).length,
    [promotions],
  );

  const categoryOptions = useMemo(
    () => [...new Set(promotions.map((p) => p.category).filter(Boolean))].sort(),
    [promotions],
  );
  const statusOptions = useMemo(
    () => [...new Set(promotions.map((p) => p.status).filter(Boolean))].sort(),
    [promotions],
  );
  const discountTypeOptions = useMemo(
    () => [...new Set(promotions.map((p) => p.discountType).filter(Boolean))].sort(),
    [promotions],
  );

  const visiblePromos = useMemo(() => {
    const keyword = search.trim().toLocaleLowerCase("id");
    return promotions.filter((promo) => {
      if (keyword) {
        const haystack = [
          promo.store,
          promo.owner,
          promo.category,
          promo.title,
          promo.description,
          promo.code,
          promo.zone,
        ]
          .join(" ")
          .toLocaleLowerCase("id");
        if (!haystack.includes(keyword)) return false;
      }
      if (categoryFilter && promo.category !== categoryFilter) return false;
      if (statusFilter && promo.status !== statusFilter) return false;
      if (discountTypeFilter && promo.discountType !== discountTypeFilter) return false;
      if (onlyWithCode && !promo.code.trim()) return false;
      if (onlyNearLimit) {
        const { pct } = parseQuotaStats(promo.quota);
        if (pct < 75 && promo.status !== "Hampir Habis") return false;
      }
      return true;
    });
  }, [
    promotions,
    search,
    categoryFilter,
    statusFilter,
    discountTypeFilter,
    onlyWithCode,
    onlyNearLimit,
  ]);

  const selectableVisiblePromos = useMemo(
    () =>
      visiblePromos.filter(
        (promo) => currentUser?.role === "admin" || promo.canManage,
      ),
    [visiblePromos, currentUser?.role],
  );

  const allVisibleSelected =
    selectableVisiblePromos.length > 0 &&
    selectableVisiblePromos.every((promo) => selectedIds.has(promo.id));

  function toggleSelectAll() {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        selectableVisiblePromos.forEach((promo) => next.delete(promo.id));
      } else {
        selectableVisiblePromos.forEach((promo) => next.add(promo.id));
      }
      return next;
    });
  }

  function toggleSelectOne(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleCopyCode(id: string, code: string) {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((current) => (current === id ? null : current));
      }, 1800);
    } catch {
      setNotice({ type: "error", message: "Gagal menyalin kode promo." });
    }
  }

  async function handleSaveNewPromo(data: PromoData) {
    setIsMutating(true);
    setNotice(null);
    try {
      const created = await createPromotion(toPromotionInputFromModal(data));
      setRawPromotions((prev) => [created, ...prev]);
      setIsAddModalOpen(false);
      setNotice({ type: "success", message: `Promo "${created.title}" berhasil ditambahkan.` });
    } catch (err) {
      const message =
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Gagal menambahkan promo.";
      setNotice({ type: "error", message });
      throw new Error(message);
    } finally {
      setIsMutating(false);
    }
  }

  async function handleSaveEditedPromo(data: PromoData) {
    if (!editingItem?.numericId) return;
    setIsMutating(true);
    setNotice(null);
    try {
      const updated = await updatePromotion(
        editingItem.numericId,
        toPromotionInputFromModal(data),
      );
      setRawPromotions((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item)),
      );
      setEditingItem(null);
      setNotice({ type: "success", message: `Promo "${updated.title}" berhasil diperbarui.` });
    } catch (err) {
      const message =
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Gagal memperbarui promo.";
      setNotice({ type: "error", message });
      throw new Error(message);
    } finally {
      setIsMutating(false);
    }
  }

  async function handleDeleteSingle(item: PromotionItem) {
    if (!item.numericId) return;
    if (!window.confirm(`Hapus promo "${item.title}" dari ${item.store}?`)) return;
    setIsMutating(true);
    setNotice(null);
    try {
      await deletePromotion(item.numericId);
      setRawPromotions((prev) => prev.filter((p) => p.id !== item.numericId));
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(item.id);
        return next;
      });
      setNotice({ type: "success", message: `Promo "${item.title}" berhasil dihapus.` });
    } catch (err) {
      setNotice({
        type: "error",
        message: err instanceof Error ? err.message : "Gagal menghapus promo.",
      });
    } finally {
      setIsMutating(false);
    }
  }

  async function handleDeleteSelected() {
    const selectedPromos = promotions.filter(
      (promo) => selectedIds.has(promo.id) && promo.numericId !== null,
    );
    if (!selectedPromos.length) return;
    if (!window.confirm(`Hapus ${selectedPromos.length} promo terpilih?`)) return;

    setIsMutating(true);
    setNotice(null);
    try {
      await Promise.all(
        selectedPromos.map((promo) => deletePromotion(promo.numericId!)),
      );
      const removedNumericIds = new Set(selectedPromos.map((p) => p.numericId!));
      setRawPromotions((prev) => prev.filter((p) => !removedNumericIds.has(p.id)));
      setSelectedIds(new Set());
      setNotice({
        type: "success",
        message: `${selectedPromos.length} promo berhasil dihapus.`,
      });
    } catch (err) {
      setNotice({
        type: "error",
        message: err instanceof Error ? err.message : "Sebagian promo gagal dihapus.",
      });
    } finally {
      setIsMutating(false);
    }
  }

  async function handleDeactivateSelected() {
    const selectedPromos = promotions.filter(
      (promo) => selectedIds.has(promo.id) && promo.numericId !== null,
    );
    if (!selectedPromos.length) return;

    setIsMutating(true);
    setNotice(null);
    try {
      const updated = await Promise.all(
        selectedPromos.map((promo) =>
          updatePromotion(promo.numericId!, {
            status:
              promo.status === "Ditangguhkan" ? "Aktif" : "Ditangguhkan",
          }),
        ),
      );
      const byId = new Map(updated.map((p) => [p.id, p]));
      setRawPromotions((prev) => prev.map((p) => byId.get(p.id) ?? p));
      setSelectedIds(new Set());
      setNotice({
        type: "success",
        message: `Status ${selectedPromos.length} promo berhasil diperbarui.`,
      });
    } catch (err) {
      setNotice({
        type: "error",
        message: err instanceof Error ? err.message : "Gagal memperbarui status promo.",
      });
    } finally {
      setIsMutating(false);
    }
  }

  const isReadOnly = Boolean(error);
  const canAddPromo = !isReadOnly && (!isSeller || ownedStoreNames.length > 0);

  return (
    <AdminLayout activePage="promos" label="Admin Kelola Promo">
      <main className="min-h-[calc(100vh-56px)] w-full max-w-full min-w-0 bg-[#EEF5DF] p-5 text-[#181D1A] md:p-6 max-[640px]:p-3.5">
        {/* 1. Top Breadcrumb & Page Header */}
        <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-[#414941]">
          ADMIN PANEL &nbsp;&rsaquo;&nbsp;{" "}
          <span className="text-[#204E2B]">KATEGORI PROMO</span>
        </div>

        <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div className="max-w-3xl min-w-0">
            <h1 className="m-0 text-[22px] font-bold leading-tight text-[#181D1A] max-[640px]:text-xl">
              Kelola Promo Pasar Oro-Oro Dowo
            </h1>
            <p className="mt-1 mb-0 text-xs text-[#414941]">
              Kelola daftar promo, penawaran diskon, dan masa berlaku promo toko pedagang secara real-time
            </p>
          </div>

          <button
            type="button"
            disabled={!canAddPromo || isMutating}
            onClick={() => setIsAddModalOpen(true)}
            title={
              !canAddPromo
                ? isReadOnly
                  ? "Server promo belum tersedia."
                  : "Akun ini belum memiliki toko terdaftar."
                : undefined
            }
            className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-2 rounded-lg bg-[#FBBF24] px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#f59e0b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4B6515] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span className="grid h-4 w-4 place-items-center rounded-full bg-white text-[#FBBF24]">
              <i className="fa-solid fa-plus text-[9px]" />
            </span>
            <span>Tambah Promo Baru</span>
          </button>
        </header>

        {/* Alerts */}
        {notice && (
          <div
            className={`mb-3 flex items-center justify-between gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
              notice.type === "success"
                ? "border-[#4B6515]/25 bg-[#F4F9E6] text-[#204E2B]"
                : "border-red-200 bg-red-50 text-[#BA1A1A]"
            }`}
            role={notice.type === "error" ? "alert" : "status"}
          >
            <span>{notice.message}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="Tutup notifikasi"
              className="opacity-70 hover:opacity-100"
            >
              <i className="fa-solid fa-xmark" />
            </button>
          </div>
        )}
        {storeLoadError && (
          <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900" role="alert">
            Info toko belum lengkap: {storeLoadError}
          </div>
        )}
        {error && (
          <div className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-[#BA1A1A]" role="alert">
            Promo dari server belum dapat dimuat: {error}. Data cadangan lokal ditampilkan.
          </div>
        )}

        {/* 2. Metric Stat Cards Grid (2 Columns) */}
        <section
          aria-label="Ringkasan statistik promo"
          className="mb-4 grid w-full grid-cols-1 gap-4 md:grid-cols-2"
        >
          {/* Kartu 1: TOTAL PROMO BERJALAN */}
          <article className="relative flex flex-col justify-between overflow-hidden rounded-xl border border-[#DFE4DF]/70 bg-white p-4 shadow-sm">
            <div className="relative z-[1] flex items-start justify-between gap-3">
              <div className="min-w-0">
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#414941]">
                  TOTAL PROMO BERJALAN
                </span>
                <div className="mt-1 flex items-baseline gap-1.5">
                  <strong className="text-2xl font-bold leading-tight text-[#181D1A]">
                    {activeCount}
                  </strong>
                  <span className="text-xs font-semibold text-[#204E2B]">
                    Promo
                  </span>
                </div>
              </div>
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#C2DC80]/40 text-base text-[#4B6515]">
                <i className="fa-solid fa-fire" />
              </span>
            </div>
            <div className="relative z-[1] mt-3 flex items-center justify-between gap-2 text-[11px] font-medium">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#204E2B]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#204E2B]" />
                {promotions.length} Total Terdaftar
              </span>
              <span className="text-[#414941]">Sinkron real-time</span>
            </div>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -right-4 -bottom-4 h-14 w-14 rounded-full bg-[#C2DC80]/55 blur-lg"
            />
          </article>

          {/* Kartu 2: PROMO SEGERA BERAKHIR */}
          <article className="relative flex flex-col justify-between overflow-hidden rounded-xl border border-[#DFE4DF]/70 bg-white p-4 shadow-sm">
            <div className="relative z-[1] flex items-start justify-between gap-3">
              <div className="min-w-0">
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#414941]">
                  PROMO SEGERA BERAKHIR
                </span>
                <div className="mt-1 flex items-baseline gap-1.5">
                  <strong className="text-2xl font-bold leading-tight text-[#181D1A]">
                    {endingSoonCount}
                  </strong>
                  <span className="text-xs font-semibold text-[#414941]">
                    Promo
                  </span>
                </div>
              </div>
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#FBBF24]/40 text-base text-[#F59E0B]">
                <i className="fa-solid fa-hourglass-half" />
              </span>
            </div>
            <div className="relative z-[1] mt-3 flex items-center justify-between gap-2 text-[11px]">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#BA1A1A]">
                <i className="fa-solid fa-triangle-exclamation text-[10px]" />
                <span>&lt; 48 jam tersisa</span>
              </span>
              <span className="font-medium text-[#414941]">Perlu evaluasi</span>
            </div>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -right-4 -bottom-4 h-14 w-14 rounded-full bg-[#FBBF24]/45 blur-lg"
            />
          </article>
        </section>

        {/* 3. Filter & Toolbar Card */}
        <section className="mb-4 rounded-xl border border-[#DFE4DF] bg-white p-4 shadow-sm">
          {/* Baris Atas */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <label className="flex h-9 min-w-[220px] flex-1 items-center gap-2.5 rounded-lg bg-[#C2DC80]/50 px-3 text-[#414941] focus-within:ring-2 focus-within:ring-[#4B6515]/30">
              <i className="fa-solid fa-magnifying-glass text-xs text-[#4B6515]" />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Cari Promo nama toko, blok kios, atau jenis komoditas..."
                aria-label="Cari promo"
                className="w-full min-w-0 border-0 bg-transparent text-xs font-medium text-[#181D1A] outline-none placeholder:text-[#414941]/80"
              />
            </label>

            {/* View Switcher */}
            <div
              className="flex h-9 items-center gap-1 rounded-lg border border-[#DFE4DF]/60 bg-[#C2DC80]/50 p-1"
              role="group"
              aria-label="Mode tampilan promo"
            >
              <button
                type="button"
                aria-pressed={viewMode === "tabel"}
                onClick={() => setViewMode("tabel")}
                className={`inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition ${
                  viewMode === "tabel"
                    ? "bg-white text-[#204E2B] shadow-2xs"
                    : "text-[#414941] hover:bg-white/50"
                }`}
              >
                <i className="fa-solid fa-table-list text-[11px]" />
                <span>Daftar Promo (Tabel)</span>
              </button>
              <button
                type="button"
                aria-pressed={viewMode === "kalender"}
                onClick={() => setViewMode("kalender")}
                className={`inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition ${
                  viewMode === "kalender"
                    ? "bg-white text-[#204E2B] shadow-2xs"
                    : "text-[#414941] hover:bg-white/50"
                }`}
              >
                <i className="fa-regular fa-calendar text-[11px]" />
                <span>Kalender Promo</span>
              </button>
            </div>
          </div>

          {/* Baris Bawah */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5 border-t border-[#C2DC80]/50 pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Semua Kategori"
                value={categoryFilter}
                onChange={(event) => setCategoryFilter(event.target.value)}
                className="h-8 cursor-pointer rounded-lg border border-[#4B6515] bg-[#C2DC80]/50 px-3 py-1 text-xs font-medium text-[#181D1A] focus:outline-2 focus:outline-[#204E2B]"
              >
                <option value="">Semua Kategori</option>
                {categoryOptions.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              <select
                aria-label="Semua Status"
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
                className="h-8 cursor-pointer rounded-lg border border-[#4B6515] bg-[#C2DC80]/50 px-3 py-1 text-xs font-medium text-[#181D1A] focus:outline-2 focus:outline-[#204E2B]"
              >
                <option value="">Semua Status</option>
                {statusOptions.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>

              <select
                aria-label="Semua Tipe Promo"
                value={discountTypeFilter}
                onChange={(event) => setDiscountTypeFilter(event.target.value)}
                className="h-8 cursor-pointer rounded-lg border border-[#4B6515] bg-[#C2DC80]/50 px-3 py-1 text-xs font-medium text-[#181D1A] focus:outline-2 focus:outline-[#204E2B]"
              >
                <option value="">Semua Tipe Promo</option>
                {discountTypeOptions.map((dtype) => (
                  <option key={dtype} value={dtype}>
                    {dtype}
                  </option>
                ))}
              </select>

              <button
                type="button"
                aria-expanded={showAdvancedFilters}
                onClick={() => setShowAdvancedFilters((open) => !open)}
                className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-medium transition ${
                  showAdvancedFilters || onlyWithCode || onlyNearLimit
                    ? "border-[#204E2B] bg-[#204E2B] text-white"
                    : "border-[#4B6515] bg-[#C2DC80]/50 text-[#181D1A] hover:bg-[#C2DC80]/80"
                }`}
              >
                <i className="fa-solid fa-sliders text-[11px]" />
                <span>Filter Lanjutan</span>
              </button>
            </div>

            <span className="text-xs font-medium text-[#414941]">
              Menampilkan <strong className="text-[#181D1A]">{visiblePromos.length}</strong> dari{" "}
              <strong className="text-[#181D1A]">{promotions.length}</strong> data promosi banner
            </span>
          </div>

          {showAdvancedFilters && (
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#DFE4DF] bg-[#F6FBF5] px-3.5 py-2 text-xs">
              <div className="flex flex-wrap items-center gap-4">
                <label className="flex cursor-pointer items-center gap-2 font-medium text-[#181D1A]">
                  <input
                    type="checkbox"
                    checked={onlyWithCode}
                    onChange={(event) => setOnlyWithCode(event.target.checked)}
                    className="h-3.5 w-3.5 accent-[#204E2B]"
                  />
                  <span>Hanya promo berkode voucher</span>
                </label>
                <label className="flex cursor-pointer items-center gap-2 font-medium text-[#181D1A]">
                  <input
                    type="checkbox"
                    checked={onlyNearLimit}
                    onChange={(event) => setOnlyNearLimit(event.target.checked)}
                    className="h-3.5 w-3.5 accent-[#204E2B]"
                  />
                  <span>Kuota hampir habis (&ge; 75%)</span>
                </label>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setCategoryFilter("");
                  setStatusFilter("");
                  setDiscountTypeFilter("");
                  setOnlyWithCode(false);
                  setOnlyNearLimit(false);
                }}
                className="font-semibold text-[#4B6515] hover:underline"
              >
                Reset Filter
              </button>
            </div>
          )}
        </section>

        {/* 4. Main Table Wrapper OR Kalender View */}
        {viewMode === "tabel" ? (
          <section className="overflow-hidden rounded-xl border border-[#DFE4DF] bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1040px] border-collapse text-left">
                <thead>
                  <tr className="h-10 border-b border-[#DFE4DF] bg-[#C2DC80]/50 text-[10px] font-bold uppercase tracking-wider text-[#414941]">
                    <th className="w-10 px-3.5 py-2.5 text-center">
                      <input
                        type="checkbox"
                        checked={allVisibleSelected}
                        onChange={toggleSelectAll}
                        aria-label="Pilih semua promo"
                        className="h-3.5 w-3.5 cursor-pointer accent-[#204E2B]"
                      />
                    </th>
                    <th className="px-3.5 py-2.5">INFORMASI TOKO &amp; PROMO</th>
                    <th className="px-3.5 py-2.5">PEMILIK LAPAK</th>
                    <th className="px-3.5 py-2.5">KATEGORI</th>
                    <th className="px-3.5 py-2.5">NILAI PROMO &amp; KODE</th>
                    <th className="px-3.5 py-2.5">PERIODE &amp; SYARAT</th>
                    <th className="px-3.5 py-2.5">KUOTA / KLAIM</th>
                    <th className="px-3.5 py-2.5">STATUS</th>
                    <th className="px-3.5 py-2.5 text-right">AKSI</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DFE4DF] text-xs">
                  {isLoading ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-10 text-center text-xs text-[#414941]">
                        Memuat data promosi dari Supabase...
                      </td>
                    </tr>
                  ) : visiblePromos.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-10 text-center text-xs text-[#414941]">
                        Belum ada data promo yang cocok dengan filter.
                      </td>
                    </tr>
                  ) : (
                    visiblePromos.map((promo) => {
                      const isChecked = selectedIds.has(promo.id);
                      const canManageRow = currentUser?.role === "admin" || promo.canManage;
                      const iconTheme = getCategoryIconStyle(promo.category);
                      const { ratioText, pct } = parseQuotaStats(promo.quota);
                      const isActiveDate =
                        promo.status === "Sedang Berlangsung" ||
                        promo.status === "Setiap Akhir Pekan" ||
                        promo.status === "Hampir Habis";

                      return (
                        <tr
                          key={promo.id}
                          className={`transition-colors ${
                            isChecked ? "bg-[#F4F9E6]" : "hover:bg-[#EEF5DF]/40"
                          }`}
                        >
                          <td className="px-3.5 py-2.5 text-center">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              disabled={!canManageRow}
                              onChange={() => toggleSelectOne(promo.id)}
                              aria-label={`Pilih promo ${promo.store}`}
                              className="h-3.5 w-3.5 cursor-pointer accent-[#204E2B]"
                            />
                          </td>

                          {/* INFORMASI TOKO & PROMO */}
                          <td className="px-3.5 py-2.5">
                            <div className="flex min-w-0 items-center gap-2.5">
                              {isHttpImageUrl(promo.bannerImage) ? (
                                <div className="h-9 w-9 shrink-0 overflow-hidden rounded-lg border border-[#DFE4DF] bg-white">
                                  <Image
                                    src={promo.bannerImage}
                                    alt={promo.store}
                                    width={36}
                                    height={36}
                                    unoptimized
                                    className="h-full w-full object-cover"
                                  />
                                </div>
                              ) : (
                                <div
                                  className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg text-xs ${iconTheme.bg} ${iconTheme.fg}`}
                                >
                                  <i className={`fa-solid ${iconTheme.icon}`} />
                                </div>
                              )}
                              <div className="min-w-0">
                                <strong className="block truncate text-xs font-bold text-[#181D1A]">
                                  {promo.store}
                                </strong>
                                <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] text-[#414941]">
                                  <span>{promo.discountType || "Promo Kios"}</span>
                                  <span>•</span>
                                  <span className="rounded bg-[#F0F5F0] px-1.5 py-0.5 text-[10px] font-semibold text-[#181D1A]">
                                    {promo.zone}
                                  </span>
                                </div>
                                <p className="mt-0.5 mb-0 line-clamp-1 text-[11px] font-semibold text-[#204E2B]">
                                  {promo.description || promo.title}
                                </p>
                              </div>
                            </div>
                          </td>

                          {/* PEMILIK LAPAK */}
                          <td className="px-3.5 py-2.5">
                            <strong className="block text-xs font-semibold text-[#181D1A]">
                              {promo.owner}
                            </strong>
                            <span className="mt-0.5 block text-[11px] text-[#414941]">
                              {promo.phone}
                            </span>
                          </td>

                          {/* KATEGORI */}
                          <td className="px-3.5 py-2.5">
                            <span className="inline-flex rounded-md bg-[#C2DC80] px-2 py-0.5 text-[11px] font-bold text-[#4B6515]">
                              {promo.category}
                            </span>
                          </td>

                          {/* NILAI PROMO & KODE */}
                          <td className="px-3.5 py-2.5">
                            <div className="flex flex-col items-start gap-1">
                              <span className="inline-flex rounded bg-[#FBBF24] px-2 py-0.5 text-[11px] font-bold text-white">
                                {promo.title}
                              </span>
                              <div className="flex items-center gap-1">
                                <span className="rounded border border-[#DFE4DF] bg-[#F0F5F0] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#181D1A]">
                                  {promo.code || "TANPA-KODE"}
                                </span>
                                {promo.code && (
                                  <button
                                    type="button"
                                    onClick={() => void handleCopyCode(promo.id, promo.code)}
                                    title="Salin kode promo"
                                    aria-label={`Salin kode ${promo.code}`}
                                    className="grid h-6 w-6 cursor-pointer place-items-center rounded border border-[#DFE4DF] bg-white text-[10px] text-[#414941] hover:bg-[#EEF5DF] hover:text-[#204E2B]"
                                  >
                                    <i
                                      className={`fa-regular ${
                                        copiedId === promo.id ? "fa-circle-check text-[#204E2B]" : "fa-copy"
                                      }`}
                                    />
                                  </button>
                                )}
                              </div>
                              <span className="line-clamp-1 max-w-[180px] text-[10px] text-[#414941]">
                                {promo.terms}
                              </span>
                            </div>
                          </td>

                          {/* PERIODE & SYARAT */}
                          <td className="px-3.5 py-2.5">
                            <div className="flex flex-col gap-1">
                              <span
                                className={`inline-flex items-center gap-1.5 text-[11px] font-bold ${
                                  isActiveDate ? "text-[#204E2B]" : "text-[#414941]"
                                }`}
                              >
                                <i className="fa-regular fa-calendar text-[10px]" />
                                <span>{promo.periodDisplay || "Periode Aktif"}</span>
                              </span>
                              <span className="inline-flex items-center gap-1.5 text-[11px] text-[#414941]">
                                <i className="fa-regular fa-clock text-[10px]" />
                                <span>{promo.operatingHours}</span>
                              </span>
                            </div>
                          </td>

                          {/* KUOTA / KLAIM */}
                          <td className="px-3.5 py-2.5">
                            <div className="min-w-[100px] space-y-1">
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="font-medium text-[#414941]">{ratioText}</span>
                                <strong className="font-bold text-[#204E2B]">{pct}%</strong>
                              </div>
                              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#F0F5F0]">
                                <div
                                  className="h-full rounded-full bg-[#204E2B] transition-all duration-300"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          </td>

                          {/* STATUS */}
                          <td className="px-3.5 py-2.5">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${getStatusPillStyle(
                                promo.status,
                              )}`}
                            >
                              {promo.status}
                            </span>
                          </td>

                          {/* AKSI */}
                          <td className="px-3.5 py-2.5 text-right">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                disabled={!canManageRow || isMutating || promo.numericId === null}
                                onClick={() => setEditingItem(promo)}
                                title={`Edit promo ${promo.store}`}
                                aria-label={`Edit promo ${promo.store}`}
                                className="grid h-7 w-7 cursor-pointer place-items-center rounded-lg border border-[#DFE4DF] bg-white text-[11px] text-[#414941] transition hover:bg-[#EEF5DF] hover:text-[#4B6515] disabled:opacity-40"
                              >
                                <i className="fa-solid fa-pen" />
                              </button>
                              <button
                                type="button"
                                disabled={!canManageRow || isMutating || promo.numericId === null}
                                onClick={() => void handleDeleteSingle(promo)}
                                title={`Hapus promo ${promo.store}`}
                                aria-label={`Hapus promo ${promo.store}`}
                                className="grid h-7 w-7 cursor-pointer place-items-center rounded-lg border border-red-200 bg-white text-[11px] text-[#BA1A1A] transition hover:bg-red-50 disabled:opacity-40"
                              >
                                <i className="fa-solid fa-trash-can" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Batch Actions Bar */}
            {!isReadOnly && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#DFE4DF] bg-[#C2DC80]/50 px-4 py-2.5">
                <div className="flex items-center gap-2.5">
                  <span className="text-xs font-semibold text-[#414941]">Terpilih:</span>
                  <span className="rounded-full bg-[#C2DC80] px-2.5 py-0.5 text-xs font-bold text-[#204E2B]">
                    {selectedIds.size} Promo
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="hidden h-5 w-px bg-[#9BB95B] sm:inline-block" aria-hidden="true" />
                  <button
                    type="button"
                    disabled={selectedIds.size === 0 || isMutating}
                    onClick={() => void handleDeleteSelected()}
                    className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 text-xs font-semibold text-[#BA1A1A] transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <i className="fa-solid fa-trash-can" />
                    <span>Hapus Terpilih</span>
                  </button>
                  <button
                    type="button"
                    disabled={selectedIds.size === 0 || isMutating}
                    onClick={() => void handleDeactivateSelected()}
                    className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[#DFE4DF] bg-white px-3 text-xs font-semibold text-[#204E2B] transition hover:bg-[#EEF5DF] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <i className="fa-regular fa-circle-pause" />
                    <span>Nonaktifkan Sementara</span>
                  </button>
                </div>
              </div>
            )}
          </section>
        ) : (
          /* Kalender Promo View */
          <section className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {visiblePromos.length === 0 ? (
              <div className="col-span-full rounded-xl border border-[#DFE4DF] bg-white p-10 text-center text-xs text-[#414941]">
                Tidak ada jadwal promo untuk ditampilkan.
              </div>
            ) : (
              visiblePromos.map((promo) => {
                const { ratioText, pct } = parseQuotaStats(promo.quota);
                return (
                  <article
                    key={promo.id}
                    className="flex flex-col justify-between rounded-xl border border-[#DFE4DF] bg-white p-4 shadow-sm"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${getStatusPillStyle(
                            promo.status,
                          )}`}
                        >
                          {promo.status}
                        </span>
                        <span className="rounded bg-[#FBBF24] px-2 py-0.5 text-[11px] font-bold text-white">
                          {promo.title}
                        </span>
                      </div>
                      <h3 className="mt-2.5 text-sm font-bold text-[#181D1A]">{promo.store}</h3>
                      <p className="mt-0.5 text-xs text-[#414941]">
                        {promo.category} • {promo.zone}
                      </p>
                      <p className="mt-2 line-clamp-2 text-xs text-[#204E2B]">
                        {promo.description || promo.terms}
                      </p>
                    </div>
                    <div className="mt-3 space-y-2 border-t border-[#DFE4DF] pt-3 text-[11px]">
                      <div className="flex items-center justify-between text-[#204E2B]">
                        <span className="font-semibold">
                          <i className="fa-regular fa-calendar mr-1.5" />
                          {promo.periodDisplay}
                        </span>
                        <span className="text-[#414941]">{promo.operatingHours}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-[#414941]">Kuota: {ratioText}</span>
                        <strong className="text-[#204E2B]">{pct}%</strong>
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </section>
        )}
      </main>

      <TambahKelolaPromo
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        isSeller={isSeller}
        storeOptions={ownedStoreNames}
        onSave={handleSaveNewPromo}
      />

      {editingItem && (
        <TambahKelolaPromo
          key={editingItem.id}
          isOpen={true}
          isEditing={true}
          initialData={toPromoFormData(editingItem)}
          onClose={() => setEditingItem(null)}
          isSeller={isSeller}
          storeOptions={ownedStoreNames}
          onSave={handleSaveEditedPromo}
        />
      )}
    </AdminLayout>
  );
}
