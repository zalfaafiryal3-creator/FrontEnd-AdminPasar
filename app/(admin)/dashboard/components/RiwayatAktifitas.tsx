"use client";

import { useEffect, useMemo, useState } from "react";
import {
  formatRelativeTimeId,
  getActivityLogs,
  normalizeActivityStatus,
  type ActivityLogRecord,
  type ActivityStatus,
} from "../../../../lib/activity-log";
import { getSupabaseClient } from "../../../../lib/supabase";

const exactTimeFormatter = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeStyle: "medium",
});

function formatExactTime(isoTimestamp: string): string {
  const dateMs = Date.parse(isoTimestamp);
  if (!Number.isFinite(dateMs)) return "";
  return exactTimeFormatter.format(new Date(dateMs));
}

function statusVisuals(status: ActivityStatus) {
  if (status === "Gagal") {
    return {
      iconBg: "bg-[#FFDAD6] text-[#BA1A1A]",
      icon: "fa-circle-exclamation",
      badge: "bg-[#FFDAD6] text-[#BA1A1A]",
      actionText: "text-[#BA1A1A]",
    };
  }
  if (status === "Update") {
    return {
      iconBg: "bg-[#EAE2D0] text-[#494438]",
      icon: "fa-pen-to-square",
      badge: "bg-[#E5E9E4] text-[#414941]",
      actionText: "text-[#414941]",
    };
  }
  return {
    iconBg: "bg-[#BCEFC0]/50 text-[#204E2B]",
    icon: "fa-user",
    badge: "bg-[#BCEFC0] text-[#204E2B]",
    actionText: "text-[#414941]",
  };
}

export default function RiwayatAktivitas() {
  const [logs, setLogs] = useState<ActivityLogRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [dataError, setDataError] = useState("");
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState<"Semua" | ActivityStatus>("Semua");
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    let active = true;

    getActivityLogs(100)
      .then((records) => {
        if (!active) return;
        setLogs(Array.isArray(records) ? records : []);
        setDataError("");
      })
      .catch((error: unknown) => {
        if (!active) return;
        setDataError(
          error instanceof Error ? error.message : "Riwayat aktivitas gagal dimuat.",
        );
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  // Refresh relative timestamps ("Baru saja", "2 menit lalu", etc.) every 30 seconds
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  // Subscribe to Supabase Realtime INSERT events on "ActivityLog"
  useEffect(() => {
    let cleanup: (() => void) | undefined;

    try {
      const supabase = getSupabaseClient();
      const channel = supabase
        .channel("activity-log-realtime")
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "ActivityLog" },
          (payload) => {
            const incoming = payload.new as ActivityLogRecord | undefined;
            if (!incoming || typeof incoming.id !== "number") return;

            setLogs((prev) => {
              if (prev.some((item) => item.id === incoming.id)) return prev;
              return [incoming, ...prev].slice(0, 100);
            });
            setNowMs(Date.now());
          },
        )
        .subscribe();

      cleanup = () => {
        void supabase.removeChannel(channel);
      };
    } catch {
      // Abaikan jika env Supabase publik belum tersedia di client
    }

    return () => {
      cleanup?.();
    };
  }, []);

  useEffect(() => {
    if (!isModalOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsModalOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isModalOpen]);

  const recentLogs = useMemo(() => logs.slice(0, 4), [logs]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((item) => {
      const normalized = normalizeActivityStatus(item.status);
      if (statusFilter !== "Semua" && normalized !== statusFilter) return false;
      if (!q) return true;
      return (
        item.userName.toLowerCase().includes(q) ||
        item.action.toLowerCase().includes(q) ||
        (item.details ?? "").toLowerCase().includes(q) ||
        (item.ipAddress ?? "").toLowerCase().includes(q)
      );
    });
  }, [logs, searchQuery, statusFilter]);

  return (
    <>
      <section className="min-w-0 rounded-xl bg-white p-5 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <h2 className="m-0 flex items-center gap-2 text-sm font-semibold leading-tight text-[#181D1A]">
            <i className="fa-solid fa-clock-rotate-left text-sm text-[#204E2B]" />
            <span>Riwayat Aktivitas</span>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#BCEFC0]/60 px-2 py-0.5 text-[10px] font-semibold text-[#204E2B]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#204E2B]" aria-hidden="true" />
              Live
            </span>
          </h2>
          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="cursor-pointer border-0 bg-transparent p-0 text-xs font-semibold text-[#204E2B] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4B6515]"
          >
            Lihat Semua
          </button>
        </div>

        {dataError && (
          <p className="mt-3 rounded-lg bg-red-50 p-3 text-xs text-red-800" role="alert">
            {dataError}
          </p>
        )}

        <div className="mt-4 flex flex-col gap-3">
          {isLoading && (
            <p className="rounded-lg bg-[#C2DC80]/20 p-4 text-center text-xs text-[#414941]">
              Memuat riwayat aktivitas...
            </p>
          )}

          {!isLoading &&
            recentLogs.map((item) => {
              const status = normalizeActivityStatus(item.status);
              const style = statusVisuals(status);
              const relativeTime = formatRelativeTimeId(item.createdAt, nowMs);
              const ipText = item.ipAddress ? `IP: ${item.ipAddress}` : "Web Admin";

              return (
                <article
                  className="flex items-start justify-between gap-3 rounded-lg bg-[#C2DC80]/20 p-3 transition-colors hover:bg-[#C2DC80]/30"
                  key={item.id}
                >
                  <div className="flex min-w-0 items-start gap-2.5">
                    <span
                      className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-semibold ${style.iconBg}`}
                    >
                      <i className={`fa-solid ${style.icon}`} />
                    </span>

                    <div className="flex min-w-0 flex-col gap-0.5">
                      <strong className="truncate text-xs font-semibold text-[#181D1A]">
                        {item.userName}
                      </strong>
                      <span className={`truncate text-xs ${style.actionText}`}>
                        {item.action}
                      </span>
                      <span className="truncate text-[10px] font-semibold text-[#414941]">
                        {item.details ? `${item.details} • ${ipText}` : ipText}
                      </span>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-col items-end gap-1 text-right">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold leading-tight ${style.badge}`}
                    >
                      {status}
                    </span>
                    <span
                      className="text-[10px] font-semibold text-[#414941]"
                      title={formatExactTime(item.createdAt)}
                    >
                      {relativeTime}
                    </span>
                  </div>
                </article>
              );
            })}

          {!isLoading && !recentLogs.length && !dataError && (
            <p className="rounded-lg bg-[#C2DC80]/20 p-4 text-center text-xs text-[#414941]">
              Belum ada riwayat aktivitas pengguna.
            </p>
          )}
        </div>
      </section>

      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setIsModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="activity-modal-title"
        >
          <div
            className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-[#EBEFEA] px-5 py-4">
              <div className="flex items-center gap-2.5">
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-[#C2DC80]/40 text-sm text-[#204E2B]">
                  <i className="fa-solid fa-clock-rotate-left" />
                </span>
                <div>
                  <h3
                    id="activity-modal-title"
                    className="m-0 text-sm font-bold text-[#181D1A]"
                  >
                    Semua Riwayat Aktivitas
                  </h3>
                  <p className="m-0 text-[11px] text-[#414941]">
                    Catatan login dan perubahan data secara real-time ({filteredLogs.length} aktivitas)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="Tutup modal riwayat aktivitas"
                className="grid h-8 w-8 cursor-pointer place-items-center rounded-lg border-0 bg-[#EBEFEA]/60 text-sm text-[#181D1A] hover:bg-[#EBEFEA]"
              >
                <i className="fa-solid fa-xmark" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EBEFEA] px-5 py-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(["Semua", "Success", "Update", "Gagal"] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setStatusFilter(tab)}
                    className={`cursor-pointer rounded-full border-0 px-3 py-1 text-xs font-semibold transition-colors ${
                      statusFilter === tab
                        ? "bg-[#204E2B] text-white"
                        : "bg-[#EBEFEA] text-[#414941] hover:bg-[#DFE4DF]"
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
              <input
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Cari pengguna, aksi, atau IP..."
                aria-label="Cari riwayat aktivitas"
                className="h-8 w-full max-w-[220px] rounded-lg border border-[#C1C9BE] px-3 text-xs text-[#181D1A] focus:border-[#4B6515] focus:outline-none"
              />
            </div>

            <div className="flex-1 space-y-2.5 overflow-y-auto p-5">
              {filteredLogs.map((item) => {
                const status = normalizeActivityStatus(item.status);
                const style = statusVisuals(status);
                const relativeTime = formatRelativeTimeId(item.createdAt, nowMs);

                return (
                  <article
                    key={item.id}
                    className="flex items-start justify-between gap-3 rounded-xl bg-[#C2DC80]/15 p-3.5"
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <span
                        className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-semibold ${style.iconBg}`}
                      >
                        <i className={`fa-solid ${style.icon}`} />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <strong className="text-xs font-semibold text-[#181D1A]">
                            {item.userName}
                          </strong>
                          <span className="rounded bg-[#EBEFEA] px-1.5 py-0.5 text-[10px] font-medium text-[#414941]">
                            {item.userRole}
                          </span>
                        </div>
                        <p className={`mt-0.5 mb-0 text-xs ${style.actionText}`}>
                          {item.action}
                        </p>
                        <p className="mt-0.5 mb-0 text-[10px] text-[#414941]">
                          {[
                            item.details,
                            item.ipAddress ? `IP: ${item.ipAddress}` : null,
                            formatExactTime(item.createdAt),
                          ]
                            .filter(Boolean)
                            .join(" • ")}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1 text-right">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${style.badge}`}
                      >
                        {status}
                      </span>
                      <span className="text-[10px] font-semibold text-[#414941]">
                        {relativeTime}
                      </span>
                    </div>
                  </article>
                );
              })}

              {!filteredLogs.length && (
                <p className="rounded-lg bg-[#C2DC80]/20 p-6 text-center text-xs text-[#414941]">
                  Tidak ada riwayat aktivitas yang cocok.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
