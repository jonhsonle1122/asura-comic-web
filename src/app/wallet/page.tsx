"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { authApi, useAuth } from "@/lib/auth";
import { useStore } from "@/lib/store";

interface WalletPayment {
  id: string;
  type: string;
  status: string;
  amountVnd: number;
  amountXu: number;
  comicTitle: string;
  transferCode: string;
  createdAt: string;
}

interface WalletData {
  profile: { displayName: string; email: string; balanceXu: number };
  priceXu: number;
  packages: { amountVnd: number; xu: number }[];
  bank: { bin: string; account: string; holder: string } | null;
  payments: WalletPayment[];
}

const typeLabel: Record<string, string> = {
  topup: "Nạp xu",
  unlock: "Mở khóa chương",
  withdraw: "Rút tiền",
};
const statusLabel: Record<string, string> = {
  done: "Hoàn tất",
  pending: "Chờ admin duyệt",
  rejected: "Đã từ chối",
};

export default function WalletPage() {
  const { ready, profile, accessToken, refreshMe } = useAuth();
  const { toast } = useStore();
  const [data, setData] = useState<WalletData | null>(null);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState<number | null>(null);
  const [pendingOrder, setPendingOrder] = useState<{
    payment: WalletPayment;
    bank: WalletData["bank"];
  } | null>(null);

  const load = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    try {
      setData(await authApi<WalletData>("/api/wallet", accessToken));
    } catch (e) {
      toast(e instanceof Error ? e.message : "Lỗi tải ví xu", "error");
    } finally {
      setLoading(false);
    }
  }, [accessToken, toast]);

  useEffect(() => { void load(); }, [load]);

  const topup = async (amountVnd: number) => {
    if (!accessToken) return;
    setCreating(amountVnd);
    try {
      const r = await authApi<{
        payment: WalletPayment;
        bank: WalletData["bank"];
      }>("/api/wallet", accessToken, {
        method: "POST",
        body: JSON.stringify({ amountVnd }),
      });
      setPendingOrder({ payment: r.payment, bank: r.bank });
      toast("Đã tạo yêu cầu nạp xu, chuyển khoản theo mã QR bên dưới");
      await load();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Lỗi tạo yêu cầu nạp xu", "error");
    } finally {
      setCreating(null);
    }
  };

  if (!ready) return <p className="py-16 text-center text-purple-200/70">Đang tải ví xu…</p>;
  if (!profile) {
    return (
      <div className="mx-auto max-w-md py-16 text-center">
        <div className="text-5xl">🪙</div>
        <h1 className="mt-4 text-2xl font-black">Ví xu</h1>
        <p className="mt-2 text-purple-200/70">
          Đăng nhập để xem số dư, nạp xu và mở khóa chương Premium.
        </p>
        <Link
          href="/login"
          className="mt-5 inline-block rounded-lg bg-purple-600 px-6 py-3 font-semibold hover:bg-purple-500"
        >
          Đăng nhập
        </Link>
      </div>
    );
  }

  const bank = pendingOrder?.bank ?? data?.bank ?? null;
  const order = pendingOrder?.payment;
  const qrUrl =
    order && bank
      ? `https://img.vietqr.io/image/${bank.bin}-${bank.account}-compact2.png` +
        `?amount=${order.amountVnd}&addInfo=${encodeURIComponent(order.transferCode)}` +
        (bank.holder ? `&accountName=${encodeURIComponent(bank.holder)}` : "")
      : null;

  return (
    <div className="mx-auto max-w-3xl space-y-5 py-4">
      <div className="rounded-2xl border border-amber-400/30 bg-[#17122b] p-5">
        <div className="text-sm text-purple-200/60">
          Số dư của {profile.displayName || profile.email}
        </div>
        <div className="mt-1 text-4xl font-black text-amber-300">
          🪙 {(data?.profile.balanceXu ?? profile.balanceXu).toLocaleString("vi-VN")} xu
        </div>
        <p className="mt-2 text-sm text-purple-200/60">
          Mở khóa một chương Premium tốn {data?.priceXu ?? 10} xu, mở rồi đọc vĩnh viễn.
        </p>
        <button
          className="mt-3 rounded-lg border border-purple-400/40 px-3 py-1.5 text-sm hover:bg-purple-600/25"
          onClick={() => { void load(); void refreshMe(); }}
        >
          ↻ Cập nhật số dư
        </button>
      </div>

      <div className="rounded-2xl border border-purple-500/25 bg-[#17122b] p-5">
        <h2 className="font-bold">Nạp xu qua chuyển khoản VietQR</h2>
        <p className="mt-1 text-sm text-purple-200/60">
          Chọn gói, quét QR chuyển khoản đúng nội dung, admin duyệt là xu vào ví.
          Giá gói là đề xuất hiện tại, admin có thể chỉnh sau.
        </p>
        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {(data?.packages ?? []).map((p) => (
            <button
              key={p.amountVnd}
              className="rounded-xl border border-purple-500/30 bg-black/30 p-4 text-left hover:border-amber-400/60 disabled:opacity-60"
              disabled={creating !== null}
              onClick={() => void topup(p.amountVnd)}
            >
              <div className="text-xl font-black text-amber-300">
                {p.xu.toLocaleString("vi-VN")} xu
              </div>
              <div className="text-sm text-purple-200/70">
                {p.amountVnd.toLocaleString("vi-VN")}đ
              </div>
              <div className="mt-2 text-xs text-purple-300">
                {creating === p.amountVnd ? "Đang tạo mã…" : "Nạp gói này →"}
              </div>
            </button>
          ))}
        </div>
        {loading && <p className="mt-3 text-sm text-purple-200/60">Đang tải gói nạp…</p>}

        {order && (
          <div className="mt-5 rounded-xl border border-amber-400/40 bg-amber-400/10 p-4">
            <div className="font-bold">
              Yêu cầu nạp {order.amountXu.toLocaleString("vi-VN")} xu —{" "}
              {order.amountVnd.toLocaleString("vi-VN")}đ
            </div>
            {qrUrl ? (
              <div className="mt-3 flex flex-wrap items-start gap-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={qrUrl} alt="Mã QR chuyển khoản VietQR" className="w-56 rounded-lg bg-white p-2" />
                <div className="text-sm leading-7">
                  <div>Ngân hàng (BIN): <b>{bank!.bin}</b></div>
                  <div>Số tài khoản: <b>{bank!.account}</b></div>
                  {bank!.holder && <div>Chủ tài khoản: <b>{bank!.holder}</b></div>}
                  <div>Số tiền: <b>{order.amountVnd.toLocaleString("vi-VN")}đ</b></div>
                  <div>
                    Nội dung chuyển khoản:{" "}
                    <b className="rounded bg-black/50 px-2 py-0.5 font-mono">{order.transferCode}</b>{" "}
                    <button
                      className="text-purple-300 underline"
                      onClick={() => {
                        void navigator.clipboard?.writeText(order.transferCode);
                        toast("Đã copy nội dung chuyển khoản");
                      }}
                    >
                      Copy
                    </button>
                  </div>
                  <p className="mt-2 text-purple-200/70">
                    Chuyển xong chờ admin duyệt, xu sẽ vào ví. Ghi đúng nội dung để đối soát nhanh.
                  </p>
                </div>
              </div>
            ) : (
              <p className="mt-2 text-sm text-amber-200">
                Admin chưa cấu hình ngân hàng nhận tiền (Admin → Doanh thu → Cấu hình
                Premium) nên chưa hiện mã QR được. Yêu cầu nạp đã ghi với mã{" "}
                <b className="font-mono">{order.transferCode}</b>, liên hệ admin để chuyển khoản.
              </p>
            )}
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-purple-500/25 bg-[#17122b] p-5">
        <h2 className="mb-3 font-bold">Lịch sử giao dịch</h2>
        {(data?.payments ?? []).length === 0 ? (
          <p className="text-sm text-purple-200/60">Chưa có giao dịch nào.</p>
        ) : (
          <ul className="divide-y divide-purple-500/15">
            {data!.payments.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-2 py-2.5 text-sm">
                <span className="font-semibold">{typeLabel[p.type] ?? p.type}</span>
                {p.comicTitle && <span className="text-purple-200/70">{p.comicTitle}</span>}
                {p.transferCode && (
                  <span className="font-mono text-xs text-purple-300/70">{p.transferCode}</span>
                )}
                <span className="ml-auto">
                  {p.amountXu > 0 && (
                    <b className={p.type === "topup" ? "text-emerald-300" : "text-amber-300"}>
                      {p.type === "topup" ? "+" : "−"}{p.amountXu.toLocaleString("vi-VN")} xu
                    </b>
                  )}{" "}
                  <span className="text-purple-200/60">
                    ({p.amountVnd.toLocaleString("vi-VN")}đ)
                  </span>
                </span>
                <span className="text-purple-200/50">
                  {statusLabel[p.status] ?? p.status} · {p.createdAt}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
