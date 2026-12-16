"use client";

import Link from "next/link";
import { useStore } from "@/lib/store";
import { AdminTitle, Panel } from "@/components/admin-ui";
import Cover from "@/components/Cover";

export default function AdminDashboard() {
  const { state } = useStore();
  const published = state.comics.filter((c) => c.status === "ongoing" || c.status === "completed");
  const pending = state.comics.filter((c) => c.status === "pending");
  const revenue = state.transactions
    .filter((t) => t.status === "done" && t.type !== "withdraw")
    .reduce((a, t) => a + t.amount, 0);
  const week = [42, 58, 51, 73, 66, 89, 97]; // nghìn lượt đọc mẫu 7 ngày
  const max = Math.max(...week);

  const stats = [
    { label: "Truyện đã xuất bản", value: published.length },
    { label: "Tổng chương", value: state.chapters.length },
    { label: "Người dùng", value: state.users.length },
    { label: "Doanh thu (đã ghi nhận)", value: `${revenue.toLocaleString("vi-VN")}đ` },
  ];

  return (
    <div className="space-y-5">
      <AdminTitle sub="Tổng quan vận hành — số liệu từ dữ liệu hiện tại của app.">Dashboard</AdminTitle>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <Panel key={s.label}>
            <div className="text-2xl font-black text-purple-300">{s.value}</div>
            <div className="text-sm text-purple-200/60">{s.label}</div>
          </Panel>
        ))}
      </div>

      <Panel>
        <h2 className="mb-3 font-bold">Lượt đọc 7 ngày gần nhất (nghìn)</h2>
        <div className="flex h-36 items-end gap-3">
          {week.map((v, i) => (
            <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
              <span className="text-xs text-purple-200/60">{v}k</span>
              <div
                className="w-full rounded-t bg-gradient-to-t from-purple-800 to-purple-400"
                style={{ height: `${(v / max) * 100}%` }}
              />
              <span className="text-xs text-purple-200/50">T{["2", "3", "4", "5", "6", "7", "CN"][i]}</span>
            </div>
          ))}
        </div>
      </Panel>

      <Panel>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-bold">Truyện chờ duyệt ({pending.length})</h2>
          <Link href="/admin/pending" className="text-sm text-purple-300 hover:underline">
            Vào hàng chờ duyệt →
          </Link>
        </div>
        {pending.length === 0 ? (
          <p className="text-sm text-purple-200/60">Không có truyện nào đang chờ.</p>
        ) : (
          <ul className="space-y-2">
            {pending.map((c) => (
              <li key={c.id} className="flex items-center gap-3">
                <span className="w-10 shrink-0"><Cover title={c.title} hue={c.hue} coverUrl={c.coverUrl} /></span>
                <span>
                  <span className="block font-semibold">{c.title}</span>
                  <span className="text-xs text-purple-200/50">
                    Gửi bởi {c.submittedBy ?? "—"} · {c.updatedAt}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
