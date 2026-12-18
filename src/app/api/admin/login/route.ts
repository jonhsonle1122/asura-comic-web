import { NextResponse } from "next/server";
import {
  ADMIN_COOKIE, adminDemoPassword, adminDemoToken, adminPassword, adminToken,
  type AdminRole,
} from "@/lib/admin-auth";

/**
 * Đăng nhập khu admin bằng mật khẩu:
 * - ADMIN_PASSWORD → phiên "admin" đầy đủ.
 * - ADMIN_DEMO_PASSWORD (nếu đã bật) → phiên "demo" chỉ xem.
 */
export async function POST(req: Request) {
  const { password } = await req.json().catch(() => ({ password: "" }));
  let role: AdminRole | null = null;
  let token: string | null = null;
  if (password && password === adminPassword()) {
    role = "admin";
    token = await adminToken();
  } else if (password && adminDemoPassword() && password === adminDemoPassword()) {
    role = "demo";
    token = await adminDemoToken();
  }
  if (!role || !token) {
    return NextResponse.json({ error: "Sai mật khẩu admin" }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true, role });
  res.cookies.set(ADMIN_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(ADMIN_COOKIE);
  return res;
}
