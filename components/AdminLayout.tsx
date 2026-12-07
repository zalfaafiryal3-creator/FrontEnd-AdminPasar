import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type UserRole } from "../auth/DemoAuthContext";
import { getManagedStores, type Store } from "../lib/store-api";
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
  const pathname = usePathname();
  const isDashboardPage =
    pathname === "/" || pathname === "/dashboard" || activePage === "dashboard";
  const { currentUser, logout, updateProfile } = useAuth();
  const [logoError, setLogoError] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement>(null);

  // Dashboard-only global search state
  const [dashboardSearch, setDashboardSearch] = useState("");
  const [searchDropdownOpen, setSearchDropdownOpen] = useState(false);
  const [searchableStores, setSearchableStores] = useState<Store[]>([]);
  const [loadingSearchStores, setLoadingSearchStores] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement>(null);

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

  useEffect(() => {
    if (!isDashboardPage || !currentUser) return;
    let active = true;
    setLoadingSearchStores(true);
    getManagedStores()
      .then((list) => {
        if (active) setSearchableStores(list);
      })
      .catch(() => {
        // Silent fallback: header search still supports pressing Enter to search in /kelola-toko
      })
      .finally(() => {
        if (active) setLoadingSearchStores(false);
      });
    return () => {
      active = false;
    };
  }, [currentUser, isDashboardPage]);

  useEffect(() => {
    if (!searchDropdownOpen) return;

    function handlePointerDown(event: MouseEvent) {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(event.target as Node)
      ) {
        setSearchDropdownOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setSearchDropdownOpen(false);
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [searchDropdownOpen]);

  const quickSearchResults = useMemo(() => {
    const query = dashboardSearch.trim().toLocaleLowerCase("id");
    if (!query) return [];

    const results: Array<{
      key: string;
      kind: "Toko" | "Pedagang" | "Produk";
      title: string;
      subtitle: string;
      targetSearch: string;
    }> = [];

    for (const store of searchableStores) {
      const storeMatches =
        store.name.toLocaleLowerCase("id").includes(query) ||
        store.zone.toLocaleLowerCase("id").includes(query) ||
        store.category.toLocaleLowerCase("id").includes(query);
      const ownerMatches = store.owner.toLocaleLowerCase("id").includes(query);

      if (storeMatches || ownerMatches) {
        results.push({
          key: `store-${store.id}`,
          kind: ownerMatches && !storeMatches ? "Pedagang" : "Toko",
          title: store.name,
          subtitle: `${store.owner || "Pedagang"} • ${store.zone || store.category}`,
          targetSearch: store.name,
        });
      }

      for (const product of store.products ?? []) {
        if (product.name.toLocaleLowerCase("id").includes(query)) {
          results.push({
            key: `prod-${store.id}-${product.id}`,
            kind: "Produk",
            title: product.name,
            subtitle: `${store.name} • Rp${product.price.toLocaleString("id-ID")}`,
            targetSearch: store.name,
          });
        }
      }

      if (results.length >= 8) break;
    }

    return results.slice(0, 8);
  }, [dashboardSearch, searchableStores]);

  useEffect(() => {
    if (!profileMenuOpen) return;

    function handlePointerDown(event: MouseEvent) {
      if (
        profileMenuRef.current &&
        !profileMenuRef.current.contains(event.target as Node)
      ) {
        setProfileMenuOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setProfileMenuOpen(false);
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [profileMenuOpen]);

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
      className="app-container grid min-h-screen w-full grid-cols-1 bg-[#EEF5DF] text-[#181D1A]
        md:grid-cols-[216px_minmax(0,1fr)]"
    >
      {/* ── SIDEBAR (216px) ─────────────────────────────────────── */}
      <aside
        className="sidebar flex min-w-0 flex-col border-b border-[#4B6515]/10 bg-[#DCEBB8] px-3 py-4
          md:sticky md:top-0 md:row-span-1 md:h-screen md:border-r md:border-b-0"
      >
        {/* Brand */}
        <div className="sidebar-brand flex items-center gap-2.5 pb-2">
          <div className="logo-roof-icon flex shrink-0 items-center justify-center overflow-hidden">
            {!logoError ? (
              <Image
                src={JOGLO_LOGO_URL}
                alt="Pasar Oro-Oro Dowo"
                width={76}
                height={30}
                unoptimized
                onError={() => setLogoError(true)}
                className="h-[30px] w-[76px] object-contain object-left"
              />
            ) : (
              <svg
                viewBox="0 0 88 34"
                className="h-[30px] w-[76px]"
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
          <div className="brand-text flex min-w-0 flex-col items-start leading-tight">
            <span className="brand-name text-[13px] font-semibold leading-tight text-[#204E2B]">
              Pasar Oro-Oro Dowo
            </span>
            <span className="brand-subtitle mt-0.5 text-[10px] font-semibold tracking-wider text-[#414941] uppercase">
              ADMIN PANEL
            </span>
          </div>
        </div>

        {/* Nav */}
        <nav
          className="sidebar-nav mt-3 grid w-full gap-1 max-[767px]:grid-cols-2 max-[480px]:grid-cols-1"
          aria-label="Navigasi utama"
        >
          {getNavigationForRole(currentUser?.role).map((item) => (
            <Link
              key={item.id}
              href={item.path}
              aria-current={activePage === item.id ? "page" : undefined}
              className={`nav-item flex min-h-9 items-center gap-2.5 rounded-lg px-3 py-2
                text-[13px] font-medium transition-colors
                ${activePage === item.id
                  ? "bg-[#FBBF24] font-semibold text-white shadow-xs"
                  : "text-[#414941] hover:bg-[#C2DC80]/60 hover:text-[#181D1A]"
                }`}
            >
              {item.id === "recommendations" ? (
                <span className="flex w-4 shrink-0 items-center justify-center">
                  <LightbulbIcon size={16} />
                </span>
              ) : (
                <i className={`fa-solid ${item.icon} w-4 shrink-0 text-center text-sm`} />
              )}
              <span className="truncate">{item.label}</span>
            </Link>
          ))}
        </nav>

        {/* Status Pasar */}
        <div
          className="market-status mt-auto hidden items-center gap-2.5 rounded-xl bg-white/70 p-3
            text-xs text-[#204E2B] md:flex"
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
        {/* Topbar (warna sama dengan area konten utama #EEF5DF; search pill hanya di Dashboard) */}
        <header
          className="topbar sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between
            gap-4 border-b border-[#DFE4DF] bg-[#EEF5DF] px-6
            max-[760px]:px-4"
        >
          <div className="topbar-left min-w-0">
            {isDashboardPage ? (
              <div className="relative w-72 max-w-full md:w-80" ref={searchContainerRef}>
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    const q = dashboardSearch.trim();
                    if (!q) return;
                    setSearchDropdownOpen(false);
                    router.push(`/kelola-toko?search=${encodeURIComponent(q)}`);
                  }}
                >
                  <i
                    className="fa-solid fa-magnifying-glass pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-xs text-[#4B6515]"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={dashboardSearch}
                    onFocus={() => setSearchDropdownOpen(true)}
                    onChange={(event) => {
                      setDashboardSearch(event.target.value);
                      setSearchDropdownOpen(true);
                    }}
                    placeholder="Cari toko, produk, atau pedagang..."
                    aria-label="Cari toko, produk, atau pedagang"
                    className="w-72 max-w-full rounded-full border border-[#DFE4DF]/80 bg-white py-1.5 pr-4 pl-10 text-xs text-[#181D1A] shadow-sm outline-none placeholder:text-[#5F685A] focus:border-[#4B6515] md:w-80"
                  />
                </form>

                {searchDropdownOpen && dashboardSearch.trim().length > 0 && (
                  <div
                    role="listbox"
                    aria-label="Hasil pencarian cepat"
                    className="absolute right-0 left-0 z-30 mt-2 max-h-80 overflow-y-auto rounded-xl border border-[#DFE4DF] bg-white p-1.5 shadow-xl"
                  >
                    {loadingSearchStores && !searchableStores.length ? (
                      <p className="m-0 px-3 py-2.5 text-xs text-[#414941]">
                        Mencari data toko dan produk...
                      </p>
                    ) : quickSearchResults.length > 0 ? (
                      <>
                        {quickSearchResults.map((item) => (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => {
                              setSearchDropdownOpen(false);
                              router.push(
                                `/kelola-toko?search=${encodeURIComponent(item.targetSearch)}`,
                              );
                            }}
                            className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border-0 bg-transparent px-3 py-2 text-left transition-colors hover:bg-[#EEF5DF]"
                          >
                            <div className="min-w-0">
                              <span className="block truncate text-xs font-semibold text-[#181D1A]">
                                {item.title}
                              </span>
                              <span className="block truncate text-[11px] text-[#414941]">
                                {item.subtitle}
                              </span>
                            </div>
                            <span className="shrink-0 rounded-full bg-[#C2DC80]/40 px-2 py-0.5 text-[10px] font-semibold text-[#204E2B]">
                              {item.kind}
                            </span>
                          </button>
                        ))}
                        <div className="mt-1 border-t border-[#DFE4DF] pt-1">
                          <Link
                            href={`/kelola-toko?search=${encodeURIComponent(dashboardSearch.trim())}`}
                            onClick={() => setSearchDropdownOpen(false)}
                            className="block rounded-lg px-3 py-1.5 text-center text-[11px] font-semibold text-[#4B6515] hover:bg-[#EEF5DF]"
                          >
                            Lihat semua hasil di Kelola Toko &rarr;
                          </Link>
                        </div>
                      </>
                    ) : (
                      <div className="px-3 py-2.5 text-xs text-[#414941]">
                        <p className="m-0">
                          Tidak ada hasil untuk &ldquo;{dashboardSearch.trim()}&rdquo;.
                        </p>
                        <Link
                          href={`/kelola-toko?search=${encodeURIComponent(dashboardSearch.trim())}`}
                          onClick={() => setSearchDropdownOpen(false)}
                          className="mt-1 inline-block text-[11px] font-semibold text-[#4B6515] hover:underline"
                        >
                          Cari di Kelola Toko &rarr;
                        </Link>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : null}
          </div>

          <div className="topbar-right flex shrink-0 items-center gap-4">
            {/* Notifikasi (tanpa kotak border) */}
            <button
              type="button"
              className="notification-box relative inline-flex h-8 w-8 cursor-pointer items-center justify-center
                rounded-full border-0 bg-transparent text-[#414941] transition-colors hover:bg-[#C2DC80]/40"
              aria-label="Notifikasi"
              title="Notifikasi"
            >
              <i className="fa-regular fa-bell text-base" />
              <span className="dot-badge absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#BA1A1A] ring-2 ring-[#EEF5DF]" />
            </button>

            {/* Profile Pill Card + Dropdown (Edit Profil, Pengaturan, Keluar) */}
            <div className="relative" ref={profileMenuRef}>
              <button
                type="button"
                onClick={() => setProfileMenuOpen((open) => !open)}
                aria-expanded={profileMenuOpen}
                aria-haspopup="menu"
                aria-label="Menu profil admin"
                className="admin-profile flex cursor-pointer items-center gap-3 rounded-full border-0 bg-white
                  px-3 py-1 shadow-sm transition hover:bg-[#FAFDF5]
                  focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4B6515]"
              >
                <div className="profile-meta flex min-w-0 flex-col text-right leading-tight">
                  <span className="admin-name max-w-[140px] truncate text-xs font-semibold text-[#181D1A]">
                    {currentUser?.username ?? "Admin Utama"}
                  </span>
                  <span className="admin-role text-[11px] font-semibold text-[#414941]">
                    {currentUser?.role === "seller" ? "Penjual" : "Super Admin"}
                  </span>
                </div>
                <div
                  className="profile-avatar flex h-8 w-8 shrink-0 items-center justify-center rounded-full
                    bg-[#4B6515] text-xs font-semibold text-white"
                >
                  {currentUser?.role === "seller"
                    ? "P"
                    : (currentUser?.username?.charAt(0).toUpperCase() ?? "A")}
                </div>
              </button>

              {profileMenuOpen && (
                <div
                  role="menu"
                  aria-label="Menu akun"
                  className="absolute right-0 mt-2 w-56 overflow-hidden rounded-xl border border-[#DFE4DF]
                    bg-white p-1.5 shadow-lg"
                >
                  <div className="border-b border-[#DFE4DF] px-3 py-2">
                    <p className="m-0 truncate text-xs font-bold text-[#181D1A]">
                      {currentUser?.username ?? "Admin Utama"}
                    </p>
                    <p className="m-0 mt-0.5 truncate text-[11px] text-[#414941]">
                      {currentUser?.email ?? "admin@pasaroroorodowo.id"}
                    </p>
                  </div>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      openProfileModal();
                    }}
                    className="mt-1 flex w-full cursor-pointer items-center gap-2.5 rounded-lg border-0 bg-transparent
                      px-3 py-2 text-left text-xs font-semibold text-[#181D1A] transition-colors hover:bg-[#EEF5DF]"
                  >
                    <i className="fa-regular fa-pen-to-square w-3.5 text-center text-[#4B6515]" />
                    <span>Edit Profil</span>
                  </button>

                  <Link
                    href="/pengaturan"
                    role="menuitem"
                    onClick={() => setProfileMenuOpen(false)}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2
                      text-xs font-semibold text-[#181D1A] transition-colors hover:bg-[#EEF5DF]"
                  >
                    <i className="fa-solid fa-gear w-3.5 text-center text-[#4B6515]" />
                    <span>Pengaturan Akun</span>
                  </Link>

                  <div className="my-1 border-t border-[#DFE4DF]" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      void handleLogout();
                    }}
                    className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg border-0 bg-transparent
                      px-3 py-2 text-left text-xs font-semibold text-[#BA1A1A] transition-colors hover:bg-red-50"
                  >
                    <i className="fa-solid fa-right-from-bracket w-3.5 text-center" aria-hidden="true" />
                    <span>Keluar</span>
                  </button>
                </div>
              )}
            </div>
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
