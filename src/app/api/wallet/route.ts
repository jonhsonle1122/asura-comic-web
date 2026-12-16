import { NextResponse } from "next/server";
import { authReader, ensureProfile, getPremiumConfig } from "@/lib/premium";

export const dynamic = "force-dynamic";

const mapPayment = (r: Record<string, unknown>) => ({
  id: String(r.id),
  type: String(r.type),
  status: String(r.status),
  amountVnd: Number(r.amount_vnd ?? 0),
  amountXu: Number(r.amount_xu ?? 0),
  comicTitle: String(r.comic_title ?? ""),
  transferCode: String(r.gateway_ref ?? ""),
  createdAt: String(r.created_at ?? "").slice(0, 10),
});

/** GET /api/wallet — số dư, lịch sử giao dịch của mình, gói nạp, ngân hàng VietQR. */
export async function GET(req: Request) {
  const auth = await authReader(req);
  if (!auth) {
    return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  }
  try {
    const profile = await ensureProfile(auth.sb, auth.userId, auth.email);
    const [cfg, payments] = await Promise.all([
      getPremiumConfig(auth.sb),
      auth.sb
        .from("payments")
        .select("*")
        .eq("user_id", auth.userId)
        .order("created_at", { ascending: false })
        .limit(100),
    ]);
    return NextResponse.json({
      ok: true,
      profile,
      priceXu: cfg.priceXu,
      packages: cfg.packages,
      bank: cfg.bank,
      payments: (payments.data ?? []).map(mapPayment),
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Lỗi lấy ví xu" },
      { status: 500 },
    );
  }
}

/**
 * POST /api/wallet {amountVnd} — tạo yêu cầu nạp xu (payments topup pending)
 * với mã nội dung chuyển khoản duy nhất NAPXU-{mã ngắn} lưu ở gateway_ref
 * (unique, chống trùng). Admin duyệt tay trong trang Doanh thu mới cộng xu.
 */
export async function POST(req: Request) {
  const auth = await authReader(req);
  if (!auth) {
    return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  }
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const amountVnd = Number(body.amountVnd);
  try {
    const profile = await ensureProfile(auth.sb, auth.userId, auth.email);
    if (profile.locked) {
      return NextResponse.json({ error: "Tài khoản đang bị khóa" }, { status: 403 });
    }
    const cfg = await getPremiumConfig(auth.sb);
    const pkg = cfg.packages.find((p) => p.amountVnd === amountVnd);
    if (!pkg) {
      return NextResponse.json({ error: "Gói nạp không hợp lệ" }, { status: 400 });
    }
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = `NAPXU-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
      const { data, error } = await auth.sb
        .from("payments")
        .insert({
          user_id: auth.userId,
          user_name: profile.displayName || profile.email,
          amount_vnd: pkg.amountVnd,
          amount_xu: pkg.xu,
          type: "topup",
          status: "pending",
          gateway_ref: code,
        })
        .select("*")
        .single();
      if (!error && data) {
        return NextResponse.json({
          ok: true,
          payment: mapPayment(data),
          bank: cfg.bank,
          package: pkg,
        });
      }
      if (error && !/duplicate|unique/i.test(error.message)) {
        throw new Error(error.message);
      }
    }
    return NextResponse.json(
      { error: "Không tạo được mã chuyển khoản, thử lại sau" },
      { status: 500 },
    );
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Lỗi tạo yêu cầu nạp xu" },
      { status: 500 },
    );
  }
}
