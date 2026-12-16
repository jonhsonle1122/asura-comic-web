import { NextResponse } from "next/server";
import { getServiceClient } from "@/lib/supabase-admin";
import {
  DEFAULT_PREMIUM_PRICE_XU, DEFAULT_TOPUP_PACKAGES, getPremiumConfig,
} from "@/lib/premium";

export const dynamic = "force-dynamic";

/**
 * GET /api/premium-config — giá mở khóa + gói nạp công khai cho reader/wallet.
 * Chưa nối Supabase thì trả giá/gói mặc định để giao diện vẫn hiện đúng.
 */
export async function GET() {
  const sb = getServiceClient();
  if (!sb) {
    return NextResponse.json({
      ok: true,
      priceXu: DEFAULT_PREMIUM_PRICE_XU,
      packages: DEFAULT_TOPUP_PACKAGES,
      bankConfigured: false,
    });
  }
  try {
    const cfg = await getPremiumConfig(sb);
    return NextResponse.json({
      ok: true,
      priceXu: cfg.priceXu,
      packages: cfg.packages,
      bankConfigured: Boolean(cfg.bank),
    });
  } catch {
    return NextResponse.json({
      ok: true,
      priceXu: DEFAULT_PREMIUM_PRICE_XU,
      packages: DEFAULT_TOPUP_PACKAGES,
      bankConfigured: false,
    });
  }
}
