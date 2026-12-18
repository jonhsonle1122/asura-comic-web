import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_COOKIE, adminRoleFromCookie } from "@/lib/admin-auth";

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname === "/admin/login") return NextResponse.next();
  const cookie = req.cookies.get(ADMIN_COOKIE)?.value;
  // Cả admin thật lẫn phiên demo chỉ xem đều vào được khu admin;
  // chặn ghi nằm ở API server (adminWriteGuard).
  if (await adminRoleFromCookie(cookie)) return NextResponse.next();
  const url = req.nextUrl.clone();
  url.pathname = "/admin/login";
  url.searchParams.set("next", pathname);
  return NextResponse.redirect(url);
}

export const config = { matcher: ["/admin/:path*"] };
