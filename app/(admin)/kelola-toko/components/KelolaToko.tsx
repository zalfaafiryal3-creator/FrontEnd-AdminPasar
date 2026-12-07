"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import AdminLayout from "../../../../components/AdminLayout";
import { ApiError } from "../../../../lib/api";
import { useAuth } from "../../../../lib/user-auth";
import {
  createStore,
  deleteStore,
  getManagedStore,
  getManagedStores,
  getStoreCategories,
  mapStoreFormToCreateRequest,
  mapStoreFormToUpdateRequest,
  updateStore,
  type Store,
  type StoreCategory,
  type StoreFormValues,
} from "../../../../lib/store-api";
import TambahTokoBaru, { type TokoData } from "./TambahTokoBaru";

type Notice = { type: "success" | "error"; message: string };

const PAGE_SIZE = 10;

const defaultCategories: StoreCategory[] = [
  { id: 1, name: "Makanan", storeCount: 5 },
  { id: 2, name: "Sayur & Buah", storeCount: 5 },
  { id: 3, name: "Kuliner Legendaris", storeCount: 5 },
  { id: 4, name: "Daging & Ikan", storeCount: 5 },
  { id: 5, name: "Sembako & Perabotan", storeCount: 5 },
  { id: 6, name: "Mainan & Baju", storeCount: 5 },
];

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return error.errors.length > 0
      ? `${error.message} ${error.errors.join(" ")}`
      : error.message;
  }
  return error instanceof Error ? error.message : "Operasi toko gagal. Silakan coba lagi.";
}

function toStoreFormValues(data: TokoData): StoreFormValues {
  return {
    store: data.store,
    owner: data.owner,
    category: data.category,
    zone: data.zone,
    status: data.status,
    operatingHours: data.operatingHours,
    establishedYear: data.establishedYear,
    phone: data.phone,
    email: data.email ?? "",
    description: data.description,
    bannerImage: data.bannerImage,
    logoImage: data.logoImage,
    products: data.products.map((product) => ({
      nama: product.nama,
      harga: product.harga,
      deskripsi: product.deskripsi,
      foto: product.foto,
    })),
  };
}

function toFormData(store: Store): TokoData {
  return {
    id: String(store.id),
    store: store.name,
    owner: store.owner,
    category: store.category,
    zone: store.zone,
    status: store.status === "buka"
      ? "Buka"
      : store.status === "tutup"
        ? "Tutup"
        : "Menunggu Verifikasi",
    operatingHours: store.operatingHours,
    establishedYear: store.establishedYear === null ? "" : String(store.establishedYear),
    phone: store.phone,
    email: store.email,
    description: store.description,
    bannerImage: store.bannerUrl,
    logoImage: store.logoUrl,
    products: (store.products ?? []).map((p) => ({
      id: String(p.id),
      nama: p.name,
      harga: String(p.price),
      deskripsi: p.description,
      foto: p.photoUrl,
    })),
  };
}

function getCategoryPlaceholderTheme(category: string) {
  if (/daging|ikan/i.test(category)) {
    return { bg: "bg-[#FEE2E2]", fg: "text-[#BA1A1A]", icon: "fa-drumstick-bite" };
  }
  if (/sayur|buah/i.test(category)) {
    return { bg: "bg-[#ECFCCB]", fg: "text-[#4B6515]", icon: "fa-carrot" };
  }
  if (/sembako|perabot/i.test(category)) {
    return { bg: "bg-[#EAE2D0]", fg: "text-[#594045]", icon: "fa-box-open" };
  }
  return { bg: "bg-[#ECFCCB]", fg: "text-[#4B6515]", icon: "fa-utensils" };
}

function splitZoneAndBlock(zone: string, id: number): { block: string; area: string } {
  const cleaned = zone.trim();
  if (!cleaned) {
    return { block: `Blok #${String(id).padStart(2, "0")}`, area: "Pasar Oro-Oro Dowo" };
  }
  const parts = cleaned.split(/\s*[•|-]\s*/).filter(Boolean);
  if (parts.length >= 2) {
    return { block: parts[0], area: parts.slice(1).join(" • ") };
  }
  return { block: cleaned, area: "Area Pasar Oro-Oro Dowo" };
}

function getStatusBadge(status: Store["status"]) {
  if (status === "buka") {
    return {
      label: "Aktif / Terverifikasi",
      badgeClass: "bg-[#DCFCE7] text-[#166534]",
      icon: "fa-circle-check",
    };
  }
  if (status === "menunggu_verifikasi") {
    return {
      label: "Menunggu Verifikasi",
      badgeClass: "bg-[#FEF3C7] text-[#92400E]",
      icon: "fa-clock",
    };
  }
  return {
    label: "Nonaktif / Tutup",
    badgeClass: "bg-[#FEE2E2] text-[#BA1A1A]",
    icon: "fa-circle-xmark",
  };
}

function StoreDetailsDialog({ store, onClose }: { store: Store; onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl bg-white p-6 shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="store-detail-title"
      >
        <div className="mb-5 flex items-start justify-between gap-4 border-b border-[#DFE4DF] pb-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#4B6515]">
              Detail Toko
            </p>
            <h2 id="store-detail-title" className="mt-1 text-xl font-bold text-[#181D1A]">
              {store.name}
            </h2>
          </div>
          <button
            className="grid h-9 w-9 place-items-center rounded-lg text-[#414941] hover:bg-[#F6FBF5]"
            type="button"
            aria-label="Tutup detail toko"
            onClick={onClose}
          >
            <i className="fa-solid fa-xmark" />
          </button>
        </div>
        <dl className="grid gap-3 text-xs sm:grid-cols-2">
          {[
            ["Pemilik", store.owner || "—"],
            ["Kategori", store.category],
            ["Zona / Blok", store.zone || "—"],
            ["Status", store.status.replace(/_/g, " ")],
            ["Telepon", store.phone || "—"],
            ["Email", store.email || "—"],
            ["Jam Operasional", store.operatingHours || "—"],
            ["Tahun Berdiri", store.establishedYear?.toString() || "—"],
          ].map(([label, value]) => (
            <div className="rounded-lg bg-[#F6FBF5] p-3" key={label}>
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-[#414941]">
                {label}
              </dt>
              <dd className="mt-1 text-xs font-semibold text-[#181D1A]">{value}</dd>
            </div>
          ))}
        </dl>
        {store.description && (
          <p className="mt-4 rounded-lg bg-[#F6FBF5] p-3.5 text-xs leading-relaxed text-[#414941]">
            {store.description}
          </p>
        )}
        <div className="mt-4 flex items-center justify-between border-t border-[#DFE4DF] pt-4 text-xs font-medium text-[#414941]">
          <span>{store.reviewCount} ulasan</span>
          <span>{store.productCount} produk</span>
        </div>
      </section>
    </div>
  );
}

function StoreMoreActionsDialog({
  store,
  canEditStatus,
  busy,
  onClose,
  onView,
  onEdit,
  onToggleStatus,
  onDelete,
}: {
  store: Store;
  canEditStatus: boolean;
  busy: boolean;
  onClose: () => void;
  onView: () => void;
  onEdit: () => void;
  onToggleStatus: () => void;
  onDelete: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="w-full max-w-sm rounded-xl border border-[#DFE4DF] bg-white p-5 shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-label={`Opsi toko ${store.name}`}
      >
        <div className="mb-4 flex items-start justify-between gap-3 border-b border-[#DFE4DF] pb-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#4B6515]">
              Opsi Pengelolaan Toko
            </p>
            <h2 className="mt-0.5 text-base font-bold text-[#181D1A]">{store.name}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup opsi"
            className="grid h-8 w-8 place-items-center rounded-lg text-[#414941] hover:bg-[#F6FBF5]"
          >
            <i className="fa-solid fa-xmark" />
          </button>
        </div>

        <div className="grid gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              onClose();
              onView();
            }}
            className="flex h-10 w-full items-center gap-3 rounded-lg border border-[#DFE4DF] bg-white px-3.5 text-left text-xs font-semibold text-[#181D1A] transition hover:bg-[#F6FBF5]"
          >
            <i className="fa-regular fa-eye w-4 text-[#4B6515]" />
            <span>Lihat Detail Lengkap</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              onClose();
              onEdit();
            }}
            className="flex h-10 w-full items-center gap-3 rounded-lg border border-[#DFE4DF] bg-white px-3.5 text-left text-xs font-semibold text-[#181D1A] transition hover:bg-[#F6FBF5]"
          >
            <i className="fa-solid fa-pen w-4 text-[#4B6515]" />
            <span>Edit Data Toko</span>
          </button>
          {canEditStatus && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                onClose();
                onToggleStatus();
              }}
              className="flex h-10 w-full items-center gap-3 rounded-lg border border-[#DFE4DF] bg-white px-3.5 text-left text-xs font-semibold text-[#181D1A] transition hover:bg-[#F6FBF5]"
            >
              <i className="fa-regular fa-circle-pause w-4 text-[#F59E0B]" />
              <span>
                {store.status === "buka" ? "Nonaktifkan Sementara" : "Aktifkan Toko"}
              </span>
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              onClose();
              onDelete();
            }}
            className="flex h-10 w-full items-center gap-3 rounded-lg border border-red-200 bg-red-50/70 px-3.5 text-left text-xs font-semibold text-[#BA1A1A] transition hover:bg-red-100"
          >
            <i className="fa-solid fa-trash-can w-4" />
            <span>Hapus Toko Permanen</span>
          </button>
        </div>
      </section>
    </div>
  );
}

export default function KelolaToko() {
  const { currentUser } = useAuth();
  const canEditStatus = currentUser?.role === "admin";
  const canManageStore = useCallback(
    () => currentUser?.role === "admin" || currentUser?.role === "seller",
    [currentUser],
  );

  const [stores, setStores] = useState<Store[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const cached = localStorage.getItem("pasar-admin-stores-cache");
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return [];
  });
  const [categories, setCategories] = useState<StoreCategory[]>(defaultCategories);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [isMutating, setIsMutating] = useState(false);

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingStore, setEditingStore] = useState<Store | null>(null);
  const [viewingStore, setViewingStore] = useState<Store | null>(null);
  const [actionMenuStore, setActionMenuStore] = useState<Store | null>(null);

  // Filters & Pagination
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [zoneFilter, setZoneFilter] = useState("");
  const [showExtraFilters, setShowExtraFilters] = useState(false);
  const [onlyActiveVerified, setOnlyActiveVerified] = useState(false);
  const [onlyWithProducts, setOnlyWithProducts] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(() => new Set());
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const initialSearch = new URLSearchParams(window.location.search).get("search");
    if (initialSearch && initialSearch.trim()) {
      setSearch(initialSearch.trim());
    }
  }, []);

  const loadStores = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const remoteStores = await getManagedStores();
      setStores(remoteStores);
      try {
        localStorage.setItem("pasar-admin-stores-cache", JSON.stringify(remoteStores));
      } catch {}
    } catch (error) {
      try {
        const cached = localStorage.getItem("pasar-admin-stores-cache");
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setStores(parsed);
            return;
          }
        }
      } catch {}
      setLoadError(getErrorMessage(error));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStores();
    getStoreCategories()
      .then(setCategories)
      .catch((error: unknown) => setCategoryError(getErrorMessage(error)));
  }, [loadStores]);

  const saveNewStore = useCallback(
    async (data: TokoData) => {
      setIsMutating(true);
      setNotice(null);
      try {
        const request = mapStoreFormToCreateRequest(toStoreFormValues(data), categories);
        await createStore(request);
        await loadStores();
        setIsAddModalOpen(false);
        setNotice({ type: "success", message: "Toko berhasil ditambahkan." });
      } catch (error) {
        const message = getErrorMessage(error);
        setNotice({ type: "error", message });
        throw new Error(message);
      } finally {
        setIsMutating(false);
      }
    },
    [categories, loadStores],
  );

  const saveEditedStore = useCallback(
    async (store: Store, data: TokoData) => {
      setIsMutating(true);
      setNotice(null);
      try {
        const request = mapStoreFormToUpdateRequest(
          toStoreFormValues(data),
          categories,
          { includeStatus: canEditStatus },
        );
        const updatedStore = await updateStore(store.id, request);
        const updatedStores = stores.map((item) =>
          item.id === store.id ? updatedStore : item,
        );
        setStores(updatedStores);
        try {
          localStorage.setItem("pasar-admin-stores-cache", JSON.stringify(updatedStores));
        } catch {}
        await loadStores();
        setEditingStore(null);
        setNotice({ type: "success", message: "Perubahan toko berhasil disimpan." });
      } catch (error) {
        const message = getErrorMessage(error);
        setNotice({ type: "error", message });
        throw new Error(message);
      } finally {
        setIsMutating(false);
      }
    },
    [canEditStatus, categories, loadStores, stores],
  );

  const openStoreEditor = useCallback(async (storeId: number) => {
    try {
      const detailed = await getManagedStore(storeId);
      setEditingStore(detailed);
    } catch (error) {
      setNotice({ type: "error", message: getErrorMessage(error) });
    }
  }, []);

  const openStoreDetails = useCallback(async (storeId: number) => {
    try {
      setViewingStore(await getManagedStore(storeId));
    } catch (error) {
      setNotice({ type: "error", message: getErrorMessage(error) });
    }
  }, []);

  const removeStore = useCallback(
    async (store: Store) => {
      if (!window.confirm(`Hapus toko "${store.name}"? Tindakan ini tidak dapat dibatalkan.`)) {
        return;
      }

      setIsMutating(true);
      setNotice(null);
      try {
        await deleteStore(store.id);
        const updatedStores = stores.filter((item) => item.id !== store.id);
        setStores(updatedStores);
        setSelectedIds((prev) => {
          const next = new Set(prev);
          next.delete(store.id);
          return next;
        });
        try {
          localStorage.setItem("pasar-admin-stores-cache", JSON.stringify(updatedStores));
        } catch {}
        await loadStores();
        setNotice({ type: "success", message: `Toko "${store.name}" berhasil dihapus.` });
      } catch (error) {
        setNotice({ type: "error", message: getErrorMessage(error) });
      } finally {
        setIsMutating(false);
      }
    },
    [loadStores, stores],
  );

  const toggleSingleStoreStatus = useCallback(
    async (store: Store) => {
      setIsMutating(true);
      setNotice(null);
      const nextStatus = store.status === "buka" ? "tutup" : "buka";
      try {
        await updateStore(store.id, { status: nextStatus });
        await loadStores();
        setNotice({
          type: "success",
          message: `Status "${store.name}" diubah menjadi ${
            nextStatus === "buka" ? "Aktif" : "Nonaktif Sementara"
          }.`,
        });
      } catch (error) {
        setNotice({ type: "error", message: getErrorMessage(error) });
      } finally {
        setIsMutating(false);
      }
    },
    [loadStores],
  );

  const removeSelectedStores = useCallback(async () => {
    const selectedStores = stores.filter((store) => selectedIds.has(store.id));
    if (!selectedStores.length) return;
    if (!window.confirm(`Hapus ${selectedStores.length} toko yang dipilih?`)) return;

    setIsMutating(true);
    setNotice(null);
    try {
      const results = await Promise.allSettled(
        selectedStores.map((store) => deleteStore(store.id)),
      );
      await loadStores();
      setSelectedIds(new Set());
      const failedCount = results.filter((result) => result.status === "rejected").length;
      if (failedCount > 0) {
        setNotice({
          type: "error",
          message: `${failedCount} dari ${selectedStores.length} toko gagal dihapus.`,
        });
      } else {
        setNotice({
          type: "success",
          message: `${selectedStores.length} toko berhasil dihapus.`,
        });
      }
    } finally {
      setIsMutating(false);
    }
  }, [loadStores, selectedIds, stores]);

  const deactivateSelectedStores = useCallback(async () => {
    const selectedStores = stores.filter((store) => selectedIds.has(store.id));
    if (!selectedStores.length) return;

    setIsMutating(true);
    setNotice(null);
    try {
      const results = await Promise.allSettled(
        selectedStores.map((store) => updateStore(store.id, { status: "tutup" })),
      );
      await loadStores();
      setSelectedIds(new Set());
      const failedCount = results.filter((result) => result.status === "rejected").length;
      if (failedCount > 0) {
        setNotice({
          type: "error",
          message: `${failedCount} dari ${selectedStores.length} toko gagal dinonaktifkan.`,
        });
      } else {
        setNotice({
          type: "success",
          message: `${selectedStores.length} toko dinonaktifkan sementara.`,
        });
      }
    } finally {
      setIsMutating(false);
    }
  }, [loadStores, selectedIds, stores]);

  // Derived stats
  const totalStores = stores.length;
  const activeCount = useMemo(
    () => stores.filter((store) => store.status === "buka").length,
    [stores],
  );
  const foodCount = useMemo(
    () => stores.filter((store) => /makanan|kuliner/i.test(store.category)).length,
    [stores],
  );
  const commodityCount = useMemo(
    () =>
      stores.filter((store) =>
        /sayur|buah|daging|ikan|sembako|pangan|perabot/i.test(store.category),
      ).length,
    [stores],
  );
  const foodPct = totalStores > 0 ? Math.round((foodCount / totalStores) * 100) : 0;
  const commodityPct =
    totalStores > 0 ? Math.round((commodityCount / totalStores) * 100) : 0;

  // Filter options
  const categoryOptions = useMemo(
    () => [...new Set(stores.map((store) => store.category).filter(Boolean))].sort(),
    [stores],
  );
  const zoneOptions = useMemo(
    () => [...new Set(stores.map((store) => store.zone).filter(Boolean))].sort(),
    [stores],
  );

  // Filtered list
  const filteredStores = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    return stores.filter((store) => {
      if (keyword) {
        const haystack = [
          store.name,
          store.slug,
          store.owner,
          store.zone,
          store.category,
          store.phone,
          String(store.id),
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(keyword)) return false;
      }
      if (categoryFilter && store.category !== categoryFilter) return false;
      if (statusFilter && store.status !== statusFilter) return false;
      if (zoneFilter && store.zone !== zoneFilter) return false;
      if (onlyActiveVerified && store.status !== "buka") return false;
      if (onlyWithProducts && store.productCount === 0) return false;
      return true;
    });
  }, [
    stores,
    search,
    categoryFilter,
    statusFilter,
    zoneFilter,
    onlyActiveVerified,
    onlyWithProducts,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredStores.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedStores = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredStores.slice(start, start + PAGE_SIZE);
  }, [filteredStores, safePage]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, categoryFilter, statusFilter, zoneFilter, onlyActiveVerified, onlyWithProducts]);

  const allVisibleSelected =
    paginatedStores.length > 0 &&
    paginatedStores.every((store) => selectedIds.has(store.id));

  function toggleSelectAllVisible() {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        paginatedStores.forEach((store) => next.delete(store.id));
      } else {
        paginatedStores.forEach((store) => next.add(store.id));
      }
      return next;
    });
  }

  function toggleSelectOne(id: number) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function resetAllFilters() {
    setSearch("");
    setCategoryFilter("");
    setStatusFilter("");
    setZoneFilter("");
    setOnlyActiveVerified(false);
    setOnlyWithProducts(false);
  }

  const startIndex = filteredStores.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
  const endIndex = Math.min(filteredStores.length, safePage * PAGE_SIZE);

  return (
    <AdminLayout activePage="stores" label="Admin Kelola Toko">
      <main className="min-h-[calc(100vh-56px)] w-full max-w-full min-w-0 bg-[#EEF5DF] p-5 text-[#181D1A] md:p-6 max-[640px]:p-3.5">
        {/* 1. Top Header & Breadcrumb */}
        <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[#414941]">
          ADMIN PANEL &nbsp;&rsaquo;&nbsp;{" "}
          <span className="text-[#204E2B]">KELOLA TOKO</span>
        </div>

        <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div className="max-w-3xl min-w-0">
            <h1 className="m-0 text-[22px] font-bold leading-tight text-[#181D1A] max-[640px]:text-xl">
              Kelola Toko Pasar Oro-Oro Dowo
            </h1>
            <p className="mt-1 mb-0 text-xs text-[#414941]">
              Manajemen operasional, sertifikasi digital, dan kurasi direktori pedagang Pasar Oro-Oro Dowo Malang.
            </p>
          </div>

          <button
            type="button"
            disabled={categories.length === 0 || Boolean(categoryError) || isMutating}
            onClick={() => setIsAddModalOpen(true)}
            className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-2 rounded-lg bg-[#FBBF24] px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#f59e0b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4B6515] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span className="grid h-4 w-4 place-items-center rounded-full bg-white text-[#FBBF24]">
              <i className="fa-solid fa-plus text-[9px]" />
            </span>
            <span>+ Tambah Toko Baru</span>
          </button>
        </header>

        {/* Notifications */}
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
        {categoryError && (
          <div className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-[#BA1A1A]" role="alert">
            Kategori gagal dimuat: {categoryError}
          </div>
        )}
        {loadError && (
          <div className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-[#BA1A1A]" role="alert">
            Daftar toko gagal dimuat: {loadError}
          </div>
        )}

        {/* 2. Metric Stat Cards Grid */}
        <section
          aria-label="Ringkasan statistik toko"
          className="mb-4 grid w-full grid-cols-1 gap-4 md:grid-cols-3"
        >
          {/* Card 1: TOTAL TOKO */}
          <article className="relative flex flex-col justify-between overflow-hidden rounded-xl border border-[#DFE4DF]/70 bg-white p-4 shadow-sm">
            <div className="relative z-[1] flex items-start justify-between gap-2.5">
              <div className="min-w-0">
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#414941]">
                  TOTAL TOKO
                </span>
                <strong className="mt-1 block text-2xl font-bold leading-tight text-[#181D1A]">
                  {totalStores}
                </strong>
              </div>
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#C2DC80]/40 text-sm text-[#4B6515]">
                <i className="fa-solid fa-store" />
              </span>
            </div>
            <div className="relative z-[1] mt-3 flex items-center justify-between gap-2 text-[11px] font-medium">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#204E2B]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#204E2B]" />
                {activeCount} Aktif
              </span>
              <span className="text-[#414941]">bulan ini</span>
            </div>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -right-4 -bottom-4 h-14 w-14 rounded-full bg-[#C2DC80]/55 blur-lg"
            />
          </article>

          {/* Card 2: MAKANAN & KULINER */}
          <article className="relative flex flex-col justify-between overflow-hidden rounded-xl border border-[#DFE4DF]/70 bg-white p-4 shadow-sm">
            <div className="relative z-[1] flex items-start justify-between gap-2.5">
              <div className="min-w-0">
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#414941]">
                  MAKANAN &amp; KULINER
                </span>
                <div className="mt-1 flex items-baseline gap-1.5">
                  <strong className="text-2xl font-bold leading-tight text-[#181D1A]">
                    {foodCount}
                  </strong>
                  <span className="text-[11px] font-semibold text-[#414941]">
                    Unit Kios
                  </span>
                </div>
              </div>
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#FBBF24]/40 text-sm text-[#F59E0B]">
                <i className="fa-solid fa-tag" />
              </span>
            </div>
            <div className="relative z-[1] mt-3 space-y-1">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EBEFEA]">
                <div
                  className="h-full rounded-full bg-[#FBBF24] transition-all duration-300"
                  style={{ width: `${Math.min(100, Math.max(0, foodPct))}%` }}
                />
              </div>
              <p className="m-0 text-[11px] font-medium text-[#414941]">
                {foodPct}% dari keseluruhan pasar
              </p>
            </div>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -right-4 -bottom-4 h-14 w-14 rounded-full bg-[#FBBF24]/45 blur-lg"
            />
          </article>

          {/* Card 3: KOMODITAS / PANGAN */}
          <article className="relative flex flex-col justify-between overflow-hidden rounded-xl border border-[#DFE4DF]/70 bg-white p-4 shadow-sm">
            <div className="relative z-[1] flex items-start justify-between gap-2.5">
              <div className="min-w-0">
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#414941]">
                  KOMODITAS / PANGAN
                </span>
                <div className="mt-1 flex items-baseline gap-1.5">
                  <strong className="text-2xl font-bold leading-tight text-[#181D1A]">
                    {commodityCount}
                  </strong>
                  <span className="text-[11px] font-semibold text-[#414941]">
                    Unit Kios
                  </span>
                </div>
              </div>
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#C2DC80]/40 text-sm text-[#4B6515]">
                <i className="fa-solid fa-basket-shopping" />
              </span>
            </div>
            <div className="relative z-[1] mt-3 space-y-1">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EBEFEA]">
                <div
                  className="h-full rounded-full bg-[#16A34A] transition-all duration-300"
                  style={{ width: `${Math.min(100, Math.max(0, commodityPct))}%` }}
                />
              </div>
              <p className="m-0 text-[11px] font-medium text-[#414941]">
                {commodityPct}% komoditas pangan basah
              </p>
            </div>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -right-4 -bottom-4 h-14 w-14 rounded-full bg-[#C2DC80]/55 blur-lg"
            />
          </article>
        </section>

        {/* 3. Main Management Container */}
        <section className="overflow-hidden rounded-xl border border-[#DFE4DF] bg-white shadow-sm">
          {/* Filter Toolbar */}
          <div className="bg-[#C2DC80]/50 p-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <label className="flex h-9 min-w-[200px] flex-1 items-center gap-2.5 rounded-full bg-white px-3.5 text-[#414941] shadow-2xs focus-within:ring-2 focus-within:ring-[#4B6515]/40">
                <i className="fa-solid fa-magnifying-glass text-[11px] text-[#4B6515]" />
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Cari nama toko, pemilik, atau ID kios..."
                  aria-label="Cari toko"
                  className="w-full min-w-0 border-0 bg-transparent text-xs font-medium text-[#181D1A] outline-none placeholder:text-[#6B7280]"
                />
              </label>

              <select
                aria-label="Semua Kategori"
                value={categoryFilter}
                onChange={(event) => setCategoryFilter(event.target.value)}
                className="h-9 cursor-pointer rounded-lg border border-[#DFE4DF] bg-white px-3 py-1.5 text-xs font-semibold text-[#181D1A] focus:outline-2 focus:outline-[#4B6515]"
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
                className="h-9 cursor-pointer rounded-lg border border-[#DFE4DF] bg-white px-3 py-1.5 text-xs font-semibold text-[#181D1A] focus:outline-2 focus:outline-[#4B6515]"
              >
                <option value="">Semua Status</option>
                <option value="buka">Aktif / Terverifikasi</option>
                <option value="menunggu_verifikasi">Menunggu Verifikasi</option>
                <option value="tutup">Nonaktif / Tutup</option>
              </select>

              <select
                aria-label="Semua Zona (Blok)"
                value={zoneFilter}
                onChange={(event) => setZoneFilter(event.target.value)}
                className="h-9 cursor-pointer rounded-lg border border-[#DFE4DF] bg-white px-3 py-1.5 text-xs font-semibold text-[#181D1A] focus:outline-2 focus:outline-[#4B6515]"
              >
                <option value="">Semua Zona (Blok)</option>
                {zoneOptions.map((zone) => (
                  <option key={zone} value={zone}>
                    {zone}
                  </option>
                ))}
              </select>

              <button
                type="button"
                aria-expanded={showExtraFilters}
                onClick={() => setShowExtraFilters((open) => !open)}
                className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                  showExtraFilters || onlyActiveVerified || onlyWithProducts
                    ? "border-[#4B6515] bg-[#4B6515] text-white"
                    : "border-[#DFE4DF] bg-white text-[#181D1A] hover:bg-[#EEF5DF]"
                }`}
              >
                <i className="fa-solid fa-sliders text-[11px]" />
                <span>Filter Tambahan</span>
              </button>
            </div>

            {showExtraFilters && (
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#DFE4DF] bg-white/90 px-3.5 py-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-4">
                  <label className="flex cursor-pointer items-center gap-2 font-medium text-[#181D1A]">
                    <input
                      type="checkbox"
                      checked={onlyActiveVerified}
                      onChange={(event) => setOnlyActiveVerified(event.target.checked)}
                      className="h-3.5 w-3.5 accent-[#4B6515]"
                    />
                    <span>Hanya toko aktif &amp; terverifikasi</span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 font-medium text-[#181D1A]">
                    <input
                      type="checkbox"
                      checked={onlyWithProducts}
                      onChange={(event) => setOnlyWithProducts(event.target.checked)}
                      className="h-3.5 w-3.5 accent-[#4B6515]"
                    />
                    <span>Hanya toko dengan katalog produk</span>
                  </label>
                </div>
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="inline-flex items-center gap-1.5 font-semibold text-[#4B6515] hover:underline"
                >
                  <i className="fa-solid fa-rotate-right text-[11px]" />
                  <span>Reset Semua Filter</span>
                </button>
              </div>
            )}
          </div>

          {/* Stores Table */}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] border-collapse text-left">
              <thead>
                <tr className="h-10 border-y border-[#DFE4DF] bg-[#C2DC80]/50 text-[10px] font-semibold uppercase tracking-wider text-[#414941]">
                  <th className="w-10 px-3.5 py-2.5 text-center">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={toggleSelectAllVisible}
                      aria-label="Pilih semua toko di halaman ini"
                      className="h-3.5 w-3.5 cursor-pointer accent-[#4B6515]"
                    />
                  </th>
                  <th className="px-3.5 py-2.5">INFORMASI TOKO</th>
                  <th className="px-3.5 py-2.5">PEMILIK &amp; KONTAK</th>
                  <th className="px-3.5 py-2.5">KATEGORI</th>
                  <th className="px-3.5 py-2.5">RATING &amp; TRANSAKSI</th>
                  <th className="px-3.5 py-2.5">STATUS TOKO</th>
                  <th className="px-3.5 py-2.5 text-right">AKSI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DFE4DF] text-xs">
                {isLoading && stores.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-12 text-center text-xs font-medium text-[#414941]">
                      Memuat daftar toko dari Supabase...
                    </td>
                  </tr>
                ) : paginatedStores.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-12 text-center text-xs font-medium text-[#414941]">
                      Tidak ada toko yang cocok dengan filter pencarian.
                    </td>
                  </tr>
                ) : (
                  paginatedStores.map((store) => {
                    const isChecked = selectedIds.has(store.id);
                    const thumbSrc = store.logoUrl || store.bannerUrl;
                    const placeholder = getCategoryPlaceholderTheme(store.category);
                    const { block, area } = splitZoneAndBlock(store.zone, store.id);
                    const statusBadge = getStatusBadge(store.status);
                    const canManage = canManageStore();

                    return (
                      <tr
                        key={store.id}
                        className={`transition-colors ${
                          isChecked ? "bg-[#F6FBF5]" : "hover:bg-[#F6FBF5]/70"
                        }`}
                      >
                        <td className="px-3.5 py-2.5 text-center">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleSelectOne(store.id)}
                            aria-label={`Pilih ${store.name}`}
                            className="h-3.5 w-3.5 cursor-pointer accent-[#4B6515]"
                          />
                        </td>

                        {/* INFORMASI TOKO */}
                        <td className="px-3.5 py-2.5">
                          <div className="flex min-w-0 items-center gap-3">
                            {thumbSrc ? (
                              <div className="h-10 w-10 shrink-0 overflow-hidden rounded-xl border border-[#DFE4DF] bg-white">
                                <Image
                                  src={thumbSrc}
                                  alt={store.name}
                                  width={40}
                                  height={40}
                                  unoptimized
                                  className="h-full w-full object-cover"
                                />
                              </div>
                            ) : (
                              <div
                                className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl text-sm ${placeholder.bg} ${placeholder.fg}`}
                              >
                                <i className={`fa-solid ${placeholder.icon}`} />
                              </div>
                            )}

                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <strong className="truncate text-[13px] font-bold leading-snug text-[#181D1A]">
                                  {store.name}
                                </strong>
                                {store.status === "buka" && (
                                  <i
                                    className="fa-solid fa-circle-check shrink-0 text-[11px] text-[#496800]"
                                    title="Terverifikasi"
                                  />
                                )}
                              </div>
                              <p className="mt-0.5 mb-0 text-[11px] text-[#414941]">
                                @{store.slug || `toko-${store.id}`}
                              </p>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] text-[#414941]">
                                <span className="rounded bg-[#EBEFEA] px-1.5 py-0.5 text-[10px] font-medium text-[#181D1A]">
                                  {block}
                                </span>
                                <span>• {area}</span>
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* PEMILIK & KONTAK */}
                        <td className="px-3.5 py-2.5">
                          <div className="flex flex-col gap-0.5">
                            <span className="text-xs font-semibold text-[#181D1A]">
                              {store.owner || "—"}
                            </span>
                            <span className="inline-flex items-center gap-1.5 text-[11px] text-[#414941]">
                              <i className="fa-solid fa-phone text-[9px] text-[#6B7280]" />
                              <span>{store.phone || "Belum diisi"}</span>
                            </span>
                          </div>
                        </td>

                        {/* KATEGORI */}
                        <td className="px-3.5 py-2.5">
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#C2DC80]/50 px-2.5 py-0.5 text-[11px] font-semibold text-[#4B6515]">
                            <span className="h-1.5 w-1.5 rounded-full bg-[#4B6515]" />
                            <span>{store.category}</span>
                          </span>
                        </td>

                        {/* RATING & TRANSAKSI */}
                        <td className="px-3.5 py-2.5">
                          <div className="flex flex-col gap-0.5">
                            <div className="inline-flex items-center gap-1 text-xs">
                              <i className="fa-solid fa-star text-[#F59E0B]" />
                              <strong className="font-bold text-[#181D1A]">
                                {store.reviewCount > 0 ? store.rating.toFixed(1) : "0.0"}
                              </strong>
                              <span className="text-[#414941]">/ 5.0</span>
                            </div>
                            <span className="text-[11px] text-[#414941]">
                              {store.productCount} produk • {store.reviewCount} ulasan
                            </span>
                          </div>
                        </td>

                        {/* STATUS TOKO */}
                        <td className="px-3.5 py-2.5">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusBadge.badgeClass}`}
                          >
                            <i className={`fa-regular ${statusBadge.icon}`} />
                            <span>{statusBadge.label}</span>
                          </span>
                        </td>

                        {/* AKSI */}
                        <td className="px-3.5 py-2.5 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              disabled={!canManage || isMutating}
                              onClick={() => {
                                void openStoreDetails(store.id);
                              }}
                              title={`Lihat detail ${store.name}`}
                              aria-label={`Lihat detail ${store.name}`}
                              className="grid h-7 w-7 cursor-pointer place-items-center rounded-lg border border-[#DFE4DF] bg-white text-[11px] text-[#414941] transition hover:bg-[#EEF5DF] hover:text-[#204E2B] disabled:opacity-40"
                            >
                              <i className="fa-regular fa-eye" />
                            </button>
                            <button
                              type="button"
                              disabled={!canManage || isMutating}
                              onClick={() => {
                                void openStoreEditor(store.id);
                              }}
                              title={`Edit ${store.name}`}
                              aria-label={`Edit ${store.name}`}
                              className="grid h-7 w-7 cursor-pointer place-items-center rounded-lg border border-[#DFE4DF] bg-white text-[11px] text-[#414941] transition hover:bg-[#EEF5DF] hover:text-[#4B6515] disabled:opacity-40"
                            >
                              <i className="fa-solid fa-pen" />
                            </button>
                            <button
                              type="button"
                              disabled={!canManage || isMutating}
                              onClick={() => setActionMenuStore(store)}
                              title={`Opsi lainnya untuk ${store.name}`}
                              aria-label={`Opsi lainnya untuk ${store.name}`}
                              className="grid h-7 w-7 cursor-pointer place-items-center rounded-lg border border-[#DFE4DF] bg-white text-[11px] text-[#414941] transition hover:bg-[#EEF5DF] hover:text-[#181D1A] disabled:opacity-40"
                            >
                              <i className="fa-solid fa-ellipsis-vertical" />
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

          {/* Pagination Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#DFE4DF] bg-white px-4 py-3 text-xs text-[#414941]">
            <span>
              Menampilkan <strong className="text-[#181D1A]">{startIndex}–{endIndex}</strong> dari{" "}
              <strong className="text-[#181D1A]">{filteredStores.length}</strong> toko
            </span>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
                className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-[#DFE4DF] bg-white px-3 text-xs font-semibold text-[#181D1A] transition hover:bg-[#F6FBF5] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <i className="fa-solid fa-chevron-left text-[10px]" />
                <span>Sebelumnya</span>
              </button>
              <span className="px-2 text-xs font-semibold text-[#181D1A]">
                Halaman {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((page) => Math.min(totalPages, page + 1))}
                className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-[#DFE4DF] bg-white px-3 text-xs font-semibold text-[#181D1A] transition hover:bg-[#F6FBF5] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <span>Berikutnya</span>
                <i className="fa-solid fa-chevron-right text-[10px]" />
              </button>
            </div>
          </div>

          {/* Batch Actions Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#DFE4DF] bg-[#C2DC80]/50 px-4 py-3">
            <div className="flex items-center gap-3">
              <span className="text-xs font-semibold text-[#414941]">Terpilih:</span>
              <span className="rounded-full bg-[#C2DC80] px-2.5 py-0.5 text-xs font-bold text-[#204E2B]">
                {selectedIds.size} Toko
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <span className="hidden h-5 w-px bg-[#9BB95B] sm:inline-block" aria-hidden="true" />
              <button
                type="button"
                disabled={selectedIds.size === 0 || isMutating}
                onClick={() => {
                  void removeSelectedStores();
                }}
                className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-red-200 bg-white px-3.5 text-xs font-semibold text-[#BA1A1A] transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <i className="fa-solid fa-trash-can" />
                <span>Hapus Terpilih</span>
              </button>
              {canEditStatus && (
                <button
                  type="button"
                  disabled={selectedIds.size === 0 || isMutating}
                  onClick={() => {
                    void deactivateSelectedStores();
                  }}
                  className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-[#DFE4DF] bg-white px-3.5 text-xs font-semibold text-[#204E2B] transition hover:bg-[#F6FBF5] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <i className="fa-regular fa-circle-pause" />
                  <span>Nonaktifkan Sementara</span>
                </button>
              )}
            </div>
          </div>
        </section>
      </main>

      {/* Modals */}
      <TambahTokoBaru
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onSave={saveNewStore}
        categoryOptions={categories}
        canEditStatus={canEditStatus}
        allowPhotoUpload={true}
      />

      {editingStore && (
        <TambahTokoBaru
          key={editingStore.id}
          isOpen
          isEditing
          initialData={toFormData(editingStore)}
          categoryOptions={categories}
          canEditStatus={canEditStatus}
          allowPhotoUpload={true}
          onClose={() => setEditingStore(null)}
          onSave={(data) => saveEditedStore(editingStore, data)}
        />
      )}

      {viewingStore && (
        <StoreDetailsDialog
          store={viewingStore}
          onClose={() => setViewingStore(null)}
        />
      )}

      {actionMenuStore && (
        <StoreMoreActionsDialog
          store={actionMenuStore}
          canEditStatus={canEditStatus}
          busy={isMutating}
          onClose={() => setActionMenuStore(null)}
          onView={() => {
            void openStoreDetails(actionMenuStore.id);
          }}
          onEdit={() => {
            void openStoreEditor(actionMenuStore.id);
          }}
          onToggleStatus={() => {
            void toggleSingleStoreStatus(actionMenuStore);
          }}
          onDelete={() => {
            void removeStore(actionMenuStore);
          }}
        />
      )}
    </AdminLayout>
  );
}
