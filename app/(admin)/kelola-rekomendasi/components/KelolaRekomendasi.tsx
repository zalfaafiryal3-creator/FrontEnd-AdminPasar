"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import AdminLayout from "../../../../components/AdminLayout";
import { ApiError } from "../../../../lib/api";
import {
  addRecommendedProduct,
  addRecommendedStore,
  deleteRecommendedProduct,
  deleteRecommendedStore,
  getRecommendationsAdminData,
  updateRecommendedProduct,
  updateRecommendedStore,
  type AdminRecommendationsData,
  type RecommendedProductItem,
  type RecommendedStoreItem,
} from "../../../../lib/recommendation-api";
import {
  AddRecommendedStoreModal,
  ProductRecommendationModal,
} from "./RecommendationModals";

type ActiveTab = "stores" | "curated" | "featured";

function formatRupiah(value: number) {
  return `Rp ${value.toLocaleString("id-ID")}`;
}

function getNextOrder(items: Array<{ sortOrder: number }>) {
  if (items.length === 0) return 1;
  return Math.max(...items.map((item) => item.sortOrder)) + 1;
}

function ThumbnailAvatar({
  src,
  alt,
  fallbackIcon,
}: {
  src: string | null;
  alt: string;
  fallbackIcon: string;
}) {
  if (src) {
    return (
      <img
        src={src}
        alt={alt}
        className="h-10 w-10 shrink-0 rounded-xl border border-[#dce7c1] object-cover bg-[#f7fbec]"
      />
    );
  }

  return (
    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#dce7c1] bg-[#eef6d9] text-[#4B6515]">
      <i className={`fa-solid ${fallbackIcon} text-sm`} />
    </div>
  );
}

function MobileStatusSwitch({
  active,
  disabled,
  onToggle,
}: {
  active: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onToggle}
      aria-pressed={active}
      className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-[11px] font-bold transition ${
        active
          ? "bg-[#e3f3c8] text-[#4B6515] hover:bg-[#d5ebb0]"
          : "bg-[#f3f1ee] text-[#594045] hover:bg-[#e6e1dc]"
      } disabled:cursor-not-allowed disabled:opacity-50`}
    >
      <span
        className={`h-2 w-2 rounded-full ${
          active ? "bg-[#4B6515]" : "bg-[#9c8c90]"
        }`}
      />
      {active ? "Aktif" : "Nonaktif"}
    </button>
  );
}

function RowActions({
  index,
  total,
  busy,
  onMoveUp,
  onMoveDown,
  onEdit,
  onDelete,
}: {
  index: number;
  total: number;
  busy: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onEdit?: () => void;
  onDelete: () => void;
}) {
  const buttonClass =
    "flex h-8 w-8 items-center justify-center rounded-lg border border-[#dce5c6] bg-white text-xs text-[#4B6515] transition hover:bg-[#f2f7e4] disabled:cursor-not-allowed disabled:opacity-35";

  return (
    <div className="flex items-center justify-end gap-1.5">
      {onEdit ? (
        <button
          type="button"
          disabled={busy}
          onClick={onEdit}
          title="Edit detail kurasi"
          aria-label="Edit detail kurasi"
          className={buttonClass}
        >
          <i className="fa-solid fa-pen-to-square" />
        </button>
      ) : null}
      <button
        type="button"
        disabled={busy || index === 0}
        onClick={onMoveUp}
        title="Naikkan urutan"
        aria-label="Naikkan urutan"
        className={buttonClass}
      >
        <i className="fa-solid fa-arrow-up" />
      </button>
      <button
        type="button"
        disabled={busy || index === total - 1}
        onClick={onMoveDown}
        title="Turunkan urutan"
        aria-label="Turunkan urutan"
        className={buttonClass}
      >
        <i className="fa-solid fa-arrow-down" />
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={onDelete}
        title="Hapus dari rekomendasi"
        aria-label="Hapus dari rekomendasi"
        className="flex h-8 w-8 items-center justify-center rounded-lg border border-red-200 bg-white text-xs text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-35"
      >
        <i className="fa-solid fa-trash-can" />
      </button>
    </div>
  );
}

export default function KelolaRekomendasi() {
  const [data, setData] = useState<AdminRecommendationsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [activeTab, setActiveTab] = useState<ActiveTab>("stores");
  const [search, setSearch] = useState("");
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [submittingModal, setSubmittingModal] = useState(false);

  const [storeModalOpen, setStoreModalOpen] = useState(false);
  const [productModalState, setProductModalState] = useState<{
    open: boolean;
    section: "curated" | "featured";
    editing: RecommendedProductItem | null;
  }>({
    open: false,
    section: "curated",
    editing: null,
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await getRecommendationsAdminData();
      setData(result);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal memuat data manajemen rekomendasi.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const stores = useMemo(
    () => data?.recommendedStores ?? [],
    [data?.recommendedStores],
  );
  const curated = useMemo(
    () => data?.curatedProducts ?? [],
    [data?.curatedProducts],
  );
  const featured = useMemo(
    () => data?.featuredProducts ?? [],
    [data?.featuredProducts],
  );

  const activeStoreCount = useMemo(
    () => stores.filter((item) => item.isActive).length,
    [stores],
  );
  const activeCuratedAndFeaturedCount = useMemo(
    () =>
      curated.filter((item) => item.isActive).length +
      featured.filter((item) => item.isActive).length,
    [curated, featured],
  );
  const remainingStoreSlots = useMemo(() => {
    const maxSlots = data?.maxStoreSlots ?? 10;
    return Math.max(0, maxSlots - activeStoreCount);
  }, [data?.maxStoreSlots, activeStoreCount]);

  const query = search.trim().toLowerCase();

  const filteredStores = useMemo(
    () =>
      stores.filter(
        (item) =>
          !query ||
          item.storeName.toLowerCase().includes(query) ||
          item.categoryName.toLowerCase().includes(query) ||
          item.zone.toLowerCase().includes(query),
      ),
    [stores, query],
  );

  const filteredCurated = useMemo(
    () =>
      curated.filter(
        (item) =>
          !query ||
          item.productName.toLowerCase().includes(query) ||
          item.storeName.toLowerCase().includes(query) ||
          item.badgeLabel.toLowerCase().includes(query),
      ),
    [curated, query],
  );

  const filteredFeatured = useMemo(
    () =>
      featured.filter(
        (item) =>
          !query ||
          item.productName.toLowerCase().includes(query) ||
          item.storeName.toLowerCase().includes(query),
      ),
    [featured, query],
  );

  const existingStoreIds = useMemo(
    () => new Set(stores.map((item) => item.storeId)),
    [stores],
  );
  const existingCuratedProductIds = useMemo(
    () => new Set(curated.map((item) => item.productId)),
    [curated],
  );
  const existingFeaturedProductIds = useMemo(
    () => new Set(featured.map((item) => item.productId)),
    [featured],
  );

  async function runAction(key: string, fn: () => Promise<void>, successText: string) {
    setBusyKey(key);
    setError("");
    setNotice("");
    try {
      await fn();
      await loadData();
      setNotice(successText);
    } catch (err) {
      setError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat memperbarui data.",
      );
    } finally {
      setBusyKey(null);
    }
  }

  function openAddModalForTab() {
    if (activeTab === "stores") {
      setStoreModalOpen(true);
      return;
    }
    setProductModalState({
      open: true,
      section: activeTab === "curated" ? "curated" : "featured",
      editing: null,
    });
  }

  async function handleSaveStore(payload: {
    storeId: number;
    sortOrder: number;
    isActive: boolean;
  }) {
    setSubmittingModal(true);
    setError("");
    setNotice("");
    try {
      await addRecommendedStore(payload);
      setStoreModalOpen(false);
      await loadData();
      setNotice("Toko rekomendasi berhasil ditambahkan untuk aplikasi mobile.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal menyimpan toko rekomendasi.",
      );
    } finally {
      setSubmittingModal(false);
    }
  }

  async function handleSaveProduct(payload: {
    editingId: number | null;
    productId: number;
    section: "curated" | "featured";
    badgeLabel: string;
    shortDescription: string;
    sortOrder: number;
    isActive: boolean;
  }) {
    setSubmittingModal(true);
    setError("");
    setNotice("");
    try {
      if (payload.editingId) {
        await updateRecommendedProduct(payload.editingId, {
          badgeLabel: payload.badgeLabel,
          shortDescription: payload.shortDescription,
          sortOrder: payload.sortOrder,
          isActive: payload.isActive,
        });
      } else {
        await addRecommendedProduct({
          productId: payload.productId,
          section: payload.section,
          badgeLabel: payload.badgeLabel,
          shortDescription: payload.shortDescription,
          sortOrder: payload.sortOrder,
          isActive: payload.isActive,
        });
      }
      setProductModalState((prev) => ({ ...prev, open: false, editing: null }));
      await loadData();
      setNotice(
        payload.editingId
          ? "Detail rekomendasi produk berhasil diperbarui."
          : "Produk berhasil ditambahkan ke daftar rekomendasi mobile.",
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal menyimpan rekomendasi produk.",
      );
    } finally {
      setSubmittingModal(false);
    }
  }

  const tabs: Array<{
    id: ActiveTab;
    label: string;
    count: number;
    icon: string;
  }> = [
    {
      id: "stores",
      label: "Toko Rekomendasi",
      count: stores.length,
      icon: "fa-store",
    },
    {
      id: "curated",
      label: "Kurasi Pilihan (Rekomendasi Untuk Kamu)",
      count: curated.length,
      icon: "fa-star",
    },
    {
      id: "featured",
      label: "Produk Pilihan",
      count: featured.length,
      icon: "fa-thumbs-up",
    },
  ];

  return (
    <AdminLayout activePage="recommendations" label="Kelola Rekomendasi">
      <div className="mx-auto max-w-7xl space-y-6">
        {/* Header & Breadcrumb */}
        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#d6e4b8] bg-white p-6 shadow-xs lg:flex-row lg:items-center">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-[11px] font-bold tracking-wider text-[#6e8537] uppercase">
              <span>ADMIN PANEL</span>
              <i className="fa-solid fa-chevron-right text-[9px] text-[#9fb173]" />
              <span className="text-[#4B6515]">MANAJEMEN REKOMENDASI</span>
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight text-[#25330b] sm:text-[26px]">
              Kelola Rekomendasi Mobile
            </h1>
            <p className="max-w-3xl text-sm leading-relaxed text-[#5e6a47]">
              Pilih dan atur daftar toko rekomendasi, kurasi pilihan, serta
              produk pilihan yang tampil di aplikasi mobile Pasar Oro-Oro Dowo.
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            <button
              type="button"
              onClick={openAddModalForTab}
              disabled={loading || data?.tableReady === false}
              className="inline-flex items-center gap-2 rounded-xl bg-[#4B6515] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#3c5210] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <i className="fa-solid fa-plus text-xs" />
              <span>+ Tambah Rekomendasi</span>
            </button>
          </div>
        </div>

        {/* Warning if SQL table hasn't been created in Supabase */}
        {data && !data.tableReady && data.warning ? (
          <div className="rounded-2xl border border-[#FBBF24] bg-[#fffbeb] p-4 text-sm text-[#594045] shadow-xs">
            <div className="flex items-start gap-3">
              <i className="fa-solid fa-triangle-exclamation mt-0.5 text-base text-[#d97706]" />
              <div>
                <p className="font-bold text-[#92400e]">
                  Migrasi Tabel Supabase Diperlukan
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[#78350f]">
                  {data.warning} Aplikasi mobile saat ini tetap memakai data
                  bawaan hingga tabel{" "}
                  <code className="rounded bg-[#fef3c7] px-1.5 py-0.5 font-mono text-[11px]">
                    &quot;RecommendedStore&quot;
                  </code>{" "}
                  dan{" "}
                  <code className="rounded bg-[#fef3c7] px-1.5 py-0.5 font-mono text-[11px]">
                    &quot;RecommendedProduct&quot;
                  </code>{" "}
                  dibuat.
                </p>
              </div>
            </div>
          </div>
        ) : null}

        {error ? (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError("")}
              className="text-red-500 hover:text-red-700"
            >
              <i className="fa-solid fa-xmark" />
            </button>
          </div>
        ) : null}

        {notice ? (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#C2DC80] bg-[#f4fae6] px-4 py-3 text-xs font-semibold text-[#4B6515]">
            <span className="inline-flex items-center gap-2">
              <i className="fa-solid fa-circle-check" />
              {notice}
            </span>
            <button
              type="button"
              onClick={() => setNotice("")}
              className="text-[#4B6515] hover:opacity-75"
            >
              <i className="fa-solid fa-xmark" />
            </button>
          </div>
        ) : null}

        {/* 3 Summary KPI Cards */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="rounded-2xl border border-[#d6e4b8] bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold tracking-wider text-[#6d7e4a] uppercase">
                TOKO REKOMENDASI AKTIF
              </span>
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#C2DC80]/45 text-[#4B6515]">
                <i className="fa-solid fa-store text-base" />
              </span>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-3xl font-extrabold text-[#25330b]">
                {activeStoreCount}
              </span>
              <span className="text-xs font-semibold text-[#6b7753]">
                toko tampil di mobile
              </span>
            </div>
            <p className="mt-2 text-xs text-[#6f7b58]">
              Total terdaftar: {stores.length} toko ({stores.length - activeStoreCount} nonaktif)
            </p>
          </div>

          <div className="rounded-2xl border border-[#d6e4b8] bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold tracking-wider text-[#6d7e4a] uppercase">
                KURASI &amp; PRODUK PILIHAN
              </span>
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FBBF24]/25 text-[#9a6700]">
                <i className="fa-solid fa-star text-base" />
              </span>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-3xl font-extrabold text-[#25330b]">
                {activeCuratedAndFeaturedCount}
              </span>
              <span className="text-xs font-semibold text-[#6b7753]">
                produk aktif disorot
              </span>
            </div>
            <p className="mt-2 text-xs text-[#6f7b58]">
              {curated.filter((item) => item.isActive).length} Kurasi Pilihan •{" "}
              {featured.filter((item) => item.isActive).length} Produk Pilihan
            </p>
          </div>

          <div className="rounded-2xl border border-[#d6e4b8] bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold tracking-wider text-[#6d7e4a] uppercase">
                SLOT REKOMENDASI TERSISA
              </span>
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#594045]/10 text-[#594045]">
                <i className="fa-solid fa-layer-group text-base" />
              </span>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-3xl font-extrabold text-[#25330b]">
                {remainingStoreSlots}
              </span>
              <span className="text-xs font-semibold text-[#6b7753]">
                dari {data?.maxStoreSlots ?? 10} slot toko unggulan
              </span>
            </div>
            <p className="mt-2 text-xs text-[#6f7b58]">
              Batas ideal carousel Toko Rekomendasi di beranda mobile.
            </p>
          </div>
        </div>

        {/* Tab Navigation + Search + Table Container */}
        <div className="rounded-2xl border border-[#d6e4b8] bg-white shadow-xs">
          <div className="flex flex-col justify-between gap-4 border-b border-[#e8f0d4] p-4 sm:p-5 lg:flex-row lg:items-center">
            <div className="flex flex-wrap gap-2">
              {tabs.map((tab) => {
                const isSelected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(tab.id);
                      setSearch("");
                    }}
                    className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
                      isSelected
                        ? "bg-[#C2DC80] text-[#4B6515] shadow-xs"
                        : "bg-[#f6faec] text-[#594045] hover:bg-[#eaf3d3]"
                    }`}
                  >
                    <i className={`fa-solid ${tab.icon}`} />
                    <span>{tab.label}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] ${
                        isSelected
                          ? "bg-[#4B6515] text-white"
                          : "bg-white text-[#594045]"
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="relative w-full lg:w-72">
              <i className="fa-solid fa-magnifying-glass pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-xs text-[#7f8c66]" />
              <input
                type="text"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={
                  activeTab === "stores"
                    ? "Cari toko, blok kios, kategori..."
                    : "Cari produk, toko, atau badge..."
                }
                className="w-full rounded-xl border border-[#d5e1ba] bg-[#fafcf5] py-2 pr-3.5 pl-9 text-xs text-[#2b3b0f] focus:border-[#4B6515] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          {loading ? (
            <div className="flex items-center justify-center gap-3 py-16 text-sm font-medium text-[#5e6a47]">
              <i className="fa-solid fa-spinner fa-spin text-[#4B6515]" />
              <span>Memuat data rekomendasi dari Supabase...</span>
            </div>
          ) : activeTab === "stores" ? (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#e8f0d4] bg-[#f8fbef] text-[11px] font-bold tracking-wider text-[#4B6515] uppercase">
                    <th className="w-20 px-5 py-3.5">Urutan</th>
                    <th className="px-5 py-3.5">Nama Toko &amp; Kios</th>
                    <th className="px-5 py-3.5">Kategori</th>
                    <th className="px-5 py-3.5">Status Mobile</th>
                    <th className="px-5 py-3.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#edf3df] text-sm">
                  {filteredStores.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-5 py-12 text-center text-xs text-[#6f7b58]"
                      >
                        Belum ada Toko Rekomendasi. Klik{" "}
                        <strong>+ Tambah Rekomendasi</strong> untuk memilih toko
                        dari database.
                      </td>
                    </tr>
                  ) : (
                    filteredStores.map((item: RecommendedStoreItem, index) => (
                      <tr
                        key={item.id}
                        className="transition hover:bg-[#fbfdf6]"
                      >
                        <td className="px-5 py-3.5">
                          <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-lg bg-[#eef6d9] px-2 text-xs font-extrabold text-[#4B6515]">
                            #{item.sortOrder}
                          </span>
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-3">
                            <ThumbnailAvatar
                              src={item.photoUrl}
                              alt={item.storeName}
                              fallbackIcon="fa-store"
                            />
                            <div>
                              <p className="font-bold text-[#25330b]">
                                {item.storeName}
                              </p>
                              <p className="text-xs text-[#6e7b56]">
                                {item.zone} •{" "}
                                <span className="capitalize">
                                  {item.storeStatus.replace(/_/g, " ")}
                                </span>
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-3.5">
                          <span className="inline-flex rounded-full bg-[#fef3c7] px-2.5 py-1 text-[11px] font-bold text-[#78350f]">
                            {item.categoryName}
                          </span>
                        </td>
                        <td className="px-5 py-3.5">
                          <MobileStatusSwitch
                            active={item.isActive}
                            disabled={busyKey === `store-${item.id}`}
                            onToggle={() =>
                              void runAction(
                                `store-${item.id}`,
                                () =>
                                  updateRecommendedStore(item.id, {
                                    isActive: !item.isActive,
                                  }).then(() => undefined),
                                `Status mobile ${item.storeName} diubah ke ${
                                  !item.isActive ? "Aktif" : "Nonaktif"
                                }.`,
                              )
                            }
                          />
                        </td>
                        <td className="px-5 py-3.5">
                          <RowActions
                            index={index}
                            total={filteredStores.length}
                            busy={busyKey === `store-${item.id}`}
                            onMoveUp={() =>
                              void runAction(
                                `store-${item.id}`,
                                () =>
                                  updateRecommendedStore(item.id, {
                                    direction: "up",
                                  }).then(() => undefined),
                                `Urutan ${item.storeName} dinaikkan.`,
                              )
                            }
                            onMoveDown={() =>
                              void runAction(
                                `store-${item.id}`,
                                () =>
                                  updateRecommendedStore(item.id, {
                                    direction: "down",
                                  }).then(() => undefined),
                                `Urutan ${item.storeName} diturunkan.`,
                              )
                            }
                            onDelete={() =>
                              void runAction(
                                `store-${item.id}`,
                                () =>
                                  deleteRecommendedStore(item.id).then(
                                    () => undefined,
                                  ),
                                `${item.storeName} dihapus dari Toko Rekomendasi.`,
                              )
                            }
                          />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          ) : activeTab === "curated" ? (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#e8f0d4] bg-[#f8fbef] text-[11px] font-bold tracking-wider text-[#4B6515] uppercase">
                    <th className="w-20 px-5 py-3.5">Urutan</th>
                    <th className="px-5 py-3.5">Nama Produk &amp; Toko</th>
                    <th className="px-5 py-3.5">Label Badge</th>
                    <th className="px-5 py-3.5">Deskripsi Singkat</th>
                    <th className="px-5 py-3.5">Status Mobile</th>
                    <th className="px-5 py-3.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#edf3df] text-sm">
                  {filteredCurated.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-5 py-12 text-center text-xs text-[#6f7b58]"
                      >
                        Belum ada Kurasi Pilihan. Klik{" "}
                        <strong>+ Tambah Rekomendasi</strong> untuk menambahkan
                        sorotan &quot;Rekomendasi Untuk Kamu&quot;.
                      </td>
                    </tr>
                  ) : (
                    filteredCurated.map((item: RecommendedProductItem, index) => (
                      <tr
                        key={item.id}
                        className="transition hover:bg-[#fbfdf6]"
                      >
                        <td className="px-5 py-3.5">
                          <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-lg bg-[#eef6d9] px-2 text-xs font-extrabold text-[#4B6515]">
                            #{item.sortOrder}
                          </span>
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-3">
                            <ThumbnailAvatar
                              src={item.photoUrl}
                              alt={item.productName}
                              fallbackIcon="fa-bowl-food"
                            />
                            <div>
                              <p className="font-bold text-[#25330b]">
                                {item.productName}
                              </p>
                              <p className="text-xs text-[#6e7b56]">
                                {item.storeName} • {formatRupiah(item.price)}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-3.5">
                          <span className="inline-flex rounded-full bg-[#FBBF24]/25 px-3 py-1 text-[10px] font-extrabold tracking-wide text-[#4B6515] uppercase">
                            {item.badgeLabel || "PILIHAN PENGUNJUNG"}
                          </span>
                        </td>
                        <td className="max-w-xs px-5 py-3.5">
                          <p className="line-clamp-2 text-xs text-[#594045]">
                            {item.shortDescription || "—"}
                          </p>
                        </td>
                        <td className="px-5 py-3.5">
                          <MobileStatusSwitch
                            active={item.isActive}
                            disabled={busyKey === `product-${item.id}`}
                            onToggle={() =>
                              void runAction(
                                `product-${item.id}`,
                                () =>
                                  updateRecommendedProduct(item.id, {
                                    isActive: !item.isActive,
                                  }).then(() => undefined),
                                `Status mobile ${item.productName} diubah ke ${
                                  !item.isActive ? "Aktif" : "Nonaktif"
                                }.`,
                              )
                            }
                          />
                        </td>
                        <td className="px-5 py-3.5">
                          <RowActions
                            index={index}
                            total={filteredCurated.length}
                            busy={busyKey === `product-${item.id}`}
                            onEdit={() =>
                              setProductModalState({
                                open: true,
                                section: "curated",
                                editing: item,
                              })
                            }
                            onMoveUp={() =>
                              void runAction(
                                `product-${item.id}`,
                                () =>
                                  updateRecommendedProduct(item.id, {
                                    direction: "up",
                                  }).then(() => undefined),
                                `Urutan ${item.productName} dinaikkan.`,
                              )
                            }
                            onMoveDown={() =>
                              void runAction(
                                `product-${item.id}`,
                                () =>
                                  updateRecommendedProduct(item.id, {
                                    direction: "down",
                                  }).then(() => undefined),
                                `Urutan ${item.productName} diturunkan.`,
                              )
                            }
                            onDelete={() =>
                              void runAction(
                                `product-${item.id}`,
                                () =>
                                  deleteRecommendedProduct(item.id).then(
                                    () => undefined,
                                  ),
                                `${item.productName} dihapus dari Kurasi Pilihan.`,
                              )
                            }
                          />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#e8f0d4] bg-[#f8fbef] text-[11px] font-bold tracking-wider text-[#4B6515] uppercase">
                    <th className="w-20 px-5 py-3.5">Urutan</th>
                    <th className="px-5 py-3.5">Nama Produk</th>
                    <th className="px-5 py-3.5">Nama Toko</th>
                    <th className="px-5 py-3.5">Harga</th>
                    <th className="px-5 py-3.5">Status Mobile</th>
                    <th className="px-5 py-3.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#edf3df] text-sm">
                  {filteredFeatured.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-5 py-12 text-center text-xs text-[#6f7b58]"
                      >
                        Belum ada Produk Pilihan. Klik{" "}
                        <strong>+ Tambah Rekomendasi</strong> untuk memilih
                        produk unggulan dari database.
                      </td>
                    </tr>
                  ) : (
                    filteredFeatured.map(
                      (item: RecommendedProductItem, index) => (
                        <tr
                          key={item.id}
                          className="transition hover:bg-[#fbfdf6]"
                        >
                          <td className="px-5 py-3.5">
                            <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-lg bg-[#eef6d9] px-2 text-xs font-extrabold text-[#4B6515]">
                              #{item.sortOrder}
                            </span>
                          </td>
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-3">
                              <ThumbnailAvatar
                                src={item.photoUrl}
                                alt={item.productName}
                                fallbackIcon="fa-utensils"
                              />
                              <div>
                                <p className="font-bold text-[#25330b]">
                                  {item.productName}
                                </p>
                                <p className="text-xs text-[#6e7b56]">
                                  {item.categoryName}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-5 py-3.5 font-medium text-[#594045]">
                            {item.storeName}
                          </td>
                          <td className="px-5 py-3.5 font-bold text-[#4B6515]">
                            {formatRupiah(item.price)}
                          </td>
                          <td className="px-5 py-3.5">
                            <MobileStatusSwitch
                              active={item.isActive}
                              disabled={busyKey === `featured-${item.id}`}
                              onToggle={() =>
                                void runAction(
                                  `featured-${item.id}`,
                                  () =>
                                    updateRecommendedProduct(item.id, {
                                      isActive: !item.isActive,
                                    }).then(() => undefined),
                                  `Status mobile ${item.productName} diubah ke ${
                                    !item.isActive ? "Aktif" : "Nonaktif"
                                  }.`,
                                )
                              }
                            />
                          </td>
                          <td className="px-5 py-3.5">
                            <RowActions
                              index={index}
                              total={filteredFeatured.length}
                              busy={busyKey === `featured-${item.id}`}
                              onMoveUp={() =>
                                void runAction(
                                  `featured-${item.id}`,
                                  () =>
                                    updateRecommendedProduct(item.id, {
                                      direction: "up",
                                    }).then(() => undefined),
                                  `Urutan ${item.productName} dinaikkan.`,
                                )
                              }
                              onMoveDown={() =>
                                void runAction(
                                  `featured-${item.id}`,
                                  () =>
                                    updateRecommendedProduct(item.id, {
                                      direction: "down",
                                    }).then(() => undefined),
                                  `Urutan ${item.productName} diturunkan.`,
                                )
                              }
                              onDelete={() =>
                                void runAction(
                                  `featured-${item.id}`,
                                  () =>
                                    deleteRecommendedProduct(item.id).then(
                                      () => undefined,
                                    ),
                                  `${item.productName} dihapus dari Produk Pilihan.`,
                                )
                              }
                            />
                          </td>
                        </tr>
                      ),
                    )
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <AddRecommendedStoreModal
        open={storeModalOpen}
        storeOptions={data?.storeOptions ?? []}
        existingStoreIds={existingStoreIds}
        nextSortOrder={getNextOrder(stores)}
        submitting={submittingModal}
        onClose={() => setStoreModalOpen(false)}
        onSubmit={handleSaveStore}
      />

      <ProductRecommendationModal
        open={productModalState.open}
        section={productModalState.section}
        editingItem={productModalState.editing}
        productOptions={data?.productOptions ?? []}
        existingProductIds={
          productModalState.section === "curated"
            ? existingCuratedProductIds
            : existingFeaturedProductIds
        }
        nextSortOrder={
          productModalState.section === "curated"
            ? getNextOrder(curated)
            : getNextOrder(featured)
        }
        submitting={submittingModal}
        onClose={() =>
          setProductModalState((prev) => ({
            ...prev,
            open: false,
            editing: null,
          }))
        }
        onSubmit={handleSaveProduct}
      />
    </AdminLayout>
  );
}
