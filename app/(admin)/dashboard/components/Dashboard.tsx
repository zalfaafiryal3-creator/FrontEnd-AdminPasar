import { useAuth } from "../../../../lib/user-auth";
import AdminLayout from "../../../../components/AdminLayout";
import Peringkat from "./peringkat";
import PromoAktif from "./PromoAktif";
import RiwayatAktivitas from "./RiwayatAktifitas";
import { StatCards, CapacityPanel } from "./RingkasanAktifitas";

export default function Dashboard() {
  const { currentUser } = useAuth();
  const dateLabel = new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date());

  return (
    <AdminLayout activePage="dashboard" label="Admin Dashboard">
      <main className="min-h-[calc(100vh-56px)] w-full max-w-full min-w-0 bg-[#EEF5DF] p-5 text-[#181D1A] md:p-6 max-[640px]:p-3.5">
        <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[#414941]">
          ADMIN PANEL &nbsp;&rsaquo;&nbsp; <span className="text-[#204E2B]">DASHBOARD</span>
        </div>

        <section className="mb-5 flex flex-wrap items-center justify-between gap-3 max-[760px]:flex-col max-[760px]:items-start">
          <div className="min-w-0">
            <h1 className="m-0 text-[22px] font-bold leading-tight text-[#181D1A] max-[640px]:text-xl">
              Selamat Datang, {currentUser?.username ?? "Admin"} 👋
            </h1>
            <p className="mt-1 mb-0 text-xs text-[#414941]">
              Berikut ringkasan aktivitas pasar Oro-Oro Dowo hari ini.
            </p>
          </div>
          <div className="inline-flex h-8 shrink-0 items-center gap-2 rounded-full bg-[#FBBF24]/90 px-3.5 py-1.5 text-[11px] font-semibold text-white shadow-xs">
            <i className="fa-regular fa-calendar" aria-hidden="true" />
            <span>{dateLabel}</span>
            <span className="h-1.5 w-1.5 rounded-full bg-white/70" aria-hidden="true" />
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#C8F17A]" aria-hidden="true" />
              Pasar Aktif
            </span>
          </div>
        </section>

        <StatCards />

        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
          <div className="flex min-w-0 flex-col gap-4 lg:col-span-8">
            <Peringkat />
            <PromoAktif />
          </div>

          <div className="flex min-w-0 flex-col gap-4 lg:col-span-4">
            <RiwayatAktivitas />
            <CapacityPanel />
          </div>
        </div>
      </main>
    </AdminLayout>
  );
}
