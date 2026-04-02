import { NextRequest, NextResponse } from "next/server";

// Routes that require authentication (dashboard + employee panels)
const PROTECTED_PREFIXES = ["/dashboard", "/employee-dashboard"];

// Auth/public routes that should never redirect even when unauthenticated
const PUBLIC_PREFIXES = [
  "/login",
  "/signup",
  "/forgot-password",
  "/employee-register",
  "/sign/",
  "/customer-login",
  "/pricing",
  "/api",
  "/_next",
];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Pass through public routes and static files
  if (
    pathname.includes(".") || // static files
    PUBLIC_PREFIXES.some((p) => pathname.startsWith(p))
  ) {
    return NextResponse.next();
  }

  // Check if this is a protected route
  const isProtected = PROTECTED_PREFIXES.some((p) => pathname.startsWith(p));
  if (!isProtected) return NextResponse.next();

  // Cookie is set server-side on login (api/auth/login, employee-login, sync-cookie)
  // and cleared on logout (api/auth/logout). Prevents direct URL access without login.
  if (!request.cookies.get("uhd_session")) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico).*)",
  ],
};
