import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type UserRole } from "../auth/DemoAuthContext";
import { useAuth } from "../lib/user-auth";
import Image from "next/image";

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
  const { currentUser, logout } = useAuth();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  useEffect(() => {
    document.title = `${label.replace(/^Admin /, "")} - Pasar Oro-Oro Dowo`;
  }, [label]);

  async function handleLogout() {
    await logout();
    router.replace("/login");
  }

  return (
    <div
      className={`app-container grid min-h-screen w-full grid-cols-1 bg-[#F6FBF5] text-[#181D1A]
        ${sidebarCollapsed
          ? "md:grid-cols-[72px_minmax(0,1fr)]"
          : "md:grid-cols-[256px_minmax(0,1fr)]"
        } max-[760px]:grid-cols-1`}
    >
      {/* ── SIDEBAR (256px fixed/sticky) ─────────────────────────────────────── */}
      <aside
        className={`sidebar sticky top-0 row-span-1 flex h-screen min-w-0 flex-col
          border-r border-[#4B6515]/10 bg-[#C2DC80]/50 py-5
          max-[760px]:fixed max-[760px]:left-0 max-[760px]:top-0 max-[760px]:z-30
          max-[760px]:h-dvh max-[760px]:w-64 max-[760px]:bg-[#DCF0AC]
          max-[760px]:shadow-[12px_0_24px_rgba(43,39,42,0.12)]
          max-[760px]:transition-transform max-[760px]:duration-300
          ${sidebarCollapsed ? "items-center px-2 max-[760px]:-translate-x-full" : "px-4"}`}
      >
        {/* Brand */}
        <div
          className={`sidebar-brand flex items-center gap-3 border-b border-[#4B6515]/10 pb-5
            ${sidebarCollapsed ? "flex-col justify-center gap-1" : ""}`}
        >
          <div className="logo-roof-icon h-10 w-10 shrink-0 overflow-hidden">
            <Image
              src="/assets/logo-pasar.png"
              alt="Pasar Oro-Oro Dowo"
              width={40}
              height={40}
              className="h-auto max-h-full w-full object-contain object-center"
            />
          </div>
          <div
            className={`brand-text flex min-w-0 flex-col leading-tight text-[#181D1A]
              ${sidebarCollapsed ? "hidden" : "items-start"}`}
          >
            <span className="brand-name text-sm font-bold">Pasar Oro-Oro Dowo</span>
            <span className="brand-subtitle mt-0.5 text-[11px] font-medium text-[#414941]">Admin Panel</span>
          </div>
        </div>

        {/* Nav */}
        <nav className="sidebar-nav mt-4 grid w-full gap-1" aria-label="Navigasi utama">
          {getNavigationForRole(currentUser?.role).map((item) => (
            <Link
              key={item.id}
              href={item.path}
              aria-current={activePage === item.id ? "page" : undefined}
              title={sidebarCollapsed ? item.label : undefined}
              className={`nav-item flex min-h-11 items-center gap-3 rounded-xl px-3.5 py-2.5
                text-sm font-medium transition-colors
                ${activePage === item.id
                  ? "bg-[#FBBF24] font-semibold text-white shadow-sm"
                  : "text-[#414941] hover:bg-[#C2DC80]/60 hover:text-[#181D1A]"
                }
                ${sidebarCollapsed ? "justify-center px-0" : ""}`}
            >
              <i className={`fa-solid ${item.icon} w-5 shrink-0 text-center text-base`} />
              <span className={sidebarCollapsed ? "hidden" : "truncate"}>{item.label}</span>
            </Link>
          ))}
        </nav>

        {/* Status Pasar */}
        <div
          className={`market-status mt-auto flex items-center gap-3 rounded-xl bg-white/70 p-3.5
            text-sm text-[#204E2B]
            ${sidebarCollapsed ? "hidden" : ""}`}
        >
          <span className="text-base">
            <i className="fa-solid fa-circle-check text-[#16A34A]" />
          </span>
          <div className="flex flex-col">
            <strong className="text-xs font-bold text-[#181D1A]">Status Pasar</strong>
            <small className="text-[11px] text-[#414941]">Operasional Aktif</small>
          </div>
        </div>
      </aside>

      {/* ── MAIN CONTENT ────────────────────────────────── */}
      <div className="main-content flex min-h-0 min-w-0 flex-col overflow-y-auto bg-[#F6FBF5]">
        {/* Topbar (64px height, 32px horizontal padding) */}
        <header
          className="topbar sticky top-0 z-10 flex h-16 shrink-0 items-center justify-between
            gap-4 border-b border-[#DFE4DF] bg-white/85 px-8 backdrop-blur-xs
            max-[760px]:px-4 max-[520px]:gap-2"
        >
          <div className="topbar-left flex min-w-0 flex-1 items-center gap-3">
            <button
              className="menu-toggle grid h-10 w-10 shrink-0 place-items-center rounded-lg
                border border-[#DFE4DF] bg-white text-[#181D1A] transition-colors hover:bg-[#F6FBF5]"
              type="button"
              aria-label="Toggle Menu"
              aria-expanded={!sidebarCollapsed}
              onClick={() => setSidebarCollapsed((c) => !c)}
            >
              <i className="fa-solid fa-bars text-sm" />
            </button>

            <label
              className="search-input-wrapper flex h-10 w-full max-w-md min-w-0
                items-center gap-2.5 rounded-full border border-[#DFE4DF] bg-[#F6FBF5] px-4 text-[#414941]
                transition-all focus-within:border-[#4B6515] focus-within:bg-white
                focus-within:ring-2 focus-within:ring-[#C2DC80]/60"
            >
              <i className="fa-solid fa-magnifying-glass text-xs" />
              <input
                className="w-full min-w-0 border-0 bg-transparent text-xs text-[#181D1A] outline-none
                  placeholder:text-[#6B7280]"
                type="search"
                placeholder="Cari toko, produk, atau pedagang..."
                aria-label="Cari"
              />
            </label>
          </div>

          <div className="topbar-right flex shrink-0 items-center gap-3 max-[520px]:gap-2">
            {/* Notifikasi */}
            <div
              className="notification-box relative grid h-10 w-10 cursor-pointer place-items-center
                rounded-lg border border-[#DFE4DF] bg-white text-[#414941] transition-colors hover:bg-[#F6FBF5]"
              aria-label="Notifikasi"
            >
              <i className="fa-regular fa-bell text-sm" />
              <span className="dot-badge absolute right-2 top-2 h-2 w-2 rounded-full bg-[#BA1A1A]" />
            </div>

            {/* Profile */}
            <div
              className="admin-profile flex items-center gap-2.5 border-l border-[#DFE4DF]
                pl-3 max-[520px]:hidden"
            >
              <div
                className="profile-avatar grid h-9 w-9 place-items-center rounded-full
                  bg-[#4B6515] text-xs font-semibold text-white"
              >
                {currentUser?.role === "seller" ? "P" : (currentUser?.username?.charAt(0).toUpperCase() ?? "A")}
              </div>
              <div className="profile-meta flex min-w-0 flex-col">
                <span className="admin-name max-w-[130px] truncate text-sm font-semibold text-[#181D1A]">
                  {currentUser?.username ?? "Admin"}
                </span>
                <span className="admin-role text-[11px] font-medium text-[#414941]">
                  {currentUser?.role === "seller" ? "Penjual" : "Admin"}
                </span>
              </div>
            </div>

            {/* Logout */}
            <button
              className="logout-button inline-flex h-10 items-center justify-center gap-2
                rounded-lg border border-[#DFE4DF] bg-white px-3.5 py-2
                text-xs font-semibold text-[#204E2B] transition-colors hover:bg-[#C2DC80]/40
                focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4B6515]
                max-[520px]:w-10 max-[520px]:px-0"
              type="button"
              onClick={handleLogout}
              aria-label="Keluar"
            >
              <i className="fa-solid fa-right-from-bracket" aria-hidden="true" />
              <span className="max-[520px]:hidden">Keluar</span>
            </button>
          </div>
        </header>

        <div className="w-full max-w-full min-w-0 flex-1">{children}</div>
      </div>
    </div>
  );
}

function getNavigationForRole(role: UserRole | undefined) {
  return role === "seller"
    ? navigation.filter((item) => sellerNavigationIds.has(item.id))
    : navigation;
}
