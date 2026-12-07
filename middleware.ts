import { NextResponse, type NextRequest } from "next/server";

const legacyRedirects: Record<string, string> = {
  "/register": "/login",
  "/penjual": "/kelola-rekomendasi",
  "/Penjual": "/kelola-rekomendasi",
  "/Dashboard": "/dashboard",
  "/Kategori": "/kategori",
  "/Kelola%20Toko": "/kelola-toko",
  "/Kelola Toko": "/kelola-toko",
  "/Kelola%20Promo": "/kelola-promo",
  "/Kelola Promo": "/kelola-promo",
  "/Pengaturan": "/pengaturan",
  "/Pengguna": "/pengguna",
};

function applyCorsHeaders(headers: Headers, origin: string | null): void {
  if (origin) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Credentials", "true");
    headers.set("Vary", "Origin");
  } else {
    headers.set("Access-Control-Allow-Origin", "*");
  }
  headers.set(
    "Access-Control-Allow-Methods",
    "GET, POST, PUT, PATCH, DELETE, OPTIONS",
  );
  headers.set(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization, Accept, X-Requested-With",
  );
  headers.set("Access-Control-Max-Age", "86400");
}

export function middleware(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith("/api/")) {
    const origin = request.headers.get("origin");
    if (request.method === "OPTIONS") {
      const preflight = new NextResponse(null, { status: 204 });
      applyCorsHeaders(preflight.headers, origin);
      return preflight;
    }

    const response = NextResponse.next();
    applyCorsHeaders(response.headers, origin);
    return response;
  }

  const pathname = decodeURI(request.nextUrl.pathname);
  const target =
    legacyRedirects[request.nextUrl.pathname] || legacyRedirects[pathname];
  if (target) {
    return NextResponse.redirect(new URL(target, request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/api/:path*",
    "/register",
    "/penjual",
    "/Penjual",
    "/Dashboard",
    "/Kategori",
    "/Kelola%20Toko",
    "/Kelola Toko",
    "/Kelola%20Promo",
    "/Kelola Promo",
    "/Pengaturan",
    "/Pengguna",
  ],
};
