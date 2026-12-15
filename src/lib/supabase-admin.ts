import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { ADMIN_COOKIE, adminToken } from "./admin-auth";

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

/** Kiểm tra cookie admin_session khớp adminToken(). */
export async function isAdminRequest(req: Request): Promise<boolean> {
  const cookie = req.headers.get("cookie") ?? "";
  const match = cookie
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${ADMIN_COOKIE}=`));
  if (!match) return false;
  const value = decodeURIComponent(match.slice(ADMIN_COOKIE.length + 1));
  return value === (await adminToken());
}
