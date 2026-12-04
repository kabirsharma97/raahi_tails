import { NextResponse, type NextRequest } from "next/server";

/**
 * OPTIMISTIC redirect only: no cookie → /login. It does NOT validate the session; every page,
 * action and route handler re-verifies through the DAL (src/lib/auth/dal.ts).
 */
// /api/health is for uptime checks; /api/cron authenticates with its own bearer secret inside the route.
const PUBLIC = ["/login", "/setup-password", "/api/health", "/api/cron"];

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLIC.some((p) => pathname === p || pathname.startsWith(p + "/"))) return NextResponse.next();
  const hasCookie = req.cookies.has("raahi_session") || req.cookies.has("__Host-raahi_session");
  if (!hasCookie) return NextResponse.redirect(new URL("/login", req.url));
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|webp|ico)$).*)"],
};
