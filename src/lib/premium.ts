import type { SupabaseClient } from "@supabase/supabase-js";
import { getServiceClient } from "./supabase-admin";

/**
 * Logic Premium phía server: cấu hình (giá xu, gói nạp, ngân hàng nhận
 * VietQR) lưu ở bảng settings, xác thực độc giả bằng access token
 * Supabase Auth, hồ sơ + ví xu ở bảng profiles.
 * Mọi ghi tiền/xu đều qua service role trong API route đã xác thực —
 * client không bao giờ tự ghi balance_xu/role (trigger RLS cũng chặn).
 */

export interface TopupPackage {
  amountVnd: number;
  xu: number;
}

/** Gói nạp mặc định — giá đề xuất, admin sửa trong settings (topup_packages). */
export const DEFAULT_TOPUP_PACKAGES: TopupPackage[] = [
  { amountVnd: 10000, xu: 100 },
  { amountVnd: 20000, xu: 220 },
  { amountVnd: 50000, xu: 600 },
  { amountVnd: 100000, xu: 1300 },
];

export const DEFAULT_PREMIUM_PRICE_XU = 10;
/** Quy đổi ghi doanh thu: 1 xu ≈ 100đ (gói 10.000đ = 100 xu). */
export const XU_TO_VND = 100;

export interface PremiumConfig {
  priceXu: number;
  packages: TopupPackage[];
  bank: { bin: string; account: string; holder: string } | null;
  authorShare: number; // 0..1, từ settings.revenue_split
}

const num = (v: unknown, d: number) =>
  Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : d;

export async function getPremiumConfig(sb: SupabaseClient): Promise<PremiumConfig> {
  const { data } = await sb
    .from("settings")
    .select("key, value")
    .in("key", [
      "premium_chapter_price_xu",
      "topup_packages",
      "bank_bin",
      "bank_account",
      "bank_holder",
      "revenue_split",
    ]);
  const map = new Map<string, unknown>(
    (data ?? []).map((r) => [String(r.key), r.value]),
  );
  const rawPackages = map.get("topup_packages");
  const packages = Array.isArray(rawPackages)
    ? rawPackages
        .map((p) => {
          const o = (p ?? {}) as Record<string, unknown>;
          return { amountVnd: num(o.amountVnd, 0), xu: num(o.xu, 0) };
        })
        .filter((p) => p.amountVnd > 0 && p.xu > 0)
    : [];
  const bin = typeof map.get("bank_bin") === "string" ? (map.get("bank_bin") as string).trim() : "";
  const account =
    typeof map.get("bank_account") === "string" ? (map.get("bank_account") as string).trim() : "";
  const holder =
    typeof map.get("bank_holder") === "string" ? (map.get("bank_holder") as string).trim() : "";
  const split = (map.get("revenue_split") ?? {}) as Record<string, unknown>;
  const authorShare = Number(split.author);
  return {
    priceXu: Math.round(num(map.get("premium_chapter_price_xu"), DEFAULT_PREMIUM_PRICE_XU)),
    packages: packages.length ? packages : DEFAULT_TOPUP_PACKAGES,
    bank: bin && account ? { bin, account, holder } : null,
    authorShare:
      Number.isFinite(authorShare) && authorShare >= 0 && authorShare <= 1
        ? authorShare
        : 0.7,
  };
}

export interface ReaderProfile {
  id: string;
  email: string;
  displayName: string;
  avatarUrl: string;
  role: string;
  locked: boolean;
  balanceXu: number;
}

export const mapProfile = (r: Record<string, unknown>): ReaderProfile => ({
  id: String(r.id),
  email: String(r.email ?? ""),
  displayName: String(r.display_name ?? ""),
  avatarUrl: String(r.avatar_url ?? ""),
  role: String(r.role ?? "reader"),
  locked: Boolean(r.locked),
  balanceXu: Number(r.balance_xu ?? 0),
});

/** Lấy access token từ header Authorization: Bearer … */
export function bearerToken(req: Request): string | null {
  const h = req.headers.get("authorization") ?? "";
  const m = h.match(/^Bearer\s+(.+)$/i);
  return m ? m[1].trim() : null;
}

/**
 * Xác thực độc giả từ access token (service role auth.getUser kiểm chữ ký
 * phía Supabase). Trả user id + email, hoặc null nếu token thiếu/sai/hết hạn.
 */
export async function authReader(
  req: Request,
): Promise<{ sb: SupabaseClient; userId: string; email: string } | null> {
  const token = bearerToken(req);
  const sb = getServiceClient();
  if (!token || !sb) return null;
  const { data, error } = await sb.auth.getUser(token);
  if (error || !data.user) return null;
  return { sb, userId: data.user.id, email: data.user.email ?? "" };
}

/** Tạo dòng profiles lần đầu đăng nhập (role reader, 0 xu); có rồi thì trả dòng cũ. */
export async function ensureProfile(
  sb: SupabaseClient,
  userId: string,
  email: string,
): Promise<ReaderProfile> {
  const { data: existing } = await sb
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .maybeSingle();
  if (existing) {
    if (!existing.email && email) {
      await sb.from("profiles").update({ email }).eq("id", userId);
      existing.email = email;
    }
    return mapProfile(existing);
  }
  const { data, error } = await sb
    .from("profiles")
    .insert({
      id: userId,
      email,
      display_name: email ? email.split("@")[0] : "Độc giả",
      role: "reader",
      balance_xu: 0,
    })
    .select("*")
    .single();
  if (error) throw new Error(`Không tạo được hồ sơ độc giả: ${error.message}`);
  return mapProfile(data);
}

export async function listUnlockedChapterIds(
  sb: SupabaseClient,
  userId: string,
): Promise<string[]> {
  const { data } = await sb
    .from("chapter_unlocks")
    .select("chapter_id")
    .eq("user_id", userId);
  return (data ?? []).map((r) => String(r.chapter_id));
}
