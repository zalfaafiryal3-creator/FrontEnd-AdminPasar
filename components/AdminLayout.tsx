import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type UserRole } from "../auth/DemoAuthContext";
import { useAuth } from "../lib/user-auth";
import LightbulbIcon from "./LightbulbIcon";

const JOGLO_LOGO_URL =
  "https://api.builder.io/api/v1/image/assets/TEMP/f209a76f0fe11b1d7a45f451bf2d70daef8a1bf4?width=176";

const navigation = [
  { id: "dashboard", label: "Dashboard", icon: "fa-house", path: "/dashboard" },
  { id: "stores", label: "Kelola Toko", icon: "fa-shopping-bag", path: "/kelola-toko" },
  { id: "categories", label: "Kategori", icon: "fa-tag", path: "/kategori" },
  { id: "promos", label: "Kelola Promo", icon: "fa-fire", path: "/kelola-promo" },
  { id: "users", label: "Pengguna", icon: "fa-user", path: "/pengguna" },
  { id: "recommendations", label: "Kelola Rekomendasi", icon: "fa-star", path: "/kelola-rekomendasi" },
  { id: "settings", label: "Pengaturan", icon: "fa-gear", path: "/pengaturan" },
];

const sellerNavigationIds = new Set(["dashboard", "stores", "promos", "recommendations", "settings"]);

type AdminLayoutProps = {
  activePage?: string;
  label: string;
  children: ReactNode;
  variant?: "default" | "store-management";
};

export default function AdminLayout({ activePage, label, children }: AdminLayoutProps) {
  const router = useRouter();
  const { currentUser, logout, updateProfile } = useAuth();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [logoError, setLogoError] = useState(false);

  // Centered Profile Quick-Edit modal state
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [profileName, setProfileName] = useState("");
  const [profileEmail, setProfileEmail] = useState("");
  const [profilePhone, setProfilePhone] = useState("");
  const [profileStatus, setProfileStatus] = useState<{ error: boolean; text: string } | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    document.title = `${label.replace(/^Admin /, "")} - Pasar Oro-Oro Dowo`;
  }, [label]);

  function openProfileModal() {
    setProfileName(currentUser?.username ?? "");
    setProfileEmail(currentUser?.email ?? "");
    setProfilePhone(currentUser?.phone ?? "");
    setProfileStatus(null);
    setProfileModalOpen(true);
  }

  async function handleSaveQuickProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profileName.trim() || !profileEmail.trim()) {
      setProfileStatus({ error: true, text: "Nama pengguna dan email wajib diisi." });
      return;
    }
    setSavingProfile(true);
    setProfileStatus(null);
    const error = await updateProfile({
      username: profileName,
      email: profileEmail,
      phone: profilePhone,
    });
    setSavingProfile(false);
    if (error) {
      setProfileStatus({ error: true, text: error });
      return;
    }
    setProfileStatus({ error: false, text: "Profil berhasil diperbarui." });
  }

  async function handleLogout() {
    await logout();
    router.replace("/login");
  }

  return (
    <div
      className={`app-container grid min-h-screen w-full grid-cols-1 bg-[#EEF5DF] text-[#181D1A]
        ${sidebarCollapsed
          ? "md:grid-cols-[64px_minmax(0,1fr)]"
          : "md:grid-cols-[216px_minmax(0,1fr)]"
        } max-[760px]:grid-cols-1`}
    >
      {/* ── SIDEBAR (~216px) ─────────────────────────────────────── */}
      <aside
        className={`sidebar sticky top-0 row-span-1 flex h-screen min-w-0 flex-col
          border-r border-[#4B6515]/10 bg-[#DCEBB8] py-4
          max-[760px]:fixed max-[760px]:left-0 max-[760px]:top-0 max-[760px]:z-30
          max-[760px]:h-dvh max-[760px]:w-[216px]
          max-[760px]:shadow-[12px_0_24px_rgba(43,39,42,0.12)]
          max-[760px]:transition-transform max-[760px]:duration-300
          ${sidebarCollapsed ? "items-center px-2 max-[760px]:-translate-x-full" : "px-3"}`}
      >
        {/* Brand */}
        <div
          className={`sidebar-brand flex items-center gap-2.5 pb-2
            ${sidebarCollapsed ? "justify-center" : ""}`}
        >
          <div className="logo-roof-icon flex shrink-0 items-center justify-center overflow-hidden">
            {!logoError ? (
              <img
                src={JOGLO_LOGO_URL}
                alt="Pasar Oro-Oro Dowo"
                onError={() => setLogoError(true)}
                className={
                  sidebarCollapsed
                    ? "h-5 w-11 object-contain object-center"
                    : "h-[30px] w-[76px] object-contain object-left"
                }
              />
            ) : (
              <svg
                viewBox="0 0 88 34"
                className={sidebarCollapsed ? "h-5 w-11" : "h-[30px] w-[76px]"}
                aria-hidden="true"
              >
                <path
                  d="M36 4h16l6 10L85 26H3L30 14 36 4Z"
                  fill="#4B6515"
                  stroke="#D4A017"
                  strokeWidth="1.8"
                  strokeLinejoin="round"
                />
                <path d="M6 27h76v3H6z" fill="#4B6515" />
                <path d="M10 24h68" stroke="#FBBF24" strokeWidth="1.5" strokeDasharray="3 2" />
              </svg>
            )}
          </div>
          <div
            className={`brand-text flex min-w-0 flex-col leading-tight
              ${sidebarCollapsed ? "hidden" : "items-start"}`}
          >
            <span className="brand-name text-[13px] font-semibold leading-tight text-[#204E2B]">
              Pasar Oro-Oro Dowo
            </span>
            <span className="brand-subtitle mt-0.5 text-[10px] font-semibold tracking-wider text-[#414941] uppercase">
              ADMIN PANEL
            </span>
          </div>
        </div>

        {/* Nav */}
        <nav className="sidebar-nav mt-3 grid w-full gap-1" aria-label="Navigasi utama">
          {getNavigationForRole(currentUser?.role).map((item) => (
            <Link
              key={item.id}
              href={item.path}
              aria-current={activePage === item.id ? "page" : undefined}
              title={sidebarCollapsed ? item.label : undefined}
              className={`nav-item flex min-h-9 items-center gap-2.5 rounded-lg px-3 py-2
                text-[13px] font-medium transition-colors
                ${activePage === item.id
                  ? "bg-[#FBBF24] font-semibold text-white shadow-xs"
                  : "text-[#414941] hover:bg-[#C2DC80]/60 hover:text-[#181D1A]"
                }
                ${sidebarCollapsed ? "justify-center px-0" : ""}`}
            >
              {item.id === "recommendations" ? (
                <span className="flex w-4 shrink-0 items-center justify-center">
                  <LightbulbIcon size={16} />
                </span>
              ) : (
                <i className={`fa-solid ${item.icon} w-4 shrink-0 text-center text-sm`} />
              )}
              <span className={sidebarCollapsed ? "hidden" : "truncate"}>{item.label}</span>
            </Link>
          ))}
        </nav>

        {/* Status Pasar */}
        <div
          className={`market-status mt-auto flex items-center gap-2.5 rounded-xl bg-white/70 p-3
            text-xs text-[#204E2B]
            ${sidebarCollapsed ? "hidden" : ""}`}
        >
          <span className="text-sm">
            <i className="fa-solid fa-circle-check text-[#16A34A]" />
          </span>
          <div className="flex flex-col">
            <strong className="text-[11px] font-bold text-[#181D1A]">Status Pasar</strong>
            <small className="text-[10px] text-[#414941]">Operasional Aktif</small>
          </div>
        </div>
      </aside>

      {/* ── MAIN CONTENT ────────────────────────────────── */}
      <div className="main-content flex min-h-0 min-w-0 flex-col overflow-y-auto bg-[#EEF5DF]">
        {/* Topbar (56px height, tanpa search bar global) */}
        <header
          className="topbar sticky top-0 z-10 flex h-14 shrink-0 items-center justify-between
            gap-3 border-b border-[#DFE4DF] bg-white/85 px-6 backdrop-blur-xs
            max-[760px]:px-4 max-[520px]:gap-2"
        >
          <div className="topbar-left flex items-center gap-3">
            <button
              className="menu-toggle grid h-8 w-8 shrink-0 cursor-pointer place-items-center rounded-lg
                border border-[#DFE4DF] bg-white text-[#181D1A] transition-colors hover:bg-[#EEF5DF]"
              type="button"
              aria-label="Toggle Menu"
              aria-expanded={!sidebarCollapsed}
              onClick={() => setSidebarCollapsed((c) => !c)}
            >
              <i className="fa-solid fa-bars text-xs" />
            </button>
          </div>

          <div className="topbar-right flex shrink-0 items-center gap-2.5 max-[520px]:gap-2">
            {/* Notifikasi */}
            <div
              className="notification-box relative grid h-8 w-8 cursor-pointer place-items-center
                rounded-lg border border-[#DFE4DF] bg-white text-[#414941] transition-colors hover:bg-[#EEF5DF]"
              aria-label="Notifikasi"
            >
              <i className="fa-regular fa-bell text-xs" />
              <span className="dot-badge absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[#BA1A1A]" />
            </div>

            {/* Profile Button -> Opens centered Edit Profile Modal */}
            <button
              type="button"
              onClick={openProfileModal}
              className="admin-profile flex cursor-pointer items-center gap-2 border-l border-[#DFE4DF]
                bg-transparent pl-3 text-left transition-opacity hover:opacity-80 max-[520px]:border-0 max-[520px]:pl-0"
              aria-label="Buka profil admin"
              title="Lihat / Edit Profil"
            >
              <div
                className="profile-avatar grid h-8 w-8 place-items-center rounded-full
                  bg-[#4B6515] text-xs font-semibold text-white"
              >
                {currentUser?.role === "seller" ? "P" : (currentUser?.username?.charAt(0).toUpperCase() ?? "A")}
              </div>
              <div className="profile-meta flex min-w-0 flex-col max-[520px]:hidden">
                <span className="admin-name max-w-[120px] truncate text-xs font-semibold text-[#181D1A]">
                  {currentUser?.username ?? "Admin"}
                </span>
                <span className="admin-role text-[10px] font-medium text-[#414941]">
                  {currentUser?.role === "seller" ? "Penjual" : "Admin"}
                </span>
              </div>
            </button>

            {/* Logout */}
            <button
              className="logout-button inline-flex h-8 cursor-pointer items-center justify-center gap-1.5
                rounded-lg border border-[#DFE4DF] bg-white px-3 py-1.5
                text-xs font-semibold text-[#204E2B] transition-colors hover:bg-[#C2DC80]/40
                focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4B6515]
                max-[520px]:w-8 max-[520px]:px-0"
              type="button"
              onClick={handleLogout}
              aria-label="Keluar"
            >
              <i className="fa-solid fa-right-from-bracket text-xs" aria-hidden="true" />
              <span className="max-[520px]:hidden">Keluar</span>
            </button>
          </div>
        </header>

        <div className="w-full max-w-full min-w-0 flex-1 bg-[#EEF5DF]">{children}</div>
      </div>

      {/* Centered Edit Profile Modal */}
      {profileModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setProfileModalOpen(false);
          }}
        >
          <section
            className="w-full max-w-md rounded-2xl border border-[#DFE4DF] bg-white p-5 shadow-2xl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="quick-profile-title"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#DFE4DF] pb-3">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-full bg-[#4B6515] text-sm font-bold text-white">
                  {(profileName || "AD").slice(0, 2).toUpperCase()}
                </span>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#4B6515]">
                    Profil Akun
                  </p>
                  <h2 id="quick-profile-title" className="text-base font-bold text-[#181D1A]">
                    Edit Profil {currentUser?.role === "seller" ? "Penjual" : "Admin"}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setProfileModalOpen(false)}
                aria-label="Tutup modal profil"
                className="grid h-8 w-8 cursor-pointer place-items-center rounded-lg text-[#414941] hover:bg-[#EEF5DF]"
              >
                <i className="fa-solid fa-xmark text-xs" />
              </button>
            </div>

            <form onSubmit={handleSaveQuickProfile} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#181D1A]">
                  Nama Lengkap
                </label>
                <input
                  type="text"
                  required
                  value={profileName}
                  onChange={(event) => setProfileName(event.target.value)}
                  className="h-9 w-full rounded-lg border border-[#DFE4DF] bg-white px-3 text-xs text-[#181D1A] focus:border-[#4B6515] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#181D1A]">
                  Email
                </label>
                <input
                  type="email"
                  required
                  value={profileEmail}
                  onChange={(event) => setProfileEmail(event.target.value)}
                  className="h-9 w-full rounded-lg border border-[#DFE4DF] bg-white px-3 text-xs text-[#181D1A] focus:border-[#4B6515] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#181D1A]">
                  No. WhatsApp
                </label>
                <input
                  type="tel"
                  value={profilePhone}
                  onChange={(event) => setProfilePhone(event.target.value)}
                  className="h-9 w-full rounded-lg border border-[#DFE4DF] bg-white px-3 text-xs text-[#181D1A] focus:border-[#4B6515] focus:outline-none"
                />
              </div>

              {profileStatus && (
                <p
                  className={`rounded-lg px-3 py-2 text-xs font-medium ${
                    profileStatus.error
                      ? "bg-red-50 text-[#BA1A1A]"
                      : "bg-[#DCFCE7] text-[#166534]"
                  }`}
                >
                  {profileStatus.text}
                </p>
              )}

              <div className="flex items-center justify-between gap-2 border-t border-[#DFE4DF] pt-3">
                <Link
                  href="/pengaturan"
                  onClick={() => setProfileModalOpen(false)}
                  className="text-xs font-semibold text-[#4B6515] hover:underline"
                >
                  Buka Pengaturan Penuh &rarr;
                </Link>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setProfileModalOpen(false)}
                    className="h-9 cursor-pointer rounded-lg border border-[#DFE4DF] bg-white px-3 text-xs font-semibold text-[#414941] hover:bg-[#EEF5DF]"
                  >
                    Tutup
                  </button>
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="h-9 cursor-pointer rounded-lg bg-[#4B6515] px-3.5 text-xs font-semibold text-white hover:bg-[#3c5210] disabled:opacity-50"
                  >
                    {savingProfile ? "Menyimpan..." : "Simpan"}
                  </button>
                </div>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}

function getNavigationForRole(role: UserRole | undefined) {
  return role === "seller"
    ? navigation.filter((item) => sellerNavigationIds.has(item.id))
    : navigation;
}
