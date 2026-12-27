import { NextResponse, type NextRequest } from "next/server";
import { verifySession } from "@/lib/session";

// Must match SESSION_COOKIE in lib/session-server.ts. That module cannot be imported here
// because it is server-only and this file runs before routing.
const SESSION_COOKIE = "hit_session";

/**
 * Sends requests without a valid session to /welcome. Pages check onboarding themselves.
 * The check is cookie-only (no database call) so it stays cheap on every request.
 */
export function proxy(request: NextRequest) {
  const secret = process.env.SESSION_SECRET;
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  // With no secret configured nothing can be verified, so every request is treated as signed out.
  if (secret && token && verifySession(token, Buffer.from(secret, "base64"))) {
    return NextResponse.next();
  }
  const url = request.nextUrl.clone();
  url.pathname = "/welcome";
  url.search = "";
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/", "/today/:path*", "/plan/:path*", "/progress/:path*", "/muscles/:path*", "/goals/:path*", "/settings/:path*", "/onboarding/:path*"],
};
