import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import {
  ADMIN_COOKIE, adminRoleFromCookie, type AdminRole,
} from "./admin-auth";

/**
 * Client Supabase phía server bằng service role key — bỏ qua RLS,
 * CHỈ dùng trong API route đã kiểm tra cookie admin.
 * Không bao giờ để key này lọt ra client (không có tiền tố NEXT_PUBLIC_).
 */
export function getServiceClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

export const MISSING_SERVICE_KEY_MSG =
  "Thiếu SUPABASE_SERVICE_ROLE_KEY: vào Supabase Dashboard → Settings → API Keys → " +
  "copy khóa service_role, thêm vào Vercel (Settings → Environment Variables) " +
  "với tên SUPABASE_SERVICE_ROLE_KEY rồi Redeploy. Xem README mục Tool cào truyện.";

/** Vai trò phiên admin từ cookie: "admin" (đầy đủ), "demo" (chỉ xem), null. */
export async function adminRole(req: Request): Promise<AdminRole | null> {
  const cookie = req.headers.get("cookie") ?? "";
  const match = cookie
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${ADMIN_COOKIE}=`));
  if (!match) return null;
  const value = decodeURIComponent(match.slice(ADMIN_COOKIE.length + 1));
  return adminRoleFromCookie(value);
}

/** Đọc khu admin: cả admin thật lẫn phiên demo chỉ xem đều qua. */
export async function isAdminRequest(req: Request): Promise<boolean> {
  return (await adminRole(req)) !== null;
}

export const DEMO_READONLY_MSG =
  "Tài khoản demo chỉ xem, không sửa được dữ liệu";

/**
 * Cổng cho MỌI thao tác ghi phía admin: trả null nếu là admin thật;
 * trả response lỗi nếu chưa đăng nhập (401) hoặc phiên demo (403).
 * Dùng ở đầu handler ghi: const blocked = await adminWriteGuard(req);
 * if (blocked) return blocked;
 */
export async function adminWriteGuard(
  req: Request,
): Promise<NextResponse | null> {
  const role = await adminRole(req);
  if (role === "admin") return null;
  if (role === "demo") {
    return NextResponse.json({ error: DEMO_READONLY_MSG }, { status: 403 });
  }
  return NextResponse.json({ error: "Chưa đăng nhập admin" }, { status: 401 });
}
