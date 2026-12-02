import { NextResponse } from "next/server";
import { COOKIE_NAME, getAuthCookieOptions } from "../../../../lib/server-auth";

export const runtime = "nodejs";

export async function POST() {
  const response = NextResponse.json({ message: "Berhasil logout." });
  response.cookies.set(COOKIE_NAME, "", getAuthCookieOptions(0));
  return response;
}
