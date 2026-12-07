"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import AdminLayout from "../../../../components/AdminLayout";
import {
  formatRelativeTimeId,
  getActivityLogs,
  type ActivityLogRecord,
} from "../../../../lib/activity-log";
import {
  createUser,
  deleteUser,
  getUsers,
  updateUser,
  type ApiAdminUser,
} from "../../../../lib/admin-api";
import { ApiError } from "../../../../lib/api";

type SortMode = "activity" | "name" | "newest";

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "AD";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getUsernameHandle(user: ApiAdminUser): string {
  const emailPart = user.email.split("@")[0]?.trim();
  if (emailPart) return `@${emailPart.toLowerCase()}`;
  return `@${user.name.toLowerCase().replace(/[^a-z0-9]+/g, "")}`;
}

function getAvatarTone(user: ApiAdminUser, index: number) {
  if (user.status !== "Aktif") {
    return "bg-[#FFDAD6] text-[#93000A]";
  }
  return index % 2 === 0
    ? "bg-[#BCEFC0] text-[#00210A]"
    : "bg-[#E5E9E4] text-[#414941]";
}

function formatWhatsappHref(phone: string): string | null {
  const digits = phone.replace(/[^0-9]/g, "");
  if (digits.length < 8) return null;
  const normalized = digits.startsWith("0") ? `62${digits.slice(1)}` : digits;
  return `https://wa.me/${normalized}`;
}

function UserActionsDialog({
  user,
  busy,
  onClose,
  onEdit,
  onToggleStatus,
  onDelete,
}: {
  user: ApiAdminUser;
  busy: boolean;
  onClose: () => void;
  onEdit: () => void;
  onToggleStatus: () => void;
  onDelete: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="w-full max-w-sm rounded-xl border border-[#DFE4DF] bg-white p-5 shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-label={`Opsi akun ${user.name}`}
      >
        <div className="mb-4 flex items-start justify-between gap-3 border-b border-[#DFE4DF] pb-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#4B6515]">
              Kelola Akun Pengguna
            </p>
            <h2 className="mt-0.5 text-sm font-bold text-[#181D1A]">{user.name}</h2>
            <p className="mt-0.5 text-[11px] text-[#414941]">
              {user.email} • {user.role === "admin" ? "Admin" : "Penjual"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="grid h-7 w-7 cursor-pointer place-items-center rounded-lg text-[#414941] hover:bg-[#EEF5DF]"
          >
            <i className="fa-solid fa-xmark text-xs" />
          </button>
        </div>

        <div className="grid gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              onClose();
              onEdit();
            }}
            className="flex h-9 w-full cursor-pointer items-center gap-2.5 rounded-lg border border-[#DFE4DF] bg-white px-3 text-left text-xs font-semibold text-[#181D1A] hover:bg-[#EEF5DF]"
          >
            <i className="fa-solid fa-pen w-4 text-[#4B6515]" />
            <span>Edit Data Pengguna</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => {
              onClose();
              onToggleStatus();
            }}
            className="flex h-9 w-full cursor-pointer items-center gap-2.5 rounded-lg border border-[#DFE4DF] bg-white px-3 text-left text-xs font-semibold text-[#181D1A] hover:bg-[#EEF5DF]"
          >
            <i
              className={`fa-solid ${
                user.status === "Aktif"
                  ? "fa-ban text-[#F59E0B]"
                  : "fa-circle-check text-[#204E2B]"
              } w-4`}
            />
            <span>
              {user.status === "Aktif"
                ? "Nonaktifkan / Suspend Akun"
                : "Aktifkan Kembali Akun"}
            </span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => {
              onClose();
              onDelete();
            }}
            className="flex h-9 w-full cursor-pointer items-center gap-2.5 rounded-lg border border-red-200 bg-red-50/70 px-3 text-left text-xs font-semibold text-[#BA1A1A] hover:bg-red-100"
          >
            <i className="fa-solid fa-trash-can w-4" />
            <span>Hapus Akun Pengguna</span>
          </button>
        </div>
      </section>
    </div>
  );
}

export default function Pengguna() {
  const [users, setUsers] = useState<ApiAdminUser[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLogRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [noticeMessage, setNoticeMessage] = useState("");

  // Toolbar controls
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("Semua Tipe Pengguna");
  const [statusFilter, setStatusFilter] = useState("Semua Status");
  const [sortOrder, setSortOrder] = useState<SortMode>("activity");

  // Selection & modals
  const [selectedIds, setSelectedIds] = useState<Set<number>>(() => new Set());
  const [editingUser, setEditingUser] = useState<ApiAdminUser | null>(null);
  const [actionMenuUser, setActionMenuUser] = useState<ApiAdminUser | null>(null);
  const [formError, setFormError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isMutating, setIsMutating] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);

  const loadUsers = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage("");
    try {
      const [usersData, logsData] = await Promise.all([
        getUsers(),
        getActivityLogs(100).catch(() => [] as ActivityLogRecord[]),
      ]);
      setUsers(usersData);
      setActivityLogs(Array.isArray(logsData) ? logsData : []);
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError
          ? error.message
          : "Gagal memuat data pengguna dari database.",
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  // Map latest activity per user from Supabase "ActivityLog"
  const latestActivityByUserId = useMemo(() => {
    const byId = new Map<number, ActivityLogRecord>();
    const byName = new Map<string, ActivityLogRecord>();
    for (const log of activityLogs) {
      if (log.userId && !byId.has(log.userId)) {
        byId.set(log.userId, log);
      }
      const key = log.userName.trim().toLowerCase();
      if (key && !byName.has(key)) {
        byName.set(key, log);
      }
    }
    return { byId, byName };
  }, [activityLogs]);

  const getLastActivityForUser = useCallback(
    (user: ApiAdminUser) => {
      const matched =
        latestActivityByUserId.byId.get(user.id) ??
        latestActivityByUserId.byName.get(user.name.trim().toLowerCase());
      const timestamp = matched?.createdAt || user.createdAt;
      const parsedMs = Date.parse(timestamp);
      return {
        label: matched
          ? formatRelativeTimeId(matched.createdAt)
          : user.createdAt
            ? formatRelativeTimeId(user.createdAt)
            : "Belum tercatat",
        ms: Number.isFinite(parsedMs) ? parsedMs : 0,
        device: matched?.ipAddress && matched.ipAddress !== "-"
          ? `Web Browser • ${matched.ipAddress}`
          : "Web Browser • Klojen, Malang",
      };
    },
    [latestActivityByUserId],
  );

  const activeTodayCount = useMemo(() => {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const startMs = startOfToday.getTime();

    const activeUserIdsToday = new Set<number>();
    for (const user of users) {
      const last = getLastActivityForUser(user);
      if (user.status === "Aktif" && last.ms >= startMs) {
        activeUserIdsToday.add(user.id);
      }
    }
    if (activeUserIdsToday.size > 0) return activeUserIdsToday.size;
    return users.filter((u) => u.status === "Aktif").length;
  }, [users, getLastActivityForUser]);

  const visibleUsers = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("id");
    const filtered = users.filter((u) => {
      const usernameHandle = getUsernameHandle(u);
      const paddedId = `USR-${String(u.id).padStart(5, "0")}`;
      const matchesSearch =
        !query ||
        `${u.name} ${usernameHandle} ${paddedId} ${u.email} ${u.phone}`
          .toLocaleLowerCase("id")
          .includes(query);
      const matchesRole =
        roleFilter === "Semua Tipe Pengguna" ||
        (roleFilter === "Admin" && u.role === "admin") ||
        (roleFilter === "Penjual" && u.role === "seller");
      const matchesStatus =
        statusFilter === "Semua Status" || u.status === statusFilter;
      return matchesSearch && matchesRole && matchesStatus;
    });

    return [...filtered].sort((a, b) => {
      if (sortOrder === "name") {
        return a.name.localeCompare(b.name, "id");
      }
      if (sortOrder === "newest") {
        return b.id - a.id;
      }
      return getLastActivityForUser(b).ms - getLastActivityForUser(a).ms || b.id - a.id;
    });
  }, [users, search, roleFilter, statusFilter, sortOrder, getLastActivityForUser]);

  const allVisibleSelected =
    visibleUsers.length > 0 && visibleUsers.every((u) => selectedIds.has(u.id));

  function toggleSelectAll() {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (allVisibleSelected) {
        visibleUsers.forEach((u) => next.delete(u.id));
      } else {
        visibleUsers.forEach((u) => next.add(u.id));
      }
      return next;
    });
  }

  function toggleSelection(id: number) {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function openAddModal() {
    setEditingUser(null);
    setFormError("");
    dialogRef.current?.showModal();
  }

  function openEditModal(user: ApiAdminUser) {
    setEditingUser(user);
    setFormError("");
    dialogRef.current?.showModal();
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const name = String(formData.get("name") || "").trim();
    const email = String(formData.get("email") || "").trim();
    const phone = String(formData.get("phone") || "").trim();
    const role = String(formData.get("role") || "admin") === "admin" ? "admin" : "seller";
    const status = String(formData.get("status") || "Aktif");
    const password = String(formData.get("password") || "").trim();

    setFormError("");
    setIsSaving(true);
    try {
      if (editingUser) {
        const updated = await updateUser(editingUser.id, {
          name,
          email,
          phone,
          role,
          status,
        });
        setUsers((current) =>
          current.map((u) => (u.id === updated.id ? updated : u)),
        );
        setNoticeMessage(`Data pengguna "${updated.name}" berhasil diperbarui.`);
      } else {
        const created = await createUser({
          name,
          email,
          phone,
          role,
          status,
          ...(password ? { password } : {}),
        });
        setUsers((current) => [created, ...current]);
        setNoticeMessage(`Pengguna "${created.name}" berhasil ditambahkan.`);
      }
      form.reset();
      dialogRef.current?.close();
    } catch (error) {
      setFormError(
        error instanceof ApiError
          ? error.message
          : "Gagal menyimpan pengguna ke database.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDeleteSingle(user: ApiAdminUser) {
    if (!window.confirm(`Hapus pengguna "${user.name}" dari database?`)) return;
    setIsMutating(true);
    setErrorMessage("");
    setNoticeMessage("");
    try {
      await deleteUser(user.id);
      setUsers((current) => current.filter((u) => u.id !== user.id));
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(user.id);
        return next;
      });
      setNoticeMessage(`Pengguna "${user.name}" berhasil dihapus.`);
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError
          ? error.message
          : "Gagal menghapus pengguna dari database.",
      );
    } finally {
      setIsMutating(false);
    }
  }

  async function handleToggleSingleStatus(user: ApiAdminUser) {
    const nextStatus = user.status === "Aktif" ? "Ditangguhkan" : "Aktif";
    setIsMutating(true);
    setErrorMessage("");
    setNoticeMessage("");
    try {
      const updated = await updateUser(user.id, { status: nextStatus });
      setUsers((current) =>
        current.map((u) => (u.id === updated.id ? updated : u)),
      );
      setNoticeMessage(
        `Status akun "${updated.name}" diubah menjadi ${updated.status}.`,
      );
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError
          ? error.message
          : "Gagal memperbarui status akun.",
      );
    } finally {
      setIsMutating(false);
    }
  }

  async function handleDeleteSelected() {
    if (!selectedIds.size) return;
    if (!window.confirm(`Hapus ${selectedIds.size} pengguna terpilih dari database?`)) {
      return;
    }
    setIsMutating(true);
    setErrorMessage("");
    setNoticeMessage("");
    try {
      await Promise.all([...selectedIds].map((id) => deleteUser(id)));
      setUsers((current) => current.filter((u) => !selectedIds.has(u.id)));
      setNoticeMessage(`${selectedIds.size} pengguna berhasil dihapus.`);
      setSelectedIds(new Set());
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError
          ? error.message
          : "Gagal menghapus pengguna dari database.",
      );
    } finally {
      setIsMutating(false);
    }
  }

  async function handleSuspendSelected() {
    if (!selectedIds.size) return;
    setIsMutating(true);
    setErrorMessage("");
    setNoticeMessage("");
    try {
      const updatedUsers = await Promise.all(
        [...selectedIds].map((id) => updateUser(id, { status: "Ditangguhkan" })),
      );
      const updatedById = new Map(updatedUsers.map((u) => [u.id, u]));
      setUsers((current) => current.map((u) => updatedById.get(u.id) ?? u));
      setNoticeMessage(`${selectedIds.size} akun dinonaktifkan sementara.`);
      setSelectedIds(new Set());
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError
          ? error.message
          : "Gagal menangguhkan pengguna terpilih.",
      );
    } finally {
      setIsMutating(false);
    }
  }

  return (
    <AdminLayout activePage="users" label="Admin Pengguna">
      <main className="user-management flex min-h-[calc(100vh-56px)] w-full max-w-full min-w-0 flex-col bg-[#EEF5DF] p-5 text-[#181D1A] md:p-6 max-[640px]:p-3.5">
        {/* 1. Top Breadcrumb & Page Header */}
        <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-[#414941]">
          ADMIN PANEL &nbsp;&rsaquo;&nbsp;{" "}
          <span className="text-[#204E2B]">PENGGUNA</span>
        </div>

        <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div className="max-w-3xl min-w-0">
            <h1 className="m-0 text-[22px] font-bold leading-tight text-[#181D1A] max-[640px]:text-xl">
              Kelola Pengguna Admin
            </h1>
            <p className="mt-1 mb-0 text-xs text-[#414941]">
              Manajemen data akun Admin, audit riwayat aktivitas, dan status akun di Pasar Oro-Oro Dowo.
            </p>
          </div>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-2 rounded-lg border-0 bg-[#FBBF24] px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#f59e0b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4B6515]"
          >
            <span className="grid h-4 w-4 place-items-center rounded-full bg-white text-[#FBBF24]">
              <i className="fa-solid fa-plus text-[9px]" />
            </span>
            <span>Tambah Pengguna Baru</span>
          </button>
        </header>

        {/* Alerts */}
        {noticeMessage && (
          <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-[#4B6515]/25 bg-[#F4F9E6] px-3.5 py-2.5 text-xs font-semibold text-[#204E2B]">
            <span>{noticeMessage}</span>
            <button
              type="button"
              onClick={() => setNoticeMessage("")}
              aria-label="Tutup notifikasi"
              className="opacity-70 hover:opacity-100"
            >
              <i className="fa-solid fa-xmark" />
            </button>
          </div>
        )}
        {errorMessage && (
          <p
            className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-[#BA1A1A]"
            role="alert"
          >
            {errorMessage}
          </p>
        )}

        {/* 2. Grid Kartu Statistik (2 Columns) */}
        <section
          aria-label="Ringkasan statistik pengguna"
          className="mb-4 grid w-full grid-cols-1 gap-4 md:grid-cols-2"
        >
          {/* Kartu 1 */}
          <article className="relative flex items-start justify-between overflow-hidden rounded-xl border border-[#DFE4DF]/70 bg-white p-4 shadow-sm">
            <div className="relative z-[1] flex flex-col gap-0.5">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#414941]">
                TOTAL PENGGUNA TERDAFTAR
              </span>
              <div className="mt-1 flex items-baseline gap-1.5">
                <strong className="text-2xl font-bold leading-tight text-[#181D1A]">
                  {users.length}
                </strong>
                <span className="text-xs font-semibold text-[#204E2B]">
                  Pengguna
                </span>
              </div>
            </div>
            <span className="relative z-[1] grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#C2DC80]/40 text-base text-[#4B6515]">
              <i className="fa-solid fa-users" />
            </span>
          </article>

          {/* Kartu 2 */}
          <article className="relative flex items-start justify-between overflow-hidden rounded-xl border border-[#DFE4DF]/70 bg-white p-4 shadow-sm">
            <div className="relative z-[1] flex flex-col gap-0.5">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#414941]">
                AKTIF HARI INI
              </span>
              <div className="mt-1 flex items-baseline gap-1.5">
                <strong className="text-2xl font-bold leading-tight text-[#181D1A]">
                  {activeTodayCount}
                </strong>
                <span className="text-xs font-semibold text-[#414941]">
                  Pengguna
                </span>
              </div>
            </div>
            <span className="relative z-[1] grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#FBBF24]/40 text-base text-[#F59E0B]">
              <i className="fa-solid fa-bolt" />
            </span>
          </article>
        </section>

        {/* 3. Main Management Container */}
        <section className="overflow-hidden rounded-xl border border-[#DFE4DF] bg-white shadow-sm">
          {/* Search Bar & Controls Header */}
          <div className="rounded-t-xl bg-[#C2DC80]/60 p-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <label className="flex h-9 min-w-[220px] flex-1 items-center gap-2.5 rounded-lg bg-white px-3 text-xs text-[#414941] shadow-sm focus-within:ring-2 focus-within:ring-[#4B6515]/30">
                <i className="fa-solid fa-magnifying-glass text-xs text-[#4B6515]" />
                <input
                  type="search"
                  placeholder="Cari nama pengguna, username, email, nomor WhatsApp..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="h-full w-full min-w-0 border-0 bg-transparent text-xs text-[#181D1A] outline-none placeholder:text-[#6B7280]"
                />
              </label>

              <select
                aria-label="Semua Tipe Pengguna"
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="h-9 cursor-pointer rounded-lg border border-[#DFE4DF] bg-white px-3 py-1.5 text-xs font-semibold text-[#181D1A] shadow-2xs"
              >
                <option value="Semua Tipe Pengguna">Semua Tipe Pengguna</option>
                <option value="Admin">Admin</option>
                <option value="Penjual">Penjual</option>
              </select>

              <select
                aria-label="Semua Status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-9 cursor-pointer rounded-lg border border-[#DFE4DF] bg-white px-3 py-1.5 text-xs font-semibold text-[#181D1A] shadow-2xs"
              >
                <option value="Semua Status">Semua Status</option>
                <option value="Aktif">Aktif</option>
                <option value="Ditangguhkan">Ditangguhkan</option>
              </select>

              <select
                aria-label="Urutan pengguna"
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value as SortMode)}
                className="h-9 cursor-pointer rounded-lg border border-[#DFE4DF] bg-white px-3 py-1.5 text-xs font-semibold text-[#181D1A] shadow-2xs"
              >
                <option value="activity">Urutan: Aktivitas Terakhir</option>
                <option value="name">Urutan: Nama A-Z</option>
                <option value="newest">Urutan: Terbaru</option>
              </select>

              <button
                type="button"
                onClick={() => void loadUsers()}
                disabled={isLoading}
                title="Muat ulang data pengguna"
                aria-label="Muat ulang data pengguna"
                className="grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-lg border border-[#DFE4DF] bg-white text-xs text-[#414941] shadow-2xs transition hover:bg-[#EEF5DF] disabled:opacity-50"
              >
                <i className={`fa-solid fa-rotate-right ${isLoading ? "fa-spin" : ""}`} />
              </button>
            </div>

            <div className="mt-2.5 flex items-center justify-between border-t border-[#EBEFEA] pt-2 text-[11px] font-medium text-[#414941]">
              <span>
                Menampilkan <strong className="text-[#181D1A]">{visibleUsers.length}</strong> dari{" "}
                <strong className="text-[#181D1A]">{users.length}</strong> akun pengguna
              </span>
              <span>
                {users.filter((u) => u.role === "admin").length} Admin •{" "}
                {users.filter((u) => u.role === "seller").length} Penjual
              </span>
            </div>
          </div>

          {/* Tabel Data Pengguna */}
          <div className="overflow-x-auto bg-white">
            <table className="user-table w-full min-w-[920px] border-collapse text-left text-xs">
              <thead>
                <tr className="h-10 border-b border-[#DFE4DF] bg-[#C2DC80]/50 text-[10px] font-semibold uppercase tracking-wider text-[#414941]">
                  <th className="w-10 px-3.5 py-2.5 text-center">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={toggleSelectAll}
                      aria-label="Pilih semua pengguna"
                      className="h-3.5 w-3.5 cursor-pointer accent-[#204E2B]"
                    />
                  </th>
                  <th className="px-3.5 py-2.5">PENGGUNA</th>
                  <th className="px-3.5 py-2.5">EMAIL &amp; VERIFIKASI</th>
                  <th className="px-3.5 py-2.5">NO. WHATSAPP</th>
                  <th className="px-3.5 py-2.5">STATUS AKUN</th>
                  <th className="px-3.5 py-2.5">AKTIVITAS TERAKHIR</th>
                  <th className="px-3.5 py-2.5 text-right">AKSI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DFE4DF]">
                {isLoading ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-xs text-[#414941]">
                      Memuat data pengguna dari Supabase...
                    </td>
                  </tr>
                ) : visibleUsers.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-xs text-[#414941]">
                      Data pengguna tidak ditemukan.
                    </td>
                  </tr>
                ) : (
                  visibleUsers.map((user, index) => {
                    const isChecked = selectedIds.has(user.id);
                    const isActive = user.status === "Aktif";
                    const handle = getUsernameHandle(user);
                    const userCode = `USR-${String(user.id).padStart(5, "0")}`;
                    const waHref = formatWhatsappHref(user.phone);
                    const activity = getLastActivityForUser(user);
                    const verificationLabel =
                      user.email.endsWith("@gmail.com")
                        ? "Auth Google SSO"
                        : "Terverifikasi OTP";

                    return (
                      <tr
                        key={user.id}
                        className={`transition-colors ${
                          isChecked ? "bg-[#F4F9E6]" : "hover:bg-[#EEF5DF]/40"
                        }`}
                      >
                        <td className="px-3.5 py-2.5 text-center">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleSelection(user.id)}
                            aria-label={`Pilih ${user.name}`}
                            className="h-3.5 w-3.5 cursor-pointer accent-[#204E2B]"
                          />
                        </td>

                        {/* PENGGUNA */}
                        <td className="px-3.5 py-2.5">
                          <div className="flex items-center gap-2.5">
                            <div className="flex shrink-0 items-end">
                              <span
                                className={`grid h-9 w-9 place-items-center rounded-full text-xs font-bold ${getAvatarTone(
                                  user,
                                  index,
                                )}`}
                              >
                                {getInitials(user.name)}
                              </span>
                              <span
                                className={`-ml-2.5 h-2.5 w-2.5 rounded-full border-2 border-white ${
                                  isActive ? "bg-[#204E2B]" : "bg-[#BA1A1A]"
                                }`}
                                title={isActive ? "Akun aktif" : "Akun nonaktif"}
                              />
                            </div>
                            <div className="min-w-0">
                              <strong className="block truncate text-[13px] font-semibold text-[#181D1A]">
                                {user.name}
                              </strong>
                              <small className="block text-[11px] text-[#414941]">
                                {handle} • ID: {userCode}
                              </small>
                            </div>
                          </div>
                        </td>

                        {/* EMAIL & VERIFIKASI */}
                        <td className="px-3.5 py-2.5">
                          <div className="flex flex-col gap-0.5">
                            <span className="text-xs font-medium text-[#181D1A]">
                              {user.email}
                            </span>
                            <span className="inline-flex items-center gap-1 text-[11px] text-[#414941]">
                              <i className="fa-solid fa-shield-halved text-[10px] text-[#4B6515]" />
                              <span>{verificationLabel}</span>
                            </span>
                          </div>
                        </td>

                        {/* NO. WHATSAPP */}
                        <td className="px-3.5 py-2.5">
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-[#181D1A]">
                              {user.phone || "—"}
                            </span>
                            {waHref ? (
                              <a
                                href={waHref}
                                target="_blank"
                                rel="noreferrer"
                                title={`Hubungi ${user.name} via WhatsApp`}
                                aria-label={`Chat WhatsApp ${user.name}`}
                                className="grid h-6 w-6 place-items-center rounded-full bg-[#EEF5DF] text-xs text-[#496800] transition hover:bg-[#C2DC80]"
                              >
                                <i className="fa-brands fa-whatsapp" />
                              </a>
                            ) : (
                              <span
                                className="grid h-6 w-6 place-items-center rounded-full bg-[#F0F5F0] text-[10px] text-[#9CA3AF]"
                                title="Nomor belum tersedia"
                              >
                                <i className="fa-brands fa-whatsapp" />
                              </span>
                            )}
                          </div>
                        </td>

                        {/* STATUS AKUN */}
                        <td className="px-3.5 py-2.5">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              isActive
                                ? "bg-[#BCEFC0] text-[#22502D]"
                                : "bg-[#FFDAD6] text-[#93000A]"
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                isActive ? "bg-[#204E2B]" : "bg-[#BA1A1A]"
                              }`}
                            />
                            <span>{user.status}</span>
                          </span>
                        </td>

                        {/* AKTIVITAS TERAKHIR */}
                        <td className="px-3.5 py-2.5">
                          <div className="flex flex-col gap-0.5">
                            <strong className="text-xs font-semibold text-[#181D1A]">
                              {activity.label}
                            </strong>
                            <span className="text-[11px] text-[#414941]">
                              {activity.device}
                            </span>
                          </div>
                        </td>

                        {/* AKSI */}
                        <td className="px-3.5 py-2.5 text-right">
                          <button
                            type="button"
                            disabled={isMutating}
                            onClick={() => setActionMenuUser(user)}
                            title={`Opsi akun ${user.name}`}
                            aria-label={`Opsi akun ${user.name}`}
                            className="inline-grid h-7 w-7 cursor-pointer place-items-center rounded-lg border border-[#DFE4DF] bg-white text-xs text-[#414941] transition hover:bg-[#EEF5DF] hover:text-[#181D1A] disabled:opacity-40"
                          >
                            <i className="fa-solid fa-ellipsis-vertical" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Batch Selection Bar Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#DFE4DF] bg-[#C2DC80]/50 px-4 py-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-semibold text-[#181D1A] shadow-2xs">
              <i className="fa-solid fa-circle-check text-[#204E2B]" />
              <span>{selectedIds.size} Pengguna Terpilih</span>
            </span>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!selectedIds.size || isMutating}
                onClick={() => void handleDeleteSelected()}
                className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border-0 bg-[#BA1A1A] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#991b1b] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <i className="fa-solid fa-trash-can" />
                <span>Hapus Terpilih</span>
              </button>
              <button
                type="button"
                disabled={!selectedIds.size || isMutating}
                onClick={() => void handleSuspendSelected()}
                className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[#DFE4DF] bg-white px-3 py-1.5 text-xs font-semibold text-[#181D1A] transition hover:bg-[#EEF5DF] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <i className="fa-regular fa-circle-pause" />
                <span>Nonaktifkan / Suspend</span>
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Modal Tambah / Edit Pengguna */}
      <dialog
        ref={dialogRef}
        className="m-auto max-h-[90vh] max-w-[min(92vw,420px)] rounded-2xl border border-[#DFE4DF] bg-white text-[#181D1A] shadow-2xl backdrop:bg-black/45"
      >
        <form
          key={editingUser ? editingUser.id : "new"}
          onSubmit={handleSave}
          className="w-[min(92vw,420px)] space-y-3 p-5"
        >
          <div className="flex items-start justify-between gap-3 border-b border-[#DFE4DF] pb-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#4B6515]">
                Manajemen Akun
              </p>
              <h2 className="mt-0.5 text-base font-bold text-[#181D1A]">
                {editingUser ? "Edit Pengguna" : "Tambah Pengguna Baru"}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label="Tutup modal pengguna"
              className="grid h-7 w-7 cursor-pointer place-items-center rounded-lg text-[#414941] hover:bg-[#EEF5DF]"
            >
              <i className="fa-solid fa-xmark text-xs" />
            </button>
          </div>

          <label className="grid gap-1 text-xs font-semibold text-[#181D1A]">
            Nama Lengkap
            <input
              name="name"
              defaultValue={editingUser?.name ?? ""}
              required
              className="h-9 rounded-lg border border-[#DFE4DF] px-3 text-xs focus:border-[#4B6515] focus:outline-none"
            />
          </label>
          <label className="grid gap-1 text-xs font-semibold text-[#181D1A]">
            Email
            <input
              name="email"
              type="email"
              defaultValue={editingUser?.email ?? ""}
              required
              className="h-9 rounded-lg border border-[#DFE4DF] px-3 text-xs focus:border-[#4B6515] focus:outline-none"
            />
          </label>
          <label className="grid gap-1 text-xs font-semibold text-[#181D1A]">
            No. WhatsApp
            <input
              name="phone"
              type="tel"
              defaultValue={editingUser?.phone ?? ""}
              className="h-9 rounded-lg border border-[#DFE4DF] px-3 text-xs focus:border-[#4B6515] focus:outline-none"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="grid gap-1 text-xs font-semibold text-[#181D1A]">
              Peran
              <select
                name="role"
                defaultValue={editingUser?.role ?? "admin"}
                className="h-9 rounded-lg border border-[#DFE4DF] px-3 text-xs focus:border-[#4B6515] focus:outline-none"
              >
                <option value="admin">Admin</option>
                <option value="seller">Penjual</option>
              </select>
            </label>
            <label className="grid gap-1 text-xs font-semibold text-[#181D1A]">
              Status
              <select
                name="status"
                defaultValue={editingUser?.status ?? "Aktif"}
                className="h-9 rounded-lg border border-[#DFE4DF] px-3 text-xs focus:border-[#4B6515] focus:outline-none"
              >
                <option value="Aktif">Aktif</option>
                <option value="Ditangguhkan">Ditangguhkan</option>
              </select>
            </label>
          </div>
          {!editingUser && (
            <label className="grid gap-1 text-xs font-semibold text-[#181D1A]">
              Password Awal (opsional, min. 8 karakter)
              <input
                name="password"
                type="password"
                minLength={8}
                placeholder="Default: PasarOro123!"
                className="h-9 rounded-lg border border-[#DFE4DF] px-3 text-xs focus:border-[#4B6515] focus:outline-none"
              />
            </label>
          )}
          {formError && (
            <p className="text-xs font-medium text-[#BA1A1A]" role="alert">
              {formError}
            </p>
          )}
          <div className="flex justify-end gap-2 border-t border-[#DFE4DF] pt-3">
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              className="h-9 cursor-pointer rounded-lg border border-[#DFE4DF] bg-white px-4 text-xs font-semibold text-[#414941] hover:bg-[#EEF5DF]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="h-9 cursor-pointer rounded-lg bg-[#4B6515] px-4 text-xs font-semibold text-white hover:bg-[#3e5510] disabled:opacity-60"
            >
              {isSaving ? "Menyimpan..." : "Simpan"}
            </button>
          </div>
        </form>
      </dialog>

      {actionMenuUser && (
        <UserActionsDialog
          user={actionMenuUser}
          busy={isMutating}
          onClose={() => setActionMenuUser(null)}
          onEdit={() => openEditModal(actionMenuUser)}
          onToggleStatus={() => void handleToggleSingleStatus(actionMenuUser)}
          onDelete={() => void handleDeleteSingle(actionMenuUser)}
        />
      )}
    </AdminLayout>
  );
}
