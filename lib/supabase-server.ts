import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Membuat Supabase client sisi server untuk Next.js API Routes.
 * Menggunakan SUPABASE_SERVICE_ROLE_KEY bila tersedia agar operasi admin
 * berjalan penuh, atau fallback ke NEXT_PUBLIC_SUPABASE_ANON_KEY.
 */
export function getSupabaseServerClient(): SupabaseClient {
  const url = (
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    process.env.SUPABASE_URL?.trim() ||
    ""
  );
  const key = (
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    ""
  );

  if (!url || !key) {
    throw new Error(
      "Konfigurasi Supabase server belum lengkap (NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY).",
    );
  }

  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
