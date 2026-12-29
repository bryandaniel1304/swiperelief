import { withAuth } from "next-auth/middleware";
import { NextResponse } from "next/server";

const ROLE_HOME: Record<string, string> = { DEBTOR: "/debtor", DONOR: "/donor", ADMIN: "/admin" };

export default withAuth(
  function middleware(req) {
    const role = req.nextauth.token?.role as string | undefined;
    const path = req.nextUrl.pathname;
    const area = path.split("/")[1]; // debtor | donor | admin
    const allowed = { debtor: "DEBTOR", donor: "DONOR", admin: "ADMIN" }[area];
    if (allowed && role !== allowed) {
      return NextResponse.redirect(new URL(ROLE_HOME[role ?? ""] ?? "/login", req.url));
    }
    return NextResponse.next();
  },
  { pages: { signIn: "/login" } },
);

export const config = { matcher: ["/debtor/:path*", "/donor/:path*", "/admin/:path*", "/notifications"] };
