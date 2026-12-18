/** Bảo vệ admin đơn giản bằng mật khẩu qua biến môi trường.
 * - ADMIN_PASSWORD: quyền đầy đủ (đọc + ghi).
 * - ADMIN_DEMO_PASSWORD (tùy chọn): phiên demo CHỈ XEM — vào được khu
 *   admin, đọc mọi trang, nhưng server chặn mọi thao tác ghi (403).
 *   Để trống/không set thì demo tắt. Dùng để cho khách test admin mà
 *   không phá được dữ liệu (vd đăng kèm bài bán source code).
 * Cookie chứa SHA-256 băm kèm vai trò + mật khẩu (không chứa mật khẩu
 * gốc, không giả mạo vai trò bằng cách sửa cookie: token demo khác hẳn
 * token admin và chỉ server biết mật khẩu để băm ra).
 * LƯU Ý: đây là cơ chế tối thiểu cho demo/nội bộ — khi vận hành thật hãy
 * chuyển sang Supabase Auth + phân quyền role=admin trong bảng profiles,
 * và bắt buộc đặt ADMIN_PASSWORD mạnh trên Vercel (mặc định admin123 chỉ để chạy thử).
 */
export const ADMIN_COOKIE = "admin_session";

export type AdminRole = "admin" | "demo";

export function adminPassword(): string {
  return process.env.ADMIN_PASSWORD || "admin123";
}

/** Mật khẩu demo chỉ xem; null = chưa bật demo. */
export function adminDemoPassword(): string | null {
  const pw = process.env.ADMIN_DEMO_PASSWORD?.trim();
  return pw ? pw : null;
}

async function sha256Hex(text: string): Promise<string> {
  const data = new TextEncoder().encode(text);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Token phiên admin đầy đủ (giữ nguyên công thức cũ, phiên cũ không bị đá). */
export async function adminToken(): Promise<string> {
  return sha256Hex(`asura-admin:${adminPassword()}`);
}

/** Token phiên demo chỉ xem; null khi demo chưa bật. */
export async function adminDemoToken(): Promise<string | null> {
  const pw = adminDemoPassword();
  if (!pw) return null;
  return sha256Hex(`asura-admin-demo:${pw}`);
}

/** Vai trò từ giá trị cookie; null = không hợp lệ. */
export async function adminRoleFromCookie(
  value: string | undefined | null,
): Promise<AdminRole | null> {
  if (!value) return null;
  if (value === (await adminToken())) return "admin";
  const demo = await adminDemoToken();
  if (demo && value === demo) return "demo";
  return null;
}
