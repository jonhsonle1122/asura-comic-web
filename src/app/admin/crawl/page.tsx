"use client";

import { useRef, useState } from "react";
import { uid, useStore } from "@/lib/store";
import { AdminTitle, Panel, btnCls, inputCls } from "@/components/admin-ui";
import type { Chapter } from "@/lib/types";

const SOURCES = [
  { id: "src-otruyen", name: "Nguồn mẫu A (API truyện tranh)" },
  { id: "src-rss", name: "Nguồn mẫu B (RSS chương mới)" },
  { id: "src-manual", name: "Nguồn mẫu C (trang danh sách HTML)" },
];

export default function AdminCrawlPage() {
  const { state, setState, toast } = useStore();
  const [source, setSource] = useState(SOURCES[0].id);
  const [comicId, setComicId] = useState(state.comics[0]?.id ?? "");
  const [log, setLog] = useState<string[]>([]);
  const [running, setRunning] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const run = () => {
    const comic = state.comics.find((c) => c.id === comicId);
    if (!comic || running) return;
    const existing = state.chapters.filter((c) => c.comicId === comic.id);
    const latest = existing.reduce((m, c) => Math.max(m, c.number), 0);
    const sourceName = SOURCES.find((s) => s.id === source)?.name;
    const lines = [
      `[${new Date().toLocaleTimeString("vi-VN")}] Bắt đầu job cào từ ${sourceName}`,
      `Truyện đích: “${comic.title}” — chương mới nhất hiện có: ${latest}`,
      `Đang tải danh sách chương từ nguồn…`,
      `Phát hiện chương ${latest + 1}, ${latest + 2} mới; chương ${latest} đã tồn tại → bỏ qua (chống trùng theo URL nguồn + số chương)`,
      `Đang tải ảnh chương ${latest + 1} (7 trang)… OK`,
      `Đang tải ảnh chương ${latest + 2} (7 trang)… OK`,
      `Ghi vào hàng chờ duyệt nội bộ… xong`,
      `✅ Hoàn tất: thêm 2 chương mới, bỏ qua 1 chương trùng, 0 lỗi`,
    ];
    setLog([]);
    setRunning(true);
    let i = 0;
    timer.current = setInterval(() => {
      setLog((l) => [...l, lines[i]]);
      i++;
      if (i >= lines.length) {
        if (timer.current) clearInterval(timer.current);
        setRunning(false);
        const today = new Date().toISOString().slice(0, 10);
        const newChapters: Chapter[] = [latest + 1, latest + 2].map((n) => ({
          id: uid("ch"), comicId: comic.id, number: n, title: `Chương ${n}`,
          isPremium: true, views: 0, createdAt: today, pageCount: 7,
        }));
        setState((s) => ({
          ...s,
          chapters: [...s.chapters, ...newChapters],
          comics: s.comics.map((c) => (c.id === comic.id ? { ...c, updatedAt: today } : c)),
        }));
        toast(`Đã cào thêm 2 chương cho “${comic.title}”`);
      }
    }, 450);
  };

  return (
    <div className="space-y-5">
      <AdminTitle sub="Mô phỏng tool cào truyện: chạy job, xem log, chương mới được thêm thật vào truyện đã chọn.">
        Tool cào truyện
      </AdminTitle>
      <Panel>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm">Nguồn cào
            <select className={`${inputCls} mt-1 w-full`} value={source}
              onChange={(e) => setSource(e.target.value)}>
              {SOURCES.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
          <label className="text-sm">Truyện đích
            <select className={`${inputCls} mt-1 w-full`} value={comicId}
              onChange={(e) => setComicId(e.target.value)}>
              {state.comics
                .filter((c) => c.status === "ongoing" || c.status === "completed")
                .map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
          </label>
        </div>
        <button className={`${btnCls} mt-4`} onClick={run} disabled={running}>
          {running ? "Đang cào…" : "▶ Chạy cào ngay"}
        </button>
        <p className="mt-2 text-xs text-purple-200/50">
          Bản thật: job chạy nền theo lịch (cron/queue), tải ảnh về Supabase Storage,
          chống trùng theo URL nguồn + số chương, chương cào về qua duyệt trước khi công khai.
          Chỉ cào nội dung có quyền sử dụng — xem mục rủi ro bản quyền trong bản phác thảo.
        </p>
      </Panel>
      <Panel>
        <h2 className="mb-2 font-bold">Log chạy job</h2>
        {log.length === 0 ? (
          <p className="text-sm text-purple-200/60">Chưa chạy job nào trong phiên này.</p>
        ) : (
          <pre className="whitespace-pre-wrap rounded-lg bg-black/50 p-4 font-mono text-sm text-emerald-300">
            {log.join("\n")}
          </pre>
        )}
      </Panel>
    </div>
  );
}
