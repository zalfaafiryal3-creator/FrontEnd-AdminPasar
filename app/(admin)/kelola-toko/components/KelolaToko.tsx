"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import AdminLayout from "../../../../components/AdminLayout";
import ManagementTable, { type ManagementTableConfig } from "../../../../components/ManagementTable";
import { ApiError } from "../../../../lib/api";
import { getUsers } from "../../../../lib/admin-api";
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

function StoreActions({
  storeName,
  disabled,
  onView,
  onEdit,
  onDelete,
}: {
  storeName: string;
  disabled: boolean;
  onView?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="relative flex items-center justify-end gap-1">
      <button
        className="grid h-8 w-8 place-items-center rounded-lg text-[#536344] transition-colors hover:bg-[#edf5d7] disabled:opacity-40"
        type="button"
        disabled={disabled || !onView}
        aria-label={`Lihat detail ${storeName}`}
        title="Lihat detail"
        onClick={(event) => {
          event.stopPropagation();
          onView?.();
        }}
      >
        <i className="fa-regular fa-eye" />
      </button>
      <button
        className="grid h-8 w-8 place-items-center rounded-lg text-[#536344] transition-colors hover:bg-[#edf5d7] disabled:opacity-40"
        type="button"
        disabled={disabled || !onEdit}
        aria-label={`Edit ${storeName}`}
        title="Edit toko"
        onClick={(event) => {
          event.stopPropagation();
          onEdit?.();
        }}
      >
        <i className="fa-solid fa-pen" />
      </button>
      <button
        className="grid h-8 w-7 place-items-center rounded-lg text-[#536344] transition-colors hover:bg-[#edf5d7]"
        type="button"
        aria-label={`Aksi lainnya untuk ${storeName}`}
        aria-expanded={menuOpen}
        title="Aksi lainnya"
        onClick={(event) => {
          event.stopPropagation();
          setMenuOpen((open) => !open);
        }}
      >
        <i className="fa-solid fa-ellipsis-vertical" />
      </button>
      {menuOpen && <div className="absolute right-0 top-full z-10 mt-1 min-w-32 rounded-lg border border-[#e7ecd9] bg-white p-1 shadow-lg">
        <button
          className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-[10px] text-red-700 hover:bg-red-50 disabled:opacity-40"
          type="button"
          disabled={disabled || !onDelete}
          onClick={(event) => {
            event.stopPropagation();
            setMenuOpen(false);
            onDelete?.();
          }}
        >
          <i className="fa-solid fa-trash-can" aria-hidden="true" /> Hapus toko
        </button>
      </div>}
    </div>
  );
}

function StoreDetailsDialog({ store, onClose }: { store: Store; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="store-detail-title"
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#7b8d61]">Detail Toko</p>
            <h2 id="store-detail-title" className="mt-1 text-lg font-bold text-[#27351f]">{store.name}</h2>
          </div>
          <button className="grid h-8 w-8 place-items-center rounded-lg text-[#536344] hover:bg-[#edf5d7]" type="button" aria-label="Tutup detail toko" onClick={onClose}>
            <i className="fa-solid fa-xmark" />
          </button>
        </div>
        <dl className="grid gap-3 text-xs sm:grid-cols-2">
          {[
            ["Pemilik", store.owner],
            ["Kategori", store.category],
            ["Zona / Blok", store.zone],
            ["Status", store.status.replace(/_/g, " ")],
            ["Telepon", store.phone || "—"],
            ["Email", store.email || "—"],
            ["Jam Operasional", store.operatingHours || "—"],
            ["Tahun Berdiri", store.establishedYear?.toString() || "—"],
          ].map(([label, value]) => (
            <div className="rounded-lg bg-[#f7f9f2] p-3" key={label}>
              <dt className="text-[10px] text-[#78816f]">{label}</dt>
              <dd className="mt-1 font-semibold text-[#303a2b]">{value}</dd>
            </div>
          ))}
        </dl>
        {store.description && <p className="mt-4 rounded-lg bg-[#f7f9f2] p-3 text-xs leading-relaxed text-[#536344]">{store.description}</p>}
        <div className="mt-4 flex items-center justify-between border-t border-[#edf0e7] pt-4 text-[10px] text-[#6b7561]">
          <span>{store.reviewCount} ulasan</span>
          <span>{store.productCount} produk</span>
        </div>
      </section>
    </div>
  );
}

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

const defaultCategories: StoreCategory[] = [
  { id: 1, name: "Makanan", storeCount: 5 },
  { id: 2, name: "Sayur & Buah", storeCount: 5 },
  { id: 3, name: "Kuliner Legend", storeCount: 5 },
  { id: 4, name: "Daging & Ikan", storeCount: 5 },
  { id: 5, name: "Sembako & Perabot", storeCount: 5 },
  { id: 6, name: "Mainan & Baju", storeCount: 5 },
];

export default function KelolaToko() {
  const { currentUser } = useAuth();
  const canEditStatus = currentUser?.role === "admin";
  const canManageStore = useCallback(() => (
    currentUser?.role === "admin" || currentUser?.role === "seller"
  ), [currentUser]);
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
  const [usersError, setUsersError] = useState<string | null>(null);
  const [userCount, setUserCount] = useState<number | null>(null);
  const [sellerCount, setSellerCount] = useState<number | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [isMutating, setIsMutating] = useState(false);
  const [editingStore, setEditingStore] = useState<Store | null>(null);
  const [viewingStore, setViewingStore] = useState<Store | null>(null);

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

  useEffect(() => {
    if (currentUser?.role !== "admin") return;
    getUsers()
      .then((users) => {
        setUserCount(users.length);
        setSellerCount(users.filter((user) => user.role === "seller").length);
        setUsersError(null);
      })
      .catch((error: unknown) => setUsersError(getErrorMessage(error)));
  }, [currentUser?.role]);

  const saveNewStore = useCallback(async (data: TokoData) => {
    setIsMutating(true);
    setNotice(null);
    try {
      const request = mapStoreFormToCreateRequest(toStoreFormValues(data), categories);
      await createStore(request);
      await loadStores();
      setNotice({ type: "success", message: "Toko berhasil ditambahkan." });
    } catch (error) {
      const message = getErrorMessage(error);
      setNotice({ type: "error", message });
      throw new Error(message);
    } finally {
      setIsMutating(false);
    }
  }, [categories, loadStores]);

  const saveEditedStore = useCallback(async (store: Store, data: TokoData) => {
    setIsMutating(true);
    setNotice(null);
    try {
      const request = mapStoreFormToUpdateRequest(
        toStoreFormValues(data),
        categories,
        { includeStatus: canEditStatus },
      );
      const updatedStore = await updateStore(store.id, request);
      const updatedStores = stores.map((item) => item.id === store.id ? updatedStore : item);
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
  }, [canEditStatus, categories, loadStores, stores]);

  const openStoreEditor = useCallback(async (recordId: string) => {
    const store = stores.find((item) => String(item.id) === recordId);
    if (!store) return;

    try {
      const detailed = await getManagedStore(store.id);
      setEditingStore(detailed);
    } catch (error) {
      setNotice({ type: "error", message: getErrorMessage(error) });
    }
  }, [stores]);

  const openStoreDetails = useCallback(async (recordId: string) => {
    const store = stores.find((item) => String(item.id) === recordId);
    if (!store) return;

    try {
      setViewingStore(await getManagedStore(store.id));
    } catch (error) {
      setNotice({ type: "error", message: getErrorMessage(error) });
    }
  }, [stores]);

  const storeForRecord = useCallback((recordId: string) => (
    stores.find((store) => String(store.id) === recordId)
  ), [stores]);

  const removeStore = useCallback(async (store: Store) => {
    if (!window.confirm(`Hapus toko "${store.name}"? Tindakan ini tidak dapat dibatalkan.`)) return;

    setIsMutating(true);
    setNotice(null);
    try {
      await deleteStore(store.id);
      const updatedStores = stores.filter((item) => item.id !== store.id);
      setStores(updatedStores);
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
  }, [loadStores, stores]);

  const removeSelectedStores = useCallback(async (recordIds: string[]) => {
    const selectedStores = recordIds.map(storeForRecord);
    const validStores = selectedStores.filter((store): store is Store => store !== undefined);
    if (validStores.length !== recordIds.length) {
      throw new Error("Sebagian toko yang dipilih tidak lagi tersedia. Muat ulang daftar toko.");
    }

    setIsMutating(true);
    try {
      const results = await Promise.allSettled(
        validStores.map((store) => deleteStore(store.id)),
      );
      await loadStores();
      const failedCount = results.filter((result) => result.status === "rejected").length;
      if (failedCount > 0) {
        throw new Error(`${failedCount} dari ${validStores.length} toko gagal dihapus.`);
      }
      setNotice({ type: "success", message: `${validStores.length} toko berhasil dihapus.` });
    } finally {
      setIsMutating(false);
    }
  }, [loadStores, storeForRecord]);

  const deactivateSelectedStores = useCallback(async (recordIds: string[]) => {
    const selectedStores = recordIds.map(storeForRecord);
    const validStores = selectedStores.filter((store): store is Store => store !== undefined);
    if (validStores.length !== recordIds.length) {
      throw new Error("Sebagian toko yang dipilih tidak lagi tersedia. Muat ulang daftar toko.");
    }

    setIsMutating(true);
    try {
      const results = await Promise.allSettled(
        validStores.map((store) => updateStore(store.id, { status: "tutup" })),
      );
      await loadStores();
      const failedCount = results.filter((result) => result.status === "rejected").length;
      if (failedCount > 0) {
        throw new Error(`${failedCount} dari ${validStores.length} toko gagal dinonaktifkan.`);
      }
      setNotice({ type: "success", message: `${validStores.length} toko dinonaktifkan sementara.` });
    } finally {
      setIsMutating(false);
    }
  }, [loadStores, storeForRecord]);

  const records = useMemo(() => stores.map((store) => ({
    id: String(store.id),
    store: store.name,
    handle: store.slug ? `@${store.slug}` : "—",
    owner: store.owner || "—",
    email: store.email || "—",
    phone: store.phone || "—",
    category: store.category,
    rating: store.reviewCount > 0 ? store.rating.toFixed(1) : "—",
    reviewCount: `${store.reviewCount} ulasan`,
    transactions: store.productCount === 1 ? "1 produk" : `${store.productCount} produk`,
    zone: store.zone || "—",
    status: store.status === "menunggu_verifikasi"
      ? "Menunggu Verifikasi"
      : store.status === "tutup"
        ? "Tutup / Terverifikasi"
        : "Aktif / Terverifikasi",
    logoImage: store.logoUrl ?? "",
    bannerImage: store.bannerUrl ?? "",
  })), [stores]);

  const config = useMemo<ManagementTableConfig<TokoData>>(() => {
    const categoryNames = [...new Set(records.map((record) => record.category))].sort();
    const statuses = [...new Set(records.map((record) => record.status))].sort();
    const zones = [...new Set(records.map((record) => record.zone).filter((zone) => zone !== "—"))].sort();
    const activeCount = records.filter((record) => record.status.startsWith("Aktif")).length;
    const foodCount = records.filter((record) => /makanan|kuliner/i.test(record.category)).length;
    const foodPercentage = stores.length ? foodCount / stores.length * 100 : 0;

    return {
      className: "store-management",
      tableClass: "store-table",
      title: "Kelola Toko Pasar Oro-Oro Dowo",
      description: "Manajemen operasional, sertifikasi digital, dan kurasi direktori pedagang Pasar Oro-Oro Dowo Malang.",
      breadcrumb: "KELOLA TOKO",
      addLabel: "Tambah Toko Baru",
      searchPlaceholder: "Cari nama toko, pemilik...",
      searchLabel: "Cari toko",
      storageKey: "pasar-admin-stores",
      selectable: true,
      deleteLabel: "Toko",
      additionalFilter: {
        label: "Hanya toko aktif",
        field: "status",
        value: "Aktif / Terverifikasi",
      },
      summary: [
        { label: "TOTAL TOKO", value: String(stores.length), detail: `${activeCount} Aktif`, icon: "fa-store", tone: "green" },
        { label: "MAKANAN & KULINER", value: String(foodCount), detail: "Unit Kios", icon: "fa-utensils", tone: "amber", progress: foodPercentage },
        {
          label: "TOTAL PENGGUNA",
          value: userCount === null ? "—" : String(userCount),
          detail: sellerCount === null ? (usersError ? "Data gagal dimuat" : "Data pengguna") : `${sellerCount} Penjual`,
          icon: "fa-users",
          tone: "green",
          ...(userCount !== null ? { progress: sellerCount === null ? 0 : sellerCount / Math.max(userCount, 1) * 100 } : {}),
        },
      ],
      filters: [
        { label: "Semua Kategori", field: "category", options: categoryNames },
        { label: "Semua Status", field: "status", options: statuses },
        { label: "Semua Zona (Blok)", field: "zone", options: zones },
      ],
      columns: ["INFORMASI TOKO", "PEMILIK & KONTAK", "KATEGORI", "RATING & TRANSAKSI", "STATUS TOKO", "AKSI"],
      initialRecords: [],
      customAddModal: ({ isOpen, onClose, onSave }) => (
        <TambahTokoBaru
          isOpen={isOpen}
          onClose={onClose}
          onSave={onSave}
          categoryOptions={categories}
          canEditStatus={canEditStatus}
          allowPhotoUpload={true}
        />
      ),
      renderRecord: (record, actions) => {
        const store = storeForRecord(record.id);
        const canManage = Boolean(store && canManageStore());
        const actionsDisabled = !canManage || isMutating;

        return (
          <>
          <td>
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="grid h-10 w-10 shrink-0 overflow-hidden place-items-center rounded-lg bg-[#f0f3e8] text-[#4b6515]">
                {record.logoImage || record.bannerImage ? (
                  <Image
                    src={record.logoImage || record.bannerImage || ""}
                    alt={record.store}
                    width={40}
                    height={40}
                    unoptimized
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <i className="fa-solid fa-basket-shopping" />
                )}
              </span>
              <span className="min-w-0">
                <strong className="block text-[11px] leading-snug text-[#27351f]">{record.store}</strong>
                <small className="mt-0.5 block text-[9px] leading-snug text-[#78816f]">{record.handle}</small>
                <small className="mt-0.5 block break-words text-[8px] leading-snug text-[#78816f]">{record.zone}</small>
              </span>
            </div>
          </td>
          <td><div className="flex min-w-0 flex-col gap-1.5 break-words text-[9px] text-[#596451]"><strong className="text-[10px] text-[#303a2b]">{record.owner}</strong><span className="flex items-center gap-1.5"><i className="fa-solid fa-phone text-[8px] text-[#89927d]" />{record.phone}</span>{record.email !== "—" && <span className="flex items-center gap-1.5"><i className="fa-regular fa-envelope text-[8px] text-[#89927d]" />{record.email}</span>}</div></td>
          <td><span className="inline-flex max-w-full rounded-full bg-[#e6f0d7] px-2.5 py-1 text-[9px] font-semibold text-[#42632e]">{record.category}</span></td>
          <td><span className="whitespace-nowrap text-[11px] font-semibold text-[#303a2b]"><span className="mr-1 text-amber-500">★</span>{record.rating}</span><small className="mt-1 block text-[8px] text-[#78816f]">{record.reviewCount}<br />{record.transactions}</small></td>
          <td><span className={`inline-flex max-w-full items-center gap-1 rounded-full px-2 py-1 text-[8px] font-semibold leading-snug ${String(record.status ?? "").includes("Aktif") ? "bg-[#e1f3e5] text-[#267442]" : "bg-[#fff0c7] text-[#8a6518]"}`}><i className={`fa-solid ${String(record.status ?? "").includes("Aktif") ? "fa-circle-check" : "fa-circle-exclamation"}`} /> {record.status || "—"}</span></td>
          <td><StoreActions
            storeName={record.store}
            disabled={actionsDisabled}
            onView={() => { void openStoreDetails(record.id); }}
            onEdit={actions?.onEdit}
            onDelete={actions?.onDelete}
          /></td>
          </>
        );
      },
    };
  }, [canEditStatus, canManageStore, categories, isMutating, openStoreDetails, records, sellerCount, storeForRecord, stores.length, userCount, usersError]);

  return (
    <AdminLayout activePage="stores" label="Admin Kelola Toko" variant="store-management">
      {notice && (
        <div
          className={`mx-3 mt-3 rounded-lg border px-3 py-2 text-sm md:mx-5 ${notice.type === "success" ? "border-green-200 bg-green-50 text-green-800" : "border-red-200 bg-red-50 text-red-800"}`}
          role={notice.type === "error" ? "alert" : "status"}
        >
          {notice.message}
        </div>
      )}
      {categoryError && (
        <div className="mx-3 mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800 md:mx-5" role="alert">
          Kategori Backend gagal dimuat: {categoryError}
        </div>
      )}
      {usersError && (
        <div className="mx-3 mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800 md:mx-5" role="alert">
          Data pengguna gagal dimuat: {usersError}
        </div>
      )}
      <ManagementTable
        config={config}
        remoteData={{
          records,
          isLoading,
          error: loadError,
          emptyMessage: "Belum ada toko yang dapat ditampilkan.",
          canAdd: categories.length > 0 && !categoryError,
          onSaveCustomData: saveNewStore,
          onEditRecord: categories.length > 0 ? (record) => { void openStoreEditor(record.id); } : undefined,
          onDeleteRecord: (record) => {
            const store = storeForRecord(record.id);
            if (store) void removeStore(store);
          },
          onDeleteSelected: removeSelectedStores,
          onToggleSelectedStatus: canEditStatus
            ? (selectedRecords) => deactivateSelectedStores(selectedRecords.map((record) => record.id))
            : undefined,
          canToggleSelectedStatus: canEditStatus,
          isRecordProtected: () => false,
          isMutating,
        }}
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
      {viewingStore && <StoreDetailsDialog store={viewingStore} onClose={() => setViewingStore(null)} />}
    </AdminLayout>
  );
}
