"use client";

import { useEffect, useState } from "react";
import { useStore } from "@/lib/store";
import { adminMutate } from "@/lib/admin-api";
import { AdminTitle, Panel, btnCls, btnDanger, btnGhost, inputCls } from "@/components/admin-ui";

export default function AdminRevenuePage() {
  const { state, setState, toast } = useStore();
  const done = state.transactions.filter((t) => t.status === "done");
  const gross = done.filter((t) => t.type === "unlock").reduce((a, t) => a + t.amount, 0);
  const topup = done.filter((t) => t.type === "topup").reduce((a, t) => a + t.amount, 0);
  const authorShare = Math.round(gross * 0.7);
  const platformShare = gross - authorShare;
  const pendingWithdraw = state.transactions.filter(
    (t) => t.type === "withdraw" && t.status === "pending",
  );
  const pendingTopup = state.transactions.filter(
    (t) => t.type === "topup" && t.status === "pending",
  );

  // Xác nhận hai bước ngay trên giao diện (không window.confirm).
  const [confirming, setConfirming] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const decide = async (id: string, approve: boolean, userName: string) => {
    try {
      await adminMutate(approve ? "revenue.withdrawApprove" : "revenue.withdrawReject", { id });
      setState((s) => ({
        ...s,
        transactions: s.transactions.map((t) =>
          t.id === id ? { ...t, status: approve ? ("done" as const) : ("rejected" as const) } : t,
        ),
      }));
      toast(approve ? `Đã duyệt rút tiền cho ${userName}` : `Đã từ chối rút tiền của ${userName}`);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Lỗi duyệt rút tiền", "error");
    }
  };

  const decideTopup = async (
    id: string, approve: boolean, userName: string, xu: number,
  ) => {
    setBusyId(id);
    try {
      const r = await adminMutate<{ creditedXu?: number; balanceXu?: number }>(
        approve ? "revenue.topupApprove" : "revenue.topupReject", { id },
      );
      setState((s) => ({
        ...s,
        transactions: s.transactions.map((t) =>
          t.id === id ? { ...t, status: approve ? ("done" as const) : ("rejected" as const) } : t,
        ),
      }));
      toast(
        approve
          ? `Đã duyệt nạp ${xu.toLocaleString("vi-VN")} xu cho ${userName}` +
            (r.balanceXu != null ? `, số dư mới ${r.balanceXu.toLocaleString("vi-VN")} xu` : "")
          : `Đã từ chối yêu cầu nạp xu của ${userName}`,
      );
    } catch (e) {
      toast(e instanceof Error ? e.message : "Lỗi duyệt nạp xu", "error");
    } finally {
      setBusyId(null);
      setConfirming(null);
    }
  };

  // Cấu hình Premium: giá mở khóa + ngân hàng nhận VietQR.
  const [priceXu, setPriceXu] = useState(10);
  const [bankBin, setBankBin] = useState("");
  const [bankAccount, setBankAccount] = useState("");
  const [bankHolder, setBankHolder] = useState("");
  const [savingCfg, setSavingCfg] = useState(false);

  useEffect(() => {
    if (!state.premium) return;
    setPriceXu(state.premium.priceXu);
    setBankBin(state.premium.bankBin);
    setBankAccount(state.premium.bankAccount);
    setBankHolder(state.premium.bankHolder);
  }, [state.premium]);

  const saveConfig = async () => {
    setSavingCfg(true);
    try {
      await adminMutate("settings.updatePremium", {
        priceXu, bankBin: bankBin.trim(),
        bankAccount: bankAccount.trim(), bankHolder: bankHolder.trim(),
      });
      setState((s) => ({
        ...s,
        premium: {
          priceXu,
          packages: s.premium?.packages ?? [],
          bankBin: bankBin.trim(),
          bankAccount: bankAccount.trim(),
          bankHolder: bankHolder.trim(),
        },
      }));
      toast("Đã lưu cấu hình Premium");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Lỗi lưu cấu hình Premium", "error");
    } finally {
      setSavingCfg(false);
    }
  };

  const typeLabel = { unlock: "Mở khóa chương", topup: "Nạp xu", withdraw: "Rút tiền" };
  const statusLabel = { done: "Hoàn tất", pending: "Chờ duyệt", rejected: "Đã từ chối" };

  return (
    <div className="space-y-5">
      <AdminTitle sub="Doanh thu mở khóa Premium, duyệt nạp xu VietQR, cấu hình giá xu + ngân hàng nhận tiền.">
        Doanh thu / Thanh toán
      </AdminTitle>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Doanh thu mở khóa", value: gross },
          { label: "Phần người đăng (70% — đề xuất)", value: authorShare },
          { label: "Phần nền tảng (30% — đề xuất)", value: platformShare },
          { label: "Tổng nạp xu (đã duyệt)", value: topup },
        ].map((s) => (
          <Panel key={s.label}>
            <div className="text-xl font-black text-purple-300">
              {s.value.toLocaleString("vi-VN")}đ
            </div>
            <div className="text-sm text-purple-200/60">{s.label}</div>
          </Panel>
        ))}
      </div>
      <p className="text-xs text-purple-200/50">
        Tỉ lệ chia 70/30 là đề xuất trong bản phác thảo, cần chốt trước khi vận hành thật.
        Nạp xu hiện duyệt tay: đối chiếu sao kê theo nội dung chuyển khoản NAPXU-… rồi bấm Duyệt.
      </p>

      <Panel>
        <h2 className="mb-1 font-bold">Cấu hình Premium</h2>
        <p className="mb-3 text-sm text-purple-200/60">
          Giá mở khóa một chương và tài khoản ngân hàng nhận chuyển khoản VietQR.
          Chưa nhập ngân hàng thì độc giả tạo yêu cầu nạp sẽ chưa thấy mã QR.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm">Giá mở khóa 1 chương (xu)
            <input type="number" min={1} className={`${inputCls} mt-1 w-full`}
              value={priceXu} onChange={(e) => setPriceXu(Number(e.target.value))} />
          </label>
          <label className="text-sm">Mã BIN ngân hàng (6 số, vd Vietcombank 970436)
            <input className={`${inputCls} mt-1 w-full`} placeholder="970436"
              value={bankBin} onChange={(e) => setBankBin(e.target.value)} />
          </label>
          <label className="text-sm">Số tài khoản nhận tiền
            <input className={`${inputCls} mt-1 w-full`} placeholder="Số tài khoản"
              value={bankAccount} onChange={(e) => setBankAccount(e.target.value)} />
          </label>
          <label className="text-sm">Chủ tài khoản (không dấu, như trên thẻ)
            <input className={`${inputCls} mt-1 w-full`} placeholder="NGUYEN VAN A"
              value={bankHolder} onChange={(e) => setBankHolder(e.target.value)} />
          </label>
        </div>
        <button className={`${btnCls} mt-3`} onClick={() => void saveConfig()} disabled={savingCfg}>
          {savingCfg ? "Đang lưu…" : "Lưu cấu hình Premium"}
        </button>
      </Panel>

      {pendingTopup.length > 0 && (
        <Panel>
          <h2 className="mb-3 font-bold">Yêu cầu nạp xu chờ duyệt ({pendingTopup.length})</h2>
          <ul className="space-y-2">
            {pendingTopup.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-3 text-sm">
                <span className="font-semibold">{t.userName}</span>
                <span>
                  {(t.amountXu ?? 0).toLocaleString("vi-VN")} xu · {t.amount.toLocaleString("vi-VN")}đ
                </span>
                {t.transferCode && (
                  <span className="rounded bg-black/50 px-2 py-0.5 font-mono text-xs">
                    {t.transferCode}
                  </span>
                )}
                <span className="text-purple-200/50">{t.createdAt}</span>
                <span className="ml-auto flex gap-1.5">
                  {confirming === t.id ? (
                    <>
                      <button
                        className={btnCls}
                        disabled={busyId === t.id}
                        onClick={() => void decideTopup(t.id, true, t.userName, t.amountXu ?? 0)}
                      >
                        {busyId === t.id ? "Đang cộng xu…" : "Chắc chắn duyệt, cộng xu"}
                      </button>
                      <button className={btnGhost} onClick={() => setConfirming(null)}>Hủy</button>
                    </>
                  ) : (
                    <>
                      <button className={btnCls} onClick={() => setConfirming(t.id)}>
                        Duyệt nạp
                      </button>
                      <button
                        className={btnDanger}
                        disabled={busyId === t.id}
                        onClick={() => void decideTopup(t.id, false, t.userName, t.amountXu ?? 0)}
                      >
                        Từ chối
                      </button>
                    </>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {pendingWithdraw.length > 0 && (
        <Panel>
          <h2 className="mb-3 font-bold">Yêu cầu rút tiền chờ duyệt ({pendingWithdraw.length})</h2>
          <ul className="space-y-2">
            {pendingWithdraw.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-3 text-sm">
                <span className="font-semibold">{t.userName}</span>
                <span>{t.amount.toLocaleString("vi-VN")}đ</span>
                <span className="text-purple-200/50">{t.createdAt}</span>
                <span className="ml-auto flex gap-1.5">
                  <button className={btnCls} onClick={() => decide(t.id, true, t.userName)}>
                    Duyệt rút
                  </button>
                  <button className={btnDanger} onClick={() => decide(t.id, false, t.userName)}>
                    Từ chối
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Panel>
        <h2 className="mb-3 font-bold">Tất cả giao dịch</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-purple-200/60">
              <tr>
                <th className="py-2 pr-3">Người dùng</th><th className="pr-3">Loại</th>
                <th className="pr-3">Truyện / mã CK</th><th className="pr-3">Số tiền</th>
                <th className="pr-3">Xu</th><th className="pr-3">Trạng thái</th><th>Ngày</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-purple-500/15">
              {state.transactions.map((t) => (
                <tr key={t.id}>
                  <td className="py-2.5 pr-3 font-semibold">{t.userName}</td>
                  <td className="pr-3">{typeLabel[t.type]}</td>
                  <td className="pr-3">{t.comicTitle !== "—" ? t.comicTitle : (t.transferCode ?? "—")}</td>
                  <td className="pr-3">{t.amount.toLocaleString("vi-VN")}đ</td>
                  <td className="pr-3">{t.amountXu ? t.amountXu.toLocaleString("vi-VN") : "—"}</td>
                  <td className="pr-3">{statusLabel[t.status]}</td>
                  <td>{t.createdAt}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
