/** Bảo vệ admin đơn giản bằng mật khẩu qua biến môi trường ADMIN_PASSWORD.
 * Cookie chứa SHA-256 của mật khẩu (không chứa mật khẩu gốc).
 * LƯU Ý: đây là cơ chế tối thiểu cho demo/nội bộ — khi vận hành thật hãy
 * chuyển sang Supabase Auth + phân quyền role=admin trong bảng profiles,
 * và bắt buộc đặt ADMIN_PASSWORD mạnh trên Vercel (mặc định admin123 chỉ để chạy thử).
 */
export const ADMIN_COOKIE = "admin_session";

export function adminPassword(): string {
  return process.env.ADMIN_PASSWORD || "admin123";
}

export async function adminToken(): Promise<string> {
  const data = new TextEncoder().encode(`asura-admin:${adminPassword()}`);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
