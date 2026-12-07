"use client";

import { useEffect, useMemo, useState } from "react";
import type {
  ProductPickerOption,
  RecommendationSection,
  RecommendedProductItem,
  StorePickerOption,
} from "../../../../lib/recommendation-api";

const CURATED_BADGE_PRESETS = [
  "WAJIB COBA",
  "PRODUK LOKAL FAVORIT",
  "PILIHAN PENGUNJUNG",
  "REKOMENDASI ADMIN",
];

function formatRupiah(value: number) {
  return `Rp ${value.toLocaleString("id-ID")}`;
}

type StoreModalProps = {
  open: boolean;
  storeOptions: StorePickerOption[];
  existingStoreIds: Set<number>;
  nextSortOrder: number;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    storeId: number;
    sortOrder: number;
    isActive: boolean;
  }) => Promise<void>;
};

export function AddRecommendedStoreModal({
  open,
  storeOptions,
  existingStoreIds,
  nextSortOrder,
  submitting,
  onClose,
  onSubmit,
}: StoreModalProps) {
  const [selectedStoreId, setSelectedStoreId] = useState<number>(0);
  const [isActive, setIsActive] = useState(true);
  const [error, setError] = useState("");

  const availableStores = useMemo(
    () => storeOptions.filter((store) => !existingStoreIds.has(store.id)),
    [storeOptions, existingStoreIds],
  );

  useEffect(() => {
    if (!open) return;
    setIsActive(true);
    setError("");
    const firstAvailable = storeOptions.find(
      (store) => !existingStoreIds.has(store.id),
    );
    setSelectedStoreId(firstAvailable?.id ?? 0);
  }, [open, storeOptions, existingStoreIds]);

  if (!open) return null;

  async function handleFormSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!selectedStoreId) {
      setError("Pilih toko dari database terlebih dahulu.");
      return;
    }
    setError("");
    await onSubmit({
      storeId: selectedStoreId,
      sortOrder: Math.max(1, nextSortOrder || 1),
      isActive,
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-md rounded-2xl border border-[#d6e4b8] bg-white p-5 shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-[#edf3df] pb-3">
          <div>
            <p className="text-[10px] font-bold tracking-wider text-[#6a8331] uppercase">
              Toko Rekomendasi Mobile
            </p>
            <h2 className="mt-0.5 text-[15px] font-bold text-[#2b3b0f]">
              Tambah Toko Rekomendasi
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-xs text-[#6a715b] transition hover:bg-[#f2f7e6]"
            aria-label="Tutup modal"
          >
            <i className="fa-solid fa-xmark" />
          </button>
        </div>

        <form onSubmit={handleFormSubmit} className="mt-3.5 space-y-3.5">
          {error ? (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-medium text-red-700">
              {error}
            </div>
          ) : null}

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#3f4b2c]">
              Pilih Toko
            </label>
            <select
              value={selectedStoreId}
              onChange={(event) => setSelectedStoreId(Number(event.target.value))}
              className="h-9 w-full rounded-xl border border-[#d4e0b8] bg-white px-3 text-xs text-[#2d361d] focus:border-[#4B6515] focus:outline-none"
            >
              {availableStores.length === 0 ? (
                <option value={0}>
                  Semua toko sudah masuk daftar rekomendasi
                </option>
              ) : (
                availableStores.map((store) => (
                  <option key={store.id} value={store.id}>
                    {store.name} — {store.categoryName} ({store.zone})
                  </option>
                ))
              )}
            </select>
          </div>

          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#d4e0b8] bg-[#f8fbef] px-3.5 py-2.5">
            <span className="text-xs font-semibold text-[#3f4b2c]">
              Tampilkan Langsung di Mobile
            </span>
            <input
              type="checkbox"
              checked={isActive}
              onChange={(event) => setIsActive(event.target.checked)}
              className="h-4 w-4 accent-[#4B6515]"
            />
          </label>

          <div className="flex items-center justify-end gap-2 border-t border-[#edf3df] pt-3.5">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="h-9 cursor-pointer rounded-xl border border-[#d5dec0] px-4 text-xs font-semibold text-[#594045] transition hover:bg-[#f5f8ee]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting || !selectedStoreId}
              className="h-9 cursor-pointer rounded-xl bg-[#4B6515] px-4 text-xs font-semibold text-white shadow-xs transition hover:bg-[#3e5411] disabled:opacity-50"
            >
              {submitting ? "Menyimpan..." : "Simpan Rekomendasi"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

type ProductModalProps = {
  open: boolean;
  section: RecommendationSection;
  editingItem: RecommendedProductItem | null;
  productOptions: ProductPickerOption[];
  existingProductIds: Set<number>;
  nextSortOrder: number;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    editingId: number | null;
    productId: number;
    section: RecommendationSection;
    badgeLabel: string;
    shortDescription: string;
    sortOrder: number;
    isActive: boolean;
  }) => Promise<void>;
};

export function ProductRecommendationModal({
  open,
  section,
  editingItem,
  productOptions,
  existingProductIds,
  nextSortOrder,
  submitting,
  onClose,
  onSubmit,
}: ProductModalProps) {
  const [selectedProductId, setSelectedProductId] = useState<number>(0);
  const [badgeLabel, setBadgeLabel] = useState<string>("WAJIB COBA");
  const [shortDescription, setShortDescription] = useState<string>("");
  const [isActive, setIsActive] = useState(true);
  const [error, setError] = useState("");

  const availableProducts = useMemo(
    () => productOptions.filter((product) => !existingProductIds.has(product.id)),
    [productOptions, existingProductIds],
  );

  useEffect(() => {
    if (!open) return;
    setError("");

    if (editingItem) {
      setSelectedProductId(editingItem.productId);
      setBadgeLabel(editingItem.badgeLabel || "WAJIB COBA");
      setShortDescription(editingItem.shortDescription || "");
      setIsActive(editingItem.isActive);
      return;
    }

    const firstAvailable = productOptions.find(
      (product) => !existingProductIds.has(product.id),
    );
    setSelectedProductId(firstAvailable?.id ?? 0);
    setBadgeLabel(section === "curated" ? "WAJIB COBA" : "TERLARIS");
    setShortDescription(firstAvailable?.description ?? "");
    setIsActive(true);
  }, [open, editingItem, section, productOptions, existingProductIds]);

  if (!open) return null;

  function handleProductChange(nextProductId: number) {
    setSelectedProductId(nextProductId);
    const chosen = productOptions.find((item) => item.id === nextProductId);
    if (chosen && !editingItem) {
      setShortDescription(chosen.description);
    }
  }

  async function handleFormSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!editingItem && !selectedProductId) {
      setError("Pilih produk dari database terlebih dahulu.");
      return;
    }
    if (section === "curated" && !badgeLabel.trim()) {
      setError("Label badge untuk Kurasi Pilihan wajib diisi.");
      return;
    }
    setError("");
    await onSubmit({
      editingId: editingItem?.id ?? null,
      productId: selectedProductId,
      section,
      badgeLabel: badgeLabel.trim().toUpperCase(),
      shortDescription: shortDescription.trim(),
      sortOrder: editingItem ? editingItem.sortOrder : Math.max(1, nextSortOrder || 1),
      isActive,
    });
  }

  const isCurated = section === "curated";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-md rounded-2xl border border-[#d6e4b8] bg-white p-5 shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-[#edf3df] pb-3">
          <div>
            <p className="text-[10px] font-bold tracking-wider text-[#6a8331] uppercase">
              {isCurated
                ? "Kurasi Pilihan (Rekomendasi Untuk Kamu)"
                : "Produk Pilihan Mobile"}
            </p>
            <h2 className="mt-0.5 text-[15px] font-bold text-[#2b3b0f]">
              {editingItem
                ? `Edit ${isCurated ? "Kurasi Pilihan" : "Produk Pilihan"}`
                : `Tambah ${isCurated ? "Kurasi Pilihan" : "Produk Pilihan"}`}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-xs text-[#6a715b] transition hover:bg-[#f2f7e6]"
            aria-label="Tutup modal"
          >
            <i className="fa-solid fa-xmark" />
          </button>
        </div>

        <form onSubmit={handleFormSubmit} className="mt-3.5 space-y-3.5">
          {error ? (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-medium text-red-700">
              {error}
            </div>
          ) : null}

          {editingItem ? (
            <div className="rounded-xl border border-[#dce8c2] bg-[#f7fbec] p-3">
              <p className="text-xs font-bold text-[#2b3b0f]">
                {editingItem.productName}
              </p>
              <p className="mt-0.5 text-[11px] text-[#64714a]">
                {editingItem.storeName} • {formatRupiah(editingItem.price)}
              </p>
            </div>
          ) : (
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#3f4b2c]">
                Pilih Produk
              </label>
              <select
                value={selectedProductId}
                onChange={(event) =>
                  handleProductChange(Number(event.target.value))
                }
                className="h-9 w-full rounded-xl border border-[#d4e0b8] bg-white px-3 text-xs text-[#2d361d] focus:border-[#4B6515] focus:outline-none"
              >
                {availableProducts.length === 0 ? (
                  <option value={0}>
                    Semua produk sudah ditambahkan ke daftar ini
                  </option>
                ) : (
                  availableProducts.map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.name} — {product.storeName} (
                      {formatRupiah(product.price)})
                    </option>
                  ))
                )}
              </select>
            </div>
          )}

          {isCurated ? (
            <>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#3f4b2c]">
                  Label Badge Sorotan
                </label>
                <input
                  type="text"
                  value={badgeLabel}
                  onChange={(event) => setBadgeLabel(event.target.value)}
                  placeholder="Contoh: WAJIB COBA"
                  className="h-9 w-full rounded-xl border border-[#d4e0b8] bg-white px-3 text-xs font-semibold text-[#2d361d] uppercase focus:border-[#4B6515] focus:outline-none"
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {CURATED_BADGE_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setBadgeLabel(preset)}
                      className={`cursor-pointer rounded-full px-2.5 py-0.5 text-[10px] font-bold transition ${
                        badgeLabel.toUpperCase() === preset
                          ? "bg-[#FBBF24] text-[#4B6515]"
                          : "bg-[#f1f6e4] text-[#4B6515] hover:bg-[#dcebb8]"
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#3f4b2c]">
                  Deskripsi Singkat (Tampil di Kartu Kurasi)
                </label>
                <textarea
                  rows={2}
                  value={shortDescription}
                  onChange={(event) => setShortDescription(event.target.value)}
                  placeholder="Tulis keunggulan singkat produk untuk menarik pengunjung..."
                  className="w-full rounded-xl border border-[#d4e0b8] bg-white px-3 py-2 text-xs text-[#2d361d] focus:border-[#4B6515] focus:outline-none"
                />
              </div>
            </>
          ) : null}

          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#d4e0b8] bg-[#f8fbef] px-3.5 py-2.5">
            <span className="text-xs font-semibold text-[#3f4b2c]">
              Tampilkan Langsung di Mobile
            </span>
            <input
              type="checkbox"
              checked={isActive}
              onChange={(event) => setIsActive(event.target.checked)}
              className="h-4 w-4 accent-[#4B6515]"
            />
          </label>

          <div className="flex items-center justify-end gap-2 border-t border-[#edf3df] pt-3.5">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="h-9 cursor-pointer rounded-xl border border-[#d5dec0] px-4 text-xs font-semibold text-[#594045] transition hover:bg-[#f5f8ee]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting || (!editingItem && !selectedProductId)}
              className="h-9 cursor-pointer rounded-xl bg-[#4B6515] px-4 text-xs font-semibold text-white shadow-xs transition hover:bg-[#3e5411] disabled:opacity-50"
            >
              {submitting ? "Menyimpan..." : "Simpan Rekomendasi"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
