import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import Image from "next/image";
import AdminLayout from "../../../../components/AdminLayout";
import { useAuth } from "../../../../lib/user-auth";

export default function Pengaturan() {
  const { currentUser, updateProfile } = useAuth();
  const [username, setUsername] = useState(currentUser?.username ?? "");
  const [email, setEmail] = useState(currentUser?.email ?? "");
  const [phone, setPhone] = useState(currentUser?.phone ?? "");
  const role = currentUser?.role === "seller" ? "Penjual" : "Admin";
  const [photo, setPhoto] = useState("");
  const [profileMessage, setProfileMessage] = useState("");
  const [profileError, setProfileError] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const photoInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setUsername(currentUser?.username ?? "");
    setEmail(currentUser?.email ?? "");
    setPhone(currentUser?.phone ?? "");
  }, [currentUser]);

  async function handleProfileSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!username.trim() || !email.trim()) {
      setProfileError(true);
      setProfileMessage("Nama pengguna dan email wajib diisi.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setProfileError(true);
      setProfileMessage("Format email tidak valid.");
      return;
    }

    setIsSaving(true);
    setProfileMessage("");
    const error = await updateProfile({ username, email, phone });
    setIsSaving(false);
    setProfileError(Boolean(error));
    setProfileMessage(error ?? "Profil akun berhasil diperbarui ke database.");
  }

  function handlePhotoChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setProfileError(true);
      setProfileMessage("Pilih file gambar untuk foto profil.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setProfileError(true);
      setProfileMessage("Ukuran foto maksimal 2MB.");
      return;
    }
    setPhoto(URL.createObjectURL(file));
  }

  function resetProfile() {
    setUsername(currentUser?.username ?? "");
    setEmail(currentUser?.email ?? "");
    setPhone(currentUser?.phone ?? "");
    setProfileMessage("");
    setProfileError(false);
  }

  return (
    <AdminLayout activePage="settings" label="Admin Pengaturan">
      <main className="flex min-h-[calc(100vh-56px)] w-full max-w-full min-w-0 flex-col bg-[#EEF5DF] p-5 text-[#181D1A] md:p-6 max-[640px]:p-3.5">
        <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[#414941]">
          ADMIN PANEL &nbsp;&rsaquo;&nbsp; <span className="text-[#204E2B]">PENGATURAN</span>
        </div>
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="max-w-3xl min-w-0">
            <h1 className="m-0 text-[22px] font-bold leading-tight text-[#181D1A] max-[640px]:text-xl">
              Pengaturan Profil {role}
            </h1>
            <p className="mt-1 mb-0 text-xs text-[#414941]">
              Kelola informasi data pribadi dan kredensial akun pasar.
            </p>
          </div>
        </div>
        <div className="flex flex-1 items-center justify-center py-4">
          <section className="mx-auto w-full max-w-2xl rounded-2xl border border-[#DFE4DF] bg-white p-5 shadow-sm">
          <div className="mb-5 border-b border-[rgba(194,220,128,0.5)] pb-4">
            <strong className="text-xs font-semibold text-[#594045]">Foto Profil</strong>
            <div className="mt-3 flex items-center gap-4">
              <div className="grid size-[68px] shrink-0 place-items-center overflow-hidden rounded-full border-2 border-[#c2dc80] bg-[#e3efc2] text-lg font-bold text-[#4b6515]">
                {photo ? <Image className="size-full object-cover" src={photo} alt="Foto profil" width={68} height={68} unoptimized /> : <span>{(username || "AD").slice(0, 2).toUpperCase()}</span>}
              </div>
              <div className="flex flex-col items-start gap-1.5">
                <input ref={photoInput} className="sr-only" type="file" accept="image/png,image/jpeg" onChange={handlePhotoChange} />
                <button className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[#4b6515] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#4b6515] [font-family:inherit] hover:bg-[#edf5d7] focus-visible:outline-2 focus-visible:outline-[#fbbf24] focus-visible:outline-offset-2" type="button" onClick={() => photoInput.current?.click()}><i className="fa-solid fa-upload" /> Ganti Foto</button>
                <small className="text-[10px] leading-[1.4] text-[#74666a]">Format: JPG, PNG, JPEG (Maks. 2MB)</small>
              </div>
            </div>
          </div>
          <form onSubmit={handleProfileSave}>
            <div className="grid grid-cols-2 gap-5 max-[560px]:grid-cols-1 max-[560px]:gap-3">
              <label className="grid min-w-0 gap-[7px] text-xs font-semibold leading-[1.4] text-[#594045]" htmlFor="admin-profile-username">
                NAMA LENGKAP <b className="text-[#8c302b]">*</b>
                <span className="flex h-10 min-w-0 items-center gap-2 rounded-[9px] border border-[rgba(194,220,128,0.9)] bg-white px-3 focus-within:border-[#4b6515] focus-within:outline-2 focus-within:outline-[rgba(251,191,36,0.7)] focus-within:outline-offset-2">
                  <i className="fa-regular fa-user shrink-0 text-[#74666a]" />
                  <input className="h-full w-full min-w-0 border-0 bg-transparent p-0 text-xs font-normal text-[#594045] outline-none" id="admin-profile-username" type="text" value={username} onChange={(event) => setUsername(event.target.value)} required />
                </span>
              </label>

              <label className="grid min-w-0 gap-[7px] text-xs font-semibold leading-[1.4] text-[#594045]" htmlFor="admin-profile-email">
                EMAIL <b className="text-[#8c302b]">*</b>
                <span className="flex h-10 min-w-0 items-center gap-2 rounded-[9px] border border-[rgba(194,220,128,0.9)] bg-white px-3 focus-within:border-[#4b6515] focus-within:outline-2 focus-within:outline-[rgba(251,191,36,0.7)] focus-within:outline-offset-2">
                  <i className="fa-regular fa-envelope shrink-0 text-[#74666a]" />
                  <input className="h-full w-full min-w-0 border-0 bg-transparent p-0 text-xs font-normal text-[#594045] outline-none" id="admin-profile-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
                </span>
              </label>

              <label className="grid min-w-0 gap-[7px] text-xs font-semibold leading-[1.4] text-[#594045]" htmlFor="admin-profile-phone">
                NOMOR TELEPON / WHATSAPP <b className="text-[#8c302b]">*</b>
                <span className="flex h-10 min-w-0 items-center gap-2 rounded-[9px] border border-[rgba(194,220,128,0.9)] bg-white px-3 focus-within:border-[#4b6515] focus-within:outline-2 focus-within:outline-[rgba(251,191,36,0.7)] focus-within:outline-offset-2">
                  <i className="fa-solid fa-phone shrink-0 text-[#74666a]" />
                  <input className="h-full w-full min-w-0 border-0 bg-transparent p-0 text-xs font-normal text-[#594045] outline-none" id="admin-profile-phone" type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} required />
                </span>
              </label>

              <div className="grid min-w-0 gap-[7px] text-xs font-semibold leading-[1.4] text-[#594045]">
                <span>PERAN AKUN</span>
                <div className="flex h-10 w-full min-w-0 items-center gap-2 rounded-[9px] border border-[rgba(194,220,128,0.9)] bg-[#f3f7e8] px-3 shadow-inner">
                  <i className="fa-solid fa-shield-halved shrink-0 text-[#4b6515]" />
                  <span className="text-xs font-bold text-[#344b28]">{role}</span>
                  <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-[#e3efc2] px-2 py-0.5 text-[10px] font-medium text-[#4b6515]">
                    <i className="fa-solid fa-lock text-[9px]" /> Otomatis
                  </span>
                </div>
              </div>
            </div>

            <p className="mb-4 mt-4 flex items-start gap-2 text-[11px] leading-[1.5] text-[#74666a]" role="note">
              <i className="fa-solid fa-circle-info mt-px shrink-0 text-[#4b6515]" />
              <span>
                <strong>Peran Akun: {role}</strong> — Akses dan hak navigasi ditentukan secara otomatis sesuai peran yang terdaftar di sistem Pasar Oro-Oro Dowo Malang.
              </span>
            </p>

            {profileMessage && (
              <p className={`mb-0 mt-3 text-[11px] leading-[1.45] ${profileError ? "text-[#8c302b]" : "text-[#4b6515]"}`} role={profileError ? "alert" : "status"}>
                {profileMessage}
              </p>
            )}

            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <button className="min-h-9 cursor-pointer rounded-[9px] border border-[rgba(194,220,128,0.9)] bg-white px-[14px] py-2 text-[11px] font-semibold text-[#594045] [font-family:inherit] hover:bg-[#f3f7e8] focus-visible:outline-2 focus-visible:outline-[#fbbf24] focus-visible:outline-offset-2" type="button" onClick={resetProfile}>Batal</button>
              <button className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-[9px] border-0 bg-[#4b6515] px-[14px] py-2 text-[11px] font-semibold text-white [font-family:inherit] hover:bg-[#3e5510] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-[#fbbf24] focus-visible:outline-offset-2" type="submit" disabled={isSaving}><i className="fa-regular fa-floppy-disk" /> {isSaving ? "Menyimpan..." : "Simpan Perubahan"}</button>
            </div>
          </form>
        </section>
        </div>
      </main>
    </AdminLayout>
  );
}
