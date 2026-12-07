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
        className="h-8 w-8 shrink-0 rounded-lg border border-[#dce7c1] object-cover bg-[#f7fbec]"
      />
    );
  }

  return (
    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#dce7c1] bg-[#eef6d9] text-[#4B6515]">
      <i className={`fa-solid ${fallbackIcon} text-xs`} />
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
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold transition ${
        active
          ? "bg-[#e3f3c8] text-[#4B6515] hover:bg-[#d5ebb0]"
          : "bg-[#f3f1ee] text-[#594045] hover:bg-[#e6e1dc]"
      } disabled:cursor-not-allowed disabled:opacity-50`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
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
    "flex h-7 w-7 items-center justify-center rounded-lg border border-[#dce5c6] bg-white text-[11px] text-[#4B6515] transition hover:bg-[#f2f7e4] disabled:cursor-not-allowed disabled:opacity-35";

  return (
    <div className="flex items-center justify-end gap-1">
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
        className="flex h-7 w-7 items-center justify-center rounded-lg border border-red-200 bg-white text-[11px] text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-35"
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
      <main className="flex min-h-[calc(100vh-56px)] w-full max-w-full min-w-0 flex-col bg-[#EEF5DF] p-5 text-[#181D1A] md:p-6 max-[640px]:p-3.5">
        {/* Header & Breadcrumb */}
        <div className="mb-1 text-[10px] font-semibold tracking-wider text-[#414941] uppercase">
          ADMIN PANEL &nbsp;&rsaquo;&nbsp; <span className="text-[#204E2B]">MANAJEMEN REKOMENDASI</span>
        </div>

        <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div className="max-w-3xl min-w-0">
            <h1 className="m-0 text-[22px] font-bold leading-tight text-[#181D1A] max-[640px]:text-xl">
              Kelola Rekomendasi Mobile
            </h1>
            <p className="mt-1 mb-0 text-xs text-[#414941]">
              Pilih dan atur daftar toko rekomendasi, kurasi pilihan, serta
              produk pilihan yang tampil di aplikasi mobile Pasar Oro-Oro Dowo.
            </p>
          </div>

          <button
            type="button"
            onClick={openAddModalForTab}
            disabled={loading || data?.tableReady === false}
            className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-2 rounded-lg border-0 bg-[#4B6515] px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#3c5210] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <i className="fa-solid fa-plus text-[11px]" />
            <span>Tambah Rekomendasi</span>
          </button>
        </header>

        {/* Warning if SQL table hasn't been created in Supabase */}
        {data && !data.tableReady && data.warning ? (
          <div className="mb-4 rounded-xl border border-[#FBBF24] bg-[#fffbeb] px-4 py-3 text-xs text-[#594045] shadow-xs">
            <div className="flex items-start gap-2.5">
              <i className="fa-solid fa-triangle-exclamation mt-0.5 text-sm text-[#d97706]" />
              <div>
                <p className="font-bold text-[#92400e]">
                  Migrasi Tabel Supabase Diperlukan
                </p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-[#78350f]">
                  {data.warning} Aplikasi mobile saat ini tetap memakai data
                  bawaan hingga tabel{" "}
                  <code className="rounded bg-[#fef3c7] px-1 py-0.5 font-mono text-[10px]">
                    &quot;RecommendedStore&quot;
                  </code>{" "}
                  dan{" "}
                  <code className="rounded bg-[#fef3c7] px-1 py-0.5 font-mono text-[10px]">
                    &quot;RecommendedProduct&quot;
                  </code>{" "}
                  dibuat.
                </p>
              </div>
            </div>
          </div>
        ) : null}

        {error ? (
          <div className="mb-4 flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-700">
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
          <div className="mb-4 flex items-center justify-between gap-2 rounded-xl border border-[#4B6515]/25 bg-[#F4F9E6] px-4 py-2.5 text-xs font-semibold text-[#204E2B]">
            <span className="inline-flex items-center gap-2">
              <i className="fa-solid fa-circle-check text-[#4B6515]" />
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
        <section className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <article className="flex flex-col justify-between rounded-xl border border-[#DFE4DF]/70 bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between gap-2.5">
              <div className="min-w-0">
                <span className="block text-[10px] font-semibold tracking-wider text-[#414941] uppercase">
                  TOKO REKOMENDASI AKTIF
                </span>
                <div className="mt-1 flex items-baseline gap-1.5">
                  <strong className="text-2xl font-bold leading-tight text-[#181D1A]">
                    {activeStoreCount}
                  </strong>
                  <span className="text-[11px] font-semibold text-[#414941]">
                    toko aktif
                  </span>
                </div>
              </div>
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#C2DC80]/40 text-sm text-[#4B6515]">
                <i className="fa-solid fa-store" />
              </span>
            </div>
            <p className="mt-3 mb-0 text-[11px] font-medium text-[#414941]">
              Total terdaftar: {stores.length} toko ({stores.length - activeStoreCount} nonaktif)
            </p>
          </article>

          <article className="flex flex-col justify-between rounded-xl border border-[#DFE4DF]/70 bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between gap-2.5">
              <div className="min-w-0">
                <span className="block text-[10px] font-semibold tracking-wider text-[#414941] uppercase">
                  KURASI &amp; PRODUK PILIHAN
                </span>
                <div className="mt-1 flex items-baseline gap-1.5">
                  <strong className="text-2xl font-bold leading-tight text-[#181D1A]">
                    {activeCuratedAndFeaturedCount}
                  </strong>
                  <span className="text-[11px] font-semibold text-[#414941]">
                    produk aktif
                  </span>
                </div>
              </div>
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#FBBF24]/40 text-sm text-[#F59E0B]">
                <i className="fa-solid fa-star" />
              </span>
            </div>
            <p className="mt-3 mb-0 text-[11px] font-medium text-[#414941]">
              {curated.filter((item) => item.isActive).length} Kurasi Pilihan •{" "}
              {featured.filter((item) => item.isActive).length} Produk Pilihan
            </p>
          </article>

          <article className="flex flex-col justify-between rounded-xl border border-[#DFE4DF]/70 bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between gap-2.5">
              <div className="min-w-0">
                <span className="block text-[10px] font-semibold tracking-wider text-[#414941] uppercase">
                  SLOT REKOMENDASI TERSISA
                </span>
                <div className="mt-1 flex items-baseline gap-1.5">
                  <strong className="text-2xl font-bold leading-tight text-[#181D1A]">
                    {remainingStoreSlots}
                  </strong>
                  <span className="text-[11px] font-semibold text-[#414941]">
                    dari {data?.maxStoreSlots ?? 10} slot
                  </span>
                </div>
              </div>
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#594045]/10 text-sm text-[#594045]">
                <i className="fa-solid fa-layer-group" />
              </span>
            </div>
            <p className="mt-3 mb-0 text-[11px] font-medium text-[#414941]">
              Kuota ideal carousel Toko Rekomendasi mobile
            </p>
          </article>
        </section>

        {/* Tab Navigation + Search + Table Container */}
        <div className="overflow-hidden rounded-xl border border-[#DFE4DF] bg-white shadow-sm">
          <div className="flex flex-col justify-between gap-2.5 border-b border-[#DFE4DF] bg-[#C2DC80]/30 p-4 lg:flex-row lg:items-center">
            <div className="flex flex-wrap gap-1.5">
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
                    className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      isSelected
                        ? "bg-[#4B6515] text-white shadow-xs"
                        : "border border-[#DFE4DF] bg-white text-[#181D1A] hover:bg-[#EEF5DF]"
                    }`}
                  >
                    <i className={`fa-solid ${tab.icon}`} />
                    <span>{tab.label}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] leading-none ${
                        isSelected
                          ? "bg-white text-[#4B6515]"
                          : "bg-[#EBEFEA] text-[#414941]"
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex h-9 w-full items-center gap-2 rounded-lg border border-[#DFE4DF] bg-white px-3 lg:w-64">
              <i className="fa-solid fa-magnifying-glass text-[11px] text-[#4B6515]" />
              <input
                type="text"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={
                  activeTab === "stores"
                    ? "Cari toko, blok kios, kategori..."
                    : "Cari produk, toko, atau badge..."
                }
                className="w-full min-w-0 border-0 bg-transparent text-xs text-[#181D1A] outline-none placeholder:text-[#6B7280]"
              />
            </div>
          </div>

          {loading ? (
            <div className="flex items-center justify-center gap-2.5 py-12 text-xs font-medium text-[#5e6a47]">
              <i className="fa-solid fa-spinner fa-spin text-[#4B6515]" />
              <span>Memuat data rekomendasi dari Supabase...</span>
            </div>
          ) : activeTab === "stores" ? (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="h-10 border-b border-[#DFE4DF] bg-[#C2DC80]/50 text-[10px] font-semibold tracking-wider text-[#414941] uppercase">
                    <th className="w-16 px-3.5 py-2.5">Urutan</th>
                    <th className="px-3.5 py-2.5">Nama Toko &amp; Kios</th>
                    <th className="px-3.5 py-2.5">Kategori</th>
                    <th className="px-3.5 py-2.5">Status Mobile</th>
                    <th className="px-3.5 py-2.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DFE4DF] text-xs">
                  {filteredStores.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-4 py-10 text-center text-xs text-[#6f7b58]"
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
                        <td className="px-3.5 py-2.5">
                          <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-md bg-[#eef6d9] px-1.5 text-[11px] font-extrabold text-[#4B6515]">
                            #{item.sortOrder}
                          </span>
                        </td>
                        <td className="px-3.5 py-2.5">
                          <div className="flex items-center gap-2.5">
                            <ThumbnailAvatar
                              src={item.photoUrl}
                              alt={item.storeName}
                              fallbackIcon="fa-store"
                            />
                            <div>
                              <p className="text-xs font-bold text-[#25330b]">
                                {item.storeName}
                              </p>
                              <p className="text-[11px] text-[#6e7b56]">
                                {item.zone} •{" "}
                                <span className="capitalize">
                                  {item.storeStatus.replace(/_/g, " ")}
                                </span>
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3.5 py-2.5">
                          <span className="inline-flex rounded-full bg-[#fef3c7] px-2.5 py-0.5 text-[10px] font-bold text-[#78350f]">
                            {item.categoryName}
                          </span>
                        </td>
                        <td className="px-3.5 py-2.5">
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
                        <td className="px-3.5 py-2.5">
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
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="h-10 border-b border-[#DFE4DF] bg-[#C2DC80]/50 text-[10px] font-semibold tracking-wider text-[#414941] uppercase">
                    <th className="w-16 px-3.5 py-2.5">Urutan</th>
                    <th className="px-3.5 py-2.5">Nama Produk &amp; Toko</th>
                    <th className="px-3.5 py-2.5">Label Badge</th>
                    <th className="px-3.5 py-2.5">Deskripsi Singkat</th>
                    <th className="px-3.5 py-2.5">Status Mobile</th>
                    <th className="px-3.5 py-2.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DFE4DF] text-xs">
                  {filteredCurated.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-4 py-10 text-center text-xs text-[#6f7b58]"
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
                        <td className="px-3.5 py-2.5">
                          <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-md bg-[#eef6d9] px-1.5 text-[11px] font-extrabold text-[#4B6515]">
                            #{item.sortOrder}
                          </span>
                        </td>
                        <td className="px-3.5 py-2.5">
                          <div className="flex items-center gap-2.5">
                            <ThumbnailAvatar
                              src={item.photoUrl}
                              alt={item.productName}
                              fallbackIcon="fa-bowl-food"
                            />
                            <div>
                              <p className="text-xs font-bold text-[#25330b]">
                                {item.productName}
                              </p>
                              <p className="text-[11px] text-[#6e7b56]">
                                {item.storeName} • {formatRupiah(item.price)}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3.5 py-2.5">
                          <span className="inline-flex rounded-full bg-[#FBBF24]/25 px-2.5 py-0.5 text-[10px] font-extrabold tracking-wide text-[#4B6515] uppercase">
                            {item.badgeLabel || "PILIHAN PENGUNJUNG"}
                          </span>
                        </td>
                        <td className="max-w-xs px-4 py-3.5">
                          <p className="line-clamp-2 text-[11px] text-[#594045]">
                            {item.shortDescription || "—"}
                          </p>
                        </td>
                        <td className="px-3.5 py-2.5">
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
                        <td className="px-3.5 py-2.5">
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
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="h-10 border-b border-[#DFE4DF] bg-[#C2DC80]/50 text-[10px] font-semibold tracking-wider text-[#414941] uppercase">
                    <th className="w-16 px-3.5 py-2.5">Urutan</th>
                    <th className="px-3.5 py-2.5">Nama Produk</th>
                    <th className="px-3.5 py-2.5">Nama Toko</th>
                    <th className="px-3.5 py-2.5">Harga</th>
                    <th className="px-3.5 py-2.5">Status Mobile</th>
                    <th className="px-3.5 py-2.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DFE4DF] text-xs">
                  {filteredFeatured.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-4 py-10 text-center text-xs text-[#6f7b58]"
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
                          <td className="px-3.5 py-2.5">
                            <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-md bg-[#eef6d9] px-1.5 text-[11px] font-extrabold text-[#4B6515]">
                              #{item.sortOrder}
                            </span>
                          </td>
                          <td className="px-3.5 py-2.5">
                            <div className="flex items-center gap-2.5">
                              <ThumbnailAvatar
                                src={item.photoUrl}
                                alt={item.productName}
                                fallbackIcon="fa-utensils"
                              />
                              <div>
                                <p className="text-xs font-bold text-[#25330b]">
                                  {item.productName}
                                </p>
                                <p className="text-[11px] text-[#6e7b56]">
                                  {item.categoryName}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-3.5 py-2.5 font-medium text-[#594045]">
                            {item.storeName}
                          </td>
                          <td className="px-3.5 py-2.5 font-bold text-[#4B6515]">
                            {formatRupiah(item.price)}
                          </td>
                          <td className="px-3.5 py-2.5">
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
                          <td className="px-3.5 py-2.5">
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
      </main>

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
