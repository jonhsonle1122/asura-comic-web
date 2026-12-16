"use client";

import { useStore } from "@/lib/store";
import { adminMutate } from "@/lib/admin-api";
import { AdminTitle, Panel, btnCls, btnDanger } from "@/components/admin-ui";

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

  const typeLabel = { unlock: "Mở khóa chương", topup: "Nạp tiền", withdraw: "Rút tiền" };
  const statusLabel = { done: "Hoàn tất", pending: "Chờ duyệt", rejected: "Đã từ chối" };

  return (
    <div className="space-y-5">
      <AdminTitle sub="Doanh thu mở khóa Premium, nạp tiền và duyệt rút tiền cho người đăng truyện.">
        Doanh thu / Thanh toán
      </AdminTitle>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Doanh thu mở khóa", value: gross },
          { label: "Phần người đăng (70% — đề xuất)", value: authorShare },
          { label: "Phần nền tảng (30% — đề xuất)", value: platformShare },
          { label: "Tổng nạp tiền", value: topup },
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
        Bản thật: thanh toán qua cổng có webhook xác nhận, chống cộng tiền trùng theo mã giao dịch.
      </p>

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
                <th className="pr-3">Truyện</th><th className="pr-3">Số tiền</th>
                <th className="pr-3">Trạng thái</th><th>Ngày</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-purple-500/15">
              {state.transactions.map((t) => (
                <tr key={t.id}>
                  <td className="py-2.5 pr-3 font-semibold">{t.userName}</td>
                  <td className="pr-3">{typeLabel[t.type]}</td>
                  <td className="pr-3">{t.comicTitle}</td>
                  <td className="pr-3">{t.amount.toLocaleString("vi-VN")}đ</td>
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
