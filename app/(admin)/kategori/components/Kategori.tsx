"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import AdminLayout from "../../../../components/AdminLayout";
import TambahTokoModal, { type TokoData } from "../../../../components/TambahTokoModal";
import { logActivity } from "../../../../lib/activity-log";
import {
  createCategory,
  deleteCategory,
  updateCategory,
} from "../../../../lib/admin-api";
import { ApiError } from "../../../../lib/api";
import {
  createStore,
  getManagedStores,
  getStoreCategories,
  mapStoreFormToCreateRequest,
  mapStoreFormToUpdateRequest,
  updateStore,
  type Store,
  type StoreCategory,
  type StoreStatus,
} from "../../../../lib/store-api";
import { useAuth } from "../../../../lib/user-auth";

type SortMode = "most" | "least" | "name";
type ViewMode = "kolom" | "tabel";

const CATEGORY_ORDER_STORAGE_KEY = "pasar-admin-category-order";
const MAX_STORES_PER_COLUMN = 5;

function categoryTheme(name: string): {
  icon: string;
  iconBoxClass: string;
  badgeClass: string;
} {
  const lower = name.toLowerCase();
  if (lower.includes("sayur") || lower.includes("buah")) {
    return {
      icon: "fa-leaf",
      iconBoxClass: "bg-[#EEF6D6] text-[#4B6515] border border-[#4B6515]/30",
      badgeClass: "bg-[#CFE6A0] text-[#3B5A12]",
    };
  }
  if (lower.includes("legend")) {
    return {
      icon: "fa-bowl-food",
      iconBoxClass: "bg-[#FBBF24] text-white",
      badgeClass: "bg-[#FBBF24] text-white",
    };
  }
  if (lower.includes("daging") || lower.includes("ikan")) {
    return {
      icon: "fa-fish",
      iconBoxClass: "bg-[#4B6515] text-[#FBBF24]",
      badgeClass: "bg-[#CFE6A0] text-[#3B5A12]",
    };
  }
  if (lower.includes("sembako") || lower.includes("perabot")) {
    return {
      icon: "fa-crown",
      iconBoxClass: "bg-[#FBBF24] text-white",
      badgeClass: "bg-[#FBBF24] text-white",
    };
  }
  if (lower.includes("mainan") || lower.includes("baju")) {
    return {
      icon: "fa-puzzle-piece",
      iconBoxClass: "bg-[#4B6515] text-[#FBBF24]",
      badgeClass: "bg-[#FBBF24] text-white",
    };
  }
  if (lower.includes("makanan")) {
    return {
      icon: "fa-utensils",
      iconBoxClass: "bg-[#FBBF24] text-white",
      badgeClass: "bg-[#FBBF24] text-white",
    };
  }
  return {
    icon: "fa-tag",
    iconBoxClass: "bg-[#4B6515] text-white",
    badgeClass: "bg-[#CFE6A0] text-[#3B5A12]",
  };
}

function statusLabelFromApi(status: StoreStatus): TokoData["status"] {
  if (status === "tutup") return "Tutup";
  if (status === "menunggu_verifikasi") return "Menunggu Verifikasi";
  return "Buka";
}

function storeToTokoData(store: Store): TokoData {
  return {
    id: String(store.id),
    store: store.name,
    owner: store.owner,
    category: store.category,
    zone: store.zone,
    status: statusLabelFromApi(store.status),
    operatingHours: store.operatingHours || `${store.openTime || "06:00"} - ${store.closeTime || "17:00"}`,
    establishedYear: store.establishedYear ? String(store.establishedYear) : "",
    phone: store.phone,
    email: store.email,
    description: store.description,
    bannerImage: store.bannerUrl,
    logoImage: store.logoUrl,
    products:
      store.products && store.products.length > 0
        ? store.products.map((product) => ({
            id: String(product.id),
            nama: product.name,
            harga: String(product.price),
            deskripsi: product.description,
            foto: product.photoUrl,
          }))
        : [{ id: "item-1", nama: "", harga: "", deskripsi: "", foto: null }],
  };
}

function formatWibClock(date: Date): string {
  return new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Jakarta",
  })
    .format(date)
    .replace(".", ":");
}

function readSavedCategoryOrder(): number[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(CATEGORY_ORDER_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((id): id is number => typeof id === "number")
      : [];
  } catch {
    return [];
  }
}

export default function Kategori() {
  const { currentUser } = useAuth();
  const [categories, setCategories] = useState<StoreCategory[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [feedbackMessage, setFeedbackMessage] = useState("");

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [sortOrder, setSortOrder] = useState<SortMode>("most");
  const [viewMode, setViewMode] = useState<ViewMode>("kolom");
  const [lastSyncedTime, setLastSyncedTime] = useState(() => formatWibClock(new Date()));
  const [isSavingOrder, setIsSavingOrder] = useState(false);

  // Modal Tambah/Edit Kategori
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<StoreCategory | null>(null);
  const [categoryNameInput, setCategoryNameInput] = useState("");
  const [categoryFormError, setCategoryFormError] = useState("");
  const [isSubmittingCategory, setIsSubmittingCategory] = useState(false);

  // Modal Tambah/Edit Toko
  const [storeModalOpen, setStoreModalOpen] = useState(false);
  const [storeDefaultCategory, setStoreDefaultCategory] = useState<string>("");
  const [editingStore, setEditingStore] = useState<Store | null>(null);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [catList, storeList] = await Promise.all([
        getStoreCategories(),
        getManagedStores(),
      ]);
      setCategories(catList);
      setStores(storeList);
      setLastSyncedTime(formatWibClock(new Date()));
      setPageError("");
    } catch (error) {
      setPageError(
        error instanceof Error
          ? error.message
          : "Gagal memuat data kategori dan toko dari Supabase.",
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!feedbackMessage) return;
    const timer = window.setTimeout(() => setFeedbackMessage(""), 4000);
    return () => window.clearTimeout(timer);
  }, [feedbackMessage]);

  const storesByCategory = useMemo(() => {
    const grouped = new Map<string, Store[]>();
    for (const cat of categories) {
      grouped.set(cat.name, []);
    }
    for (const store of stores) {
      const list = grouped.get(store.category) ?? [];
      list.push(store);
      grouped.set(store.category, list);
    }
    return grouped;
  }, [categories, stores]);

  const activeStoreCount = useMemo(
    () => stores.filter((s) => s.status === "buka").length,
    [stores],
  );

  const dominantStats = useMemo(() => {
    let bestName = "—";
    let bestCount = 0;
    for (const cat of categories) {
      const count = (storesByCategory.get(cat.name) ?? []).length;
      if (count > bestCount) {
        bestCount = count;
        bestName = cat.name;
      }
    }
    const percentage = stores.length > 0 ? Math.round((bestCount / stores.length) * 100) : 0;
    return { name: bestName, count: bestCount, percentage };
  }, [categories, stores.length, storesByCategory]);

  const occupancyPercentage = useMemo(
    () => Math.min(100, Math.round((stores.length / 90) * 100)),
    [stores.length],
  );

  const visibleColumns = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("id");
    const savedOrder = readSavedCategoryOrder();
    const orderIndex = new Map(savedOrder.map((id, idx) => [id, idx]));

    const list = categories
      .filter((cat) => categoryFilter === "ALL" || cat.name === categoryFilter)
      .map((cat) => {
        const allCatStores = storesByCategory.get(cat.name) ?? [];
        const categoryMatches = query !== "" && cat.name.toLocaleLowerCase("id").includes(query);
        const filteredStores = !query || categoryMatches
          ? allCatStores
          : allCatStores.filter((store) => {
              const productNames = (store.products ?? []).map((p) => p.name).join(" ");
              const haystack = `${store.name} ${store.zone} ${store.owner} ${store.description} ${store.category} ${productNames}`
                .toLocaleLowerCase("id");
              return haystack.includes(query);
            });

        return {
          category: cat,
          totalCount: allCatStores.length,
          stores: filteredStores,
          categoryMatches,
        };
      })
      .filter((col) => !query || col.categoryMatches || col.stores.length > 0);

    return list.sort((a, b) => {
      if (sortOrder === "most") {
        return (
          b.totalCount - a.totalCount ||
          (orderIndex.get(a.category.id) ?? 999) - (orderIndex.get(b.category.id) ?? 999) ||
          a.category.name.localeCompare(b.category.name, "id")
        );
      }
      if (sortOrder === "least") {
        return (
          a.totalCount - b.totalCount ||
          a.category.name.localeCompare(b.category.name, "id")
        );
      }
      return a.category.name.localeCompare(b.category.name, "id");
    });
  }, [categories, categoryFilter, search, sortOrder, storesByCategory]);

  function openAddCategoryModal() {
    setEditingCategory(null);
    setCategoryNameInput("");
    setCategoryFormError("");
    setCategoryModalOpen(true);
  }

  function openEditCategoryModal(cat: StoreCategory) {
    setEditingCategory(cat);
    setCategoryNameInput(cat.name);
    setCategoryFormError("");
    setCategoryModalOpen(true);
  }

  async function handleSaveCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = categoryNameInput.trim();
    setCategoryFormError("");

    if (trimmed.length < 2 || trimmed.length > 40) {
      setCategoryFormError("Nama kategori harus 2 sampai 40 karakter.");
      return;
    }

    const duplicate = categories.some(
      (c) =>
        c.id !== editingCategory?.id &&
        c.name.toLocaleLowerCase("id") === trimmed.toLocaleLowerCase("id"),
    );
    if (duplicate) {
      setCategoryFormError(`Kategori "${trimmed}" sudah ada.`);
      return;
    }

    setIsSubmittingCategory(true);
    try {
      if (editingCategory) {
        await updateCategory(editingCategory.id, trimmed);
        setFeedbackMessage(`Kategori "${trimmed}" berhasil diperbarui.`);
      } else {
        await createCategory(trimmed);
        setFeedbackMessage(`Kategori "${trimmed}" berhasil ditambahkan.`);
      }
      setCategoryModalOpen(false);
      await loadData();
    } catch (error) {
      setCategoryFormError(
        error instanceof ApiError ? error.message : "Gagal menyimpan kategori.",
      );
    } finally {
      setIsSubmittingCategory(false);
    }
  }

  async function handleDeleteCategory(cat: StoreCategory) {
    const count = (storesByCategory.get(cat.name) ?? []).length;
    if (count > 0) {
      setPageError(
        `Kategori "${cat.name}" masih memiliki ${count} toko. Pindahkan atau hapus toko terlebih dahulu.`,
      );
      return;
    }

    if (!window.confirm(`Hapus kategori "${cat.name}"?`)) return;

    try {
      await deleteCategory(cat.id);
      setFeedbackMessage(`Kategori "${cat.name}" berhasil dihapus.`);
      await loadData();
    } catch (error) {
      setPageError(
        error instanceof Error ? error.message : "Gagal menghapus kategori.",
      );
    }
  }

  function openAddStoreForCategory(categoryName: string) {
    setEditingStore(null);
    setStoreDefaultCategory(categoryName);
    setStoreModalOpen(true);
  }

  function openEditStoreModal(store: Store) {
    setEditingStore(store);
    setStoreDefaultCategory(store.category);
    setStoreModalOpen(true);
  }

  async function handleSaveStore(formData: TokoData) {
    if (editingStore) {
      const payload = mapStoreFormToUpdateRequest(formData, categories, {
        includeStatus: currentUser?.role === "admin",
      });
      await updateStore(editingStore.id, payload);
      setFeedbackMessage(`Toko "${formData.store}" berhasil diperbarui.`);
    } else {
      const payload = mapStoreFormToCreateRequest(formData, categories);
      await createStore(payload);
      setFeedbackMessage(`Toko "${formData.store}" berhasil ditambahkan.`);
    }
    await loadData();
  }

  async function handleSaveStructureOrder() {
    setIsSavingOrder(true);
    try {
      const orderedIds = visibleColumns.map((col) => col.category.id);
      if (typeof window !== "undefined") {
        window.localStorage.setItem(CATEGORY_ORDER_STORAGE_KEY, JSON.stringify(orderedIds));
      }
      await logActivity({
        userId: currentUser?.id ?? null,
        userName: currentUser?.username ?? "Admin",
        userRole: currentUser?.role ?? "admin",
        action: "Menyimpan struktur urutan zonasi kategori",
        status: "Update",
        details: `${visibleColumns.length} kategori disinkronkan (${sortOrder})`,
      });
      setLastSyncedTime(formatWibClock(new Date()));
      setFeedbackMessage("Struktur urutan zonasi berhasil disimpan dan disinkronkan.");
    } catch (error) {
      setPageError(
        error instanceof Error ? error.message : "Gagal menyimpan struktur urutan.",
      );
    } finally {
      setIsSavingOrder(false);
    }
  }

  return (
    <AdminLayout activePage="categories" label="Kategori Toko">
      <main className="flex min-h-[calc(100vh-56px)] w-full max-w-full min-w-0 flex-col bg-[#EEF5DF] p-5 text-[#181D1A] md:p-6 max-[640px]:p-3.5">
        {/* 1. Header & Breadcrumb */}
        <div className="mb-1 text-[10px] font-semibold tracking-wider text-[#414941] uppercase">
          ADMIN PANEL &nbsp;&rsaquo;&nbsp; <span className="text-[#204E2B]">KATEGORI TOKO</span>
        </div>

        <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div className="max-w-3xl min-w-0">
            <h1 className="m-0 text-[22px] font-bold leading-tight text-[#181D1A] max-[640px]:text-xl">
              Kelola Kategori Toko Pasar Oro-Oro Dowo
            </h1>
            <p className="mt-1 mb-0 text-xs text-[#414941]">
              Kelola zonasi, struktur kategori komoditas, dan pemetaan lapak pedagang di kawasan Pasar Oro-Oro Dowo Malang demi penataan pasar tradisional bersih berstandar SNI.
            </p>
          </div>

          <button
            type="button"
            onClick={openAddCategoryModal}
            className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-2 rounded-lg border-0 bg-[#FBBF24] px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:-translate-y-px hover:bg-[#f59e0b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4B6515]"
          >
            <i className="fa-solid fa-plus text-[11px]" />
            <span>Tambah Kategori Baru</span>
          </button>
        </header>

        {feedbackMessage && (
          <div
            role="status"
            className="mb-4 flex items-center justify-between gap-2 rounded-xl border border-[#4B6515]/25 bg-[#F4F9E6] px-4 py-2.5 text-xs font-semibold text-[#204E2B]"
          >
            <span>
              <i className="fa-solid fa-circle-check mr-2 text-[#4B6515]" />
              {feedbackMessage}
            </span>
            <button
              type="button"
              onClick={() => setFeedbackMessage("")}
              className="cursor-pointer border-0 bg-transparent text-[#4B6515]"
              aria-label="Tutup notifikasi"
            >
              <i className="fa-solid fa-xmark" />
            </button>
          </div>
        )}

        {pageError && (
          <div
            role="alert"
            className="mb-4 flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-800"
          >
            <span>{pageError}</span>
            <button
              type="button"
              onClick={() => setPageError("")}
              className="cursor-pointer border-0 bg-transparent text-red-700"
              aria-label="Tutup pesan error"
            >
              <i className="fa-solid fa-xmark" />
            </button>
          </div>
        )}

        {/* 2. 4 KPI Summary Cards */}
        <section
          aria-label="Ringkasan statistik kategori dan zonasi"
          className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          {/* Card 1: TOTAL TOKO */}
          <article className="flex flex-col justify-between rounded-xl border border-[#DFE4DF]/70 bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between gap-2.5">
              <div className="min-w-0">
                <span className="block text-[10px] font-semibold tracking-wider text-[#414941] uppercase">
                  TOTAL TOKO
                </span>
                <strong className="mt-1 block text-2xl font-bold leading-tight text-[#181D1A]">
                  {stores.length}
                </strong>
              </div>
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#C2DC80]/40 text-sm text-[#4B6515]">
                <i className="fa-solid fa-store" />
              </span>
            </div>
            <p className="mt-3 mb-0 text-[11px] font-medium text-[#414941]">
              <span className="mr-1 font-bold text-[#204E2B]">•</span>
              {activeStoreCount} Aktif bulan ini
            </p>
          </article>

          {/* Card 2: TOTAL KATEGORI */}
          <article className="flex flex-col justify-between rounded-xl border border-[#DFE4DF]/70 bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between gap-2.5">
              <div className="min-w-0">
                <span className="block text-[10px] font-semibold tracking-wider text-[#414941] uppercase">
                  TOTAL KATEGORI
                </span>
                <strong className="mt-1 flex items-baseline gap-1.5 text-2xl font-bold leading-tight text-[#181D1A]">
                  <span>{categories.length}</span>
                  <span className="text-[11px] font-semibold text-[#414941]">kategori</span>
                </strong>
              </div>
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#FBBF24]/40 text-sm text-[#F59E0B]">
                <i className="fa-solid fa-layer-group" />
              </span>
            </div>
            <p className="mt-3 mb-0 text-[11px] font-medium text-[#414941]">
              Zonasi Standar Revitalisasi SNI
            </p>
          </article>

          {/* Card 3: KATEGORI DOMINAN */}
          <article className="flex flex-col justify-between rounded-xl border border-[#DFE4DF]/70 bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between gap-2.5">
              <div className="min-w-0">
                <span className="block text-[10px] font-semibold tracking-wider text-[#414941] uppercase">
                  KATEGORI DOMINAN
                </span>
                <strong className="mt-1 block truncate text-lg font-bold leading-tight text-[#181D1A]">
                  {dominantStats.name}{" "}
                  <span className="text-xs font-bold text-[#4B6515]">
                    ({dominantStats.percentage}%)
                  </span>
                </strong>
              </div>
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#C2DC80]/40 text-sm text-[#4B6515]">
                <i className="fa-solid fa-utensils" />
              </span>
            </div>
            <p className="mt-3 mb-0 text-[11px] font-medium text-[#414941]">
              {dominantStats.count} Toko &amp; Jajanan Tradisional
            </p>
          </article>

          {/* Card 4: OKUPANSI ZONASI */}
          <article className="flex flex-col justify-between rounded-xl border border-[#DFE4DF]/70 bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between gap-2.5">
              <div className="min-w-0">
                <span className="block text-[10px] font-semibold tracking-wider text-[#414941] uppercase">
                  OKUPANSI ZONASI
                </span>
                <strong className="mt-1 flex items-baseline gap-1.5 text-2xl font-bold leading-tight text-[#181D1A]">
                  <span>{occupancyPercentage}%</span>
                  <span className="text-[11px] font-semibold text-[#414941]">Lapak Terisi</span>
                </strong>
              </div>
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#FBBF24]/40 text-sm text-[#F59E0B]">
                <i className="fa-solid fa-chart-pie" />
              </span>
            </div>
            <div className="mt-3">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EBEFEA]">
                <div
                  className="h-full rounded-full bg-[#FBBF24] transition-all duration-300"
                  style={{ width: `${occupancyPercentage}%` }}
                />
              </div>
            </div>
          </article>
        </section>

        {/* 3. Bar Filter, Pencarian & Pengurutan */}
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl bg-white p-2.5 shadow-sm">
          <label className="flex h-9 min-w-[200px] flex-[1_1_220px] items-center gap-2 rounded-lg bg-[#EEF4DC] px-3 focus-within:outline-2 focus-within:outline-[#4B6515]">
            <i className="fa-solid fa-magnifying-glass text-[11px] text-[#4B6515]" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Cari kategori, nama toko, blok..."
              aria-label="Cari kategori, nama toko, atau blok"
              className="w-full min-w-0 border-0 bg-transparent text-xs text-[#181D1A] outline-none placeholder:text-[#5F685A]"
            />
          </label>

          <select
            aria-label="Filter kategori"
            value={categoryFilter}
            onChange={(event) => setCategoryFilter(event.target.value)}
            className="h-9 min-w-[160px] cursor-pointer rounded-lg border border-[#DFE6CC] bg-white px-3 text-xs font-semibold text-[#181D1A] focus:outline-2 focus:outline-[#4B6515]"
          >
            <option value="ALL">Semua Kategori ({categories.length})</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.name}>
                {cat.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Urutan kategori"
            value={sortOrder}
            onChange={(event) => setSortOrder(event.target.value as SortMode)}
            className="h-9 min-w-[170px] cursor-pointer rounded-lg border border-[#DFE6CC] bg-white px-3 text-xs font-semibold text-[#181D1A] focus:outline-2 focus:outline-[#4B6515]"
          >
            <option value="most">Urutan: Toko Terbanyak</option>
            <option value="least">Urutan: Toko Tersedikit</option>
            <option value="name">Urutan: Nama A-Z</option>
          </select>

          <div
            className="flex h-9 items-center gap-1 rounded-lg border border-[#DFE6CC] bg-[#EEF4DC] p-1"
            role="group"
            aria-label="Pilih mode tampilan"
          >
            <button
              type="button"
              aria-pressed={viewMode === "kolom"}
              onClick={() => setViewMode("kolom")}
              className={`inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md border-0 px-2.5 text-[11px] font-semibold transition ${
                viewMode === "kolom"
                  ? "bg-white text-[#181D1A] shadow-xs"
                  : "bg-transparent text-[#414941] hover:bg-white/60"
              }`}
            >
              <i className="fa-solid fa-table-columns" />
              <span>Kolom Kategori</span>
            </button>
            <button
              type="button"
              aria-pressed={viewMode === "tabel"}
              onClick={() => setViewMode("tabel")}
              className={`inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md border-0 px-2.5 text-[11px] font-semibold transition ${
                viewMode === "tabel"
                  ? "bg-white text-[#181D1A] shadow-xs"
                  : "bg-transparent text-[#414941] hover:bg-white/60"
              }`}
            >
              <i className="fa-solid fa-table-list" />
              <span>Tabel Detail</span>
            </button>
          </div>
        </div>

        {/* 4. Konten Utama: Kanban Kolom Kategori / Tabel Detail */}
        {isLoading && !categories.length ? (
          <div className="rounded-2xl bg-white/80 p-10 text-center text-xs font-medium text-[#414941]">
            Memuat data kategori, toko, dan produk dari Supabase...
          </div>
        ) : viewMode === "kolom" ? (
          <div className="overflow-x-auto pb-2 [scrollbar-color:#9EB85E_#E8F1CE] [scrollbar-width:thin]">
            <div className="flex min-w-full items-stretch gap-3">
              {visibleColumns.map(({ category, stores: catStores }) => {
                const theme = categoryTheme(category.name);
                const displayedStores = catStores.slice(0, MAX_STORES_PER_COLUMN);
                const hasMoreStores = catStores.length > MAX_STORES_PER_COLUMN;
                return (
                  <section
                    key={category.id}
                    className="flex w-[245px] min-w-[235px] shrink-0 flex-col rounded-[18px] bg-[#D9E8B5] p-2.5 shadow-xs"
                  >
                    {/* Header Kolom */}
                    <header className="flex items-start justify-between gap-2 px-1 pt-0.5 pb-2.5">
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg text-xs shadow-xs ${theme.iconBoxClass}`}
                        >
                          <i className={`fa-solid ${theme.icon}`} />
                        </span>
                        <div className="min-w-0 leading-tight">
                          <h2 className="m-0 truncate text-xs font-extrabold text-[#1F2A10]">
                            {category.name}
                          </h2>
                          <p className="mt-0.5 mb-0 text-[10px] font-semibold text-[#4B6515]">
                            {catStores.length} Toko
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditCategoryModal(category)}
                          title={`Edit kategori ${category.name}`}
                          aria-label={`Edit kategori ${category.name}`}
                          className="grid h-6 w-6 cursor-pointer place-items-center rounded-md border-0 bg-white/70 text-[10px] text-[#4B6515] hover:bg-white"
                        >
                          <i className="fa-solid fa-pen" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCategory(category)}
                          title={`Hapus kategori ${category.name}`}
                          aria-label={`Hapus kategori ${category.name}`}
                          className="grid h-6 w-6 cursor-pointer place-items-center rounded-md border-0 bg-white/70 text-[10px] text-red-700 hover:bg-white"
                        >
                          <i className="fa-solid fa-trash" />
                        </button>
                      </div>
                    </header>

                    {/* Daftar Kartu Toko (maksimal 5 per kolom) */}
                    <div className="flex flex-1 flex-col gap-2">
                      {displayedStores.map((store) => {
                        const zoneBadge = store.zone.trim() || `Kios #${store.id}`;
                        const ratingText =
                          store.rating > 0 ? store.rating.toFixed(1) : "0.0";
                        const productTags = (store.products ?? []).slice(0, 3);
                        const hoursText =
                          store.openTime && store.closeTime
                            ? `${store.openTime}–${store.closeTime}`
                            : store.operatingHours || "06:00–17:00";
                        const statusDot =
                          store.status === "buka"
                            ? "bg-[#22C55E]"
                            : store.status === "menunggu_verifikasi"
                              ? "bg-[#FBBF24]"
                              : "bg-red-500";

                        return (
                          <article
                            key={store.id}
                            onClick={() => openEditStoreModal(store)}
                            className="cursor-pointer rounded-xl bg-white p-2.5 shadow-xs transition hover:-translate-y-0.5 hover:shadow-md"
                            title="Klik untuk mengedit data toko"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`max-w-[130px] truncate rounded px-1.5 py-[3px] text-[10px] font-bold leading-none ${theme.badgeClass}`}
                              >
                                {zoneBadge}
                              </span>
                              <span
                                className="shrink-0 text-[10px] font-bold text-[#D97706]"
                                title={`${store.reviewCount} ulasan`}
                              >
                                <i className="fa-solid fa-star mr-0.5 text-[9px] text-[#FBBF24]" />
                                {ratingText}
                              </span>
                            </div>

                            <h3 className="mt-2 mb-0 truncate text-xs font-bold text-[#181D1A]">
                              {store.name}
                            </h3>

                            <p className="mt-1 mb-0 line-clamp-2 text-[10px] leading-snug text-[#414941]">
                              {store.description || "Pedagang terdaftar di Pasar Oro-Oro Dowo Malang."}
                            </p>

                            {productTags.length > 0 && (
                              <div className="mt-2 flex flex-wrap gap-1">
                                {productTags.map((product) => (
                                  <span
                                    key={product.id}
                                    className="max-w-[110px] truncate rounded-full bg-[#FBBF24] px-2 py-[3px] text-[9px] font-semibold leading-none text-[#3B2F00]"
                                  >
                                    {product.name}
                                  </span>
                                ))}
                              </div>
                            )}

                            <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[#F1F5EA] pt-2 text-[9px] font-medium text-[#414941]">
                              <span className="inline-flex items-center gap-1.5">
                                <span className={`h-1.5 w-1.5 rounded-full ${statusDot}`} />
                                <span>{hoursText}</span>
                              </span>
                              <span className="max-w-[95px] truncate text-right font-semibold text-[#4B6515]">
                                {store.zone || "Pasar Oro-Oro"}
                              </span>
                            </div>
                          </article>
                        );
                      })}

                      {!displayedStores.length && (
                        <p className="rounded-xl bg-white/75 px-3 py-5 text-center text-[10px] font-medium text-[#4B6515]">
                          Belum ada toko di kategori ini.
                        </p>
                      )}
                    </div>

                    {/* Footer Kolom */}
                    <div className="mt-2.5 flex flex-col gap-1.5">
                      {hasMoreStores && (
                        <button
                          type="button"
                          onClick={() => {
                            setCategoryFilter(category.name);
                            setViewMode("tabel");
                          }}
                          className="w-full cursor-pointer rounded-lg border border-[#4B6515]/25 bg-white/80 py-1.5 text-[10px] font-bold text-[#4B6515] transition hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4B6515]"
                        >
                          Lihat semua ({catStores.length} toko) &rarr;
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openAddStoreForCategory(category.name)}
                        className="w-full cursor-pointer rounded-xl border-0 bg-[#FBBF24] py-2 text-[11px] font-bold text-white shadow-xs transition hover:bg-[#f59e0b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4B6515]"
                      >
                        + Tambah Toko
                      </button>
                    </div>
                  </section>
                );
              })}

              {!visibleColumns.length && (
                <div className="w-full rounded-2xl bg-white/80 p-8 text-center text-xs text-[#414941]">
                  Kategori atau toko tidak ditemukan untuk kata kunci tersebut.
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-[#DFE4DF] bg-white shadow-sm">
            <table className="w-full min-w-[740px] border-collapse text-left text-xs">
              <thead className="h-10 border-b border-[#DFE4DF] bg-[#C2DC80]/50 text-[10px] font-semibold uppercase tracking-wider text-[#414941]">
                <tr>
                  <th className="px-3.5 py-2.5">BLOK / ZONA</th>
                  <th className="px-3.5 py-2.5">NAMA TOKO</th>
                  <th className="px-3.5 py-2.5">KATEGORI</th>
                  <th className="px-3.5 py-2.5">PRODUK UNGGULAN</th>
                  <th className="px-3.5 py-2.5">JAM OPERASIONAL</th>
                  <th className="px-3.5 py-2.5">RATING</th>
                  <th className="px-3.5 py-2.5 text-right">AKSI</th>
                </tr>
              </thead>
              <tbody>
                {visibleColumns.some((col) => col.stores.length > 0) ? (
                  visibleColumns.flatMap((col) =>
                    col.stores.map((store) => (
                      <tr
                        key={store.id}
                        className="border-t border-[#DFE4DF] transition-colors hover:bg-[#EEF5DF]/50"
                      >
                        <td className="px-3.5 py-2.5 font-semibold text-[#4B6515]">
                          {store.zone || `Kios #${store.id}`}
                        </td>
                        <td className="px-3.5 py-2.5">
                          <strong className="block text-xs font-bold text-[#181D1A]">{store.name}</strong>
                          <span className="line-clamp-1 text-[11px] text-[#414941]">
                            {store.description || "-"}
                          </span>
                        </td>
                        <td className="px-3.5 py-2.5 font-medium text-[#181D1A]">
                          {col.category.name}
                        </td>
                        <td className="px-3.5 py-2.5">
                          <div className="flex flex-wrap gap-1">
                            {(store.products ?? []).slice(0, 3).map((product) => (
                              <span
                                key={product.id}
                                className="rounded-full bg-[#FBBF24]/80 px-2 py-0.5 text-[10px] font-semibold text-[#3B2F00]"
                              >
                                {product.name}
                              </span>
                            ))}
                            {!(store.products ?? []).length && (
                              <span className="text-xs text-[#747B73]">—</span>
                            )}
                          </div>
                        </td>
                        <td className="px-3.5 py-2.5 text-xs text-[#414941]">
                          {store.operatingHours || `${store.openTime} - ${store.closeTime}`}
                        </td>
                        <td className="px-3.5 py-2.5 text-xs font-semibold text-[#D97706]">
                          ★ {store.rating > 0 ? store.rating.toFixed(1) : "0.0"}
                        </td>
                        <td className="px-3.5 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => openEditStoreModal(store)}
                            className="cursor-pointer rounded-lg border border-[#C2DC80] bg-[#EEF6D6] px-2.5 py-1 text-[11px] font-semibold text-[#4B6515] hover:bg-[#C2DC80]/40"
                          >
                            Edit Toko
                          </button>
                        </td>
                      </tr>
                    )),
                  )
                ) : (
                  <tr className="border-t border-[#DFE4DF]">
                    <td colSpan={7} className="px-4 py-8 text-center text-xs text-[#414941]">
                      Belum ada toko yang sesuai dengan filter saat ini.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* 5. Banner Footer Informasi Zonasi */}
        <footer className="mt-4 flex flex-wrap items-center gap-3.5 rounded-2xl bg-[#D9E8B5] px-5 py-4 shadow-xs">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#4B6515] text-lg text-[#FBBF24]">
            <i className="fa-solid fa-shield-halved" />
          </span>
          <div className="min-w-0 flex-1 basis-[260px]">
            <h3 className="m-0 text-sm font-extrabold text-[#1F2A10]">
              Standardisasi Tata Ruang Zonasi Pasar Oro-Oro Dowo
            </h3>
            <p className="mt-0.5 mb-0 text-[11px] leading-snug text-[#3B3A35]">
              Semua kategori tunduk pada Perda Kebersihan &amp; Zonasi Pemkot Malang. Terakhir disinkronkan hari ini pukul {lastSyncedTime} WIB.
            </p>
          </div>
          <button
            type="button"
            disabled={isSavingOrder}
            onClick={handleSaveStructureOrder}
            className="min-h-10 shrink-0 cursor-pointer rounded-xl border-0 bg-[#FBBF24] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:-translate-y-px hover:bg-[#f59e0b] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4B6515]"
          >
            {isSavingOrder ? "Menyimpan..." : "Simpan Struktur Urutan"}
          </button>
        </footer>
      </main>

      {/* Modal Tambah / Edit Kategori */}
      {categoryModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setCategoryModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="category-modal-title"
        >
          <form
            className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 text-[#181D1A] shadow-2xl"
            onClick={(event) => event.stopPropagation()}
            onSubmit={handleSaveCategory}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 id="category-modal-title" className="m-0 text-base font-bold text-[#181D1A]">
                {editingCategory ? "Edit Nama Kategori" : "Tambah Kategori Baru"}
              </h2>
              <button
                type="button"
                onClick={() => setCategoryModalOpen(false)}
                aria-label="Tutup modal kategori"
                className="grid h-8 w-8 cursor-pointer place-items-center rounded-lg border-0 bg-[#EBEFEA] text-xs text-[#181D1A]"
              >
                <i className="fa-solid fa-xmark" />
              </button>
            </div>

            <label className="grid gap-1.5 text-xs font-semibold text-[#181D1A]">
              <span>Nama Kategori</span>
              <input
                type="text"
                value={categoryNameInput}
                onChange={(event) => setCategoryNameInput(event.target.value)}
                placeholder="Contoh: Aneka Minuman / Bumbu Dapur"
                maxLength={40}
                required
                className="rounded-xl border border-[#C2DC80] px-3 py-2.5 text-xs text-[#181D1A] focus:border-[#4B6515] focus:outline-none"
              />
            </label>

            {categoryFormError && (
              <p className="m-0 text-xs font-medium text-red-700" role="alert">
                {categoryFormError}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCategoryModalOpen(false)}
                className="cursor-pointer rounded-xl border-0 bg-[#F2F1EC] px-4 py-2 text-xs font-semibold text-[#414941] hover:bg-[#E7E5DC]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isSubmittingCategory}
                className="cursor-pointer rounded-xl border-0 bg-[#FBBF24] px-4 py-2 text-xs font-bold text-white hover:bg-[#f59e0b] disabled:opacity-60"
              >
                {isSubmittingCategory
                  ? "Menyimpan..."
                  : editingCategory
                    ? "Simpan Perubahan"
                    : "Tambah Kategori"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Tambah / Edit Toko */}
      <TambahTokoModal
        key={editingStore ? `edit-${editingStore.id}` : `add-${storeDefaultCategory}`}
        isOpen={storeModalOpen}
        onClose={() => {
          setStoreModalOpen(false);
          setEditingStore(null);
        }}
        onSave={handleSaveStore}
        categoryOptions={categories.map((cat) => ({ id: cat.id, name: cat.name }))}
        defaultCategory={storeDefaultCategory}
        initialData={editingStore ? storeToTokoData(editingStore) : undefined}
        isEditing={Boolean(editingStore)}
        canEditStatus={currentUser?.role === "admin"}
      />
    </AdminLayout>
  );
}
