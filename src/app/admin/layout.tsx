"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useStore } from "@/lib/store";
import { fetchAdminData } from "@/lib/admin-api";
import type {
  Announcement, AppUser, Author, Category, Chapter, Comic, MailLog, Transaction,
} from "@/lib/types";

const MENU = [
  { href: "/admin", label: "📊 Dashboard" },
  { href: "/admin/pending", label: "✅ Duyệt truyện" },
  { href: "/admin/comics", label: "📚 Quản lý truyện" },
  { href: "/admin/chapters", label: "📖 Quản lý chương" },
  { href: "/admin/authors", label: "✍️ Tác giả" },
  { href: "/admin/categories", label: "🏷️ Thể loại" },
  { href: "/admin/users", label: "👥 Người dùng" },
  { href: "/admin/crawl", label: "🕷️ Tool cào truyện" },
  { href: "/admin/mail", label: "✉️ Gửi mail" },
  { href: "/admin/revenue", label: "💰 Doanh thu" },
  { href: "/admin/ai-settings", label: "🤖 Cài đặt AI" },
];

export default function AdminLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { state, setState } = useStore();
  const [adminError, setAdminError] = useState<string | null>(null);
  const [demoMode, setDemoMode] = useState(false);
  const loadedAdmin = useRef(false);

  // Vào khu admin: nạp dữ liệu thật từ /api/admin/data (service role) để
  // thấy truyện pending và số liệu đúng database. Lỗi (vd thiếu service
  // key) thì giữ dữ liệu local và hiện cảnh báo rõ, không giả vờ đã lưu.
  useEffect(() => {
    if (pathname === "/admin/login" || loadedAdmin.current) return;
    loadedAdmin.current = true;
    fetchAdminData()
      .then((d) => {
        setAdminError(null);
        setDemoMode(d.role === "demo");
        setState((s) => ({
          ...s,
          source: "supabase",
          comics: d.comics as Comic[],
          chapters: d.chapters as Chapter[],
          authors: d.authors as Author[],
          categories: d.categories as Category[],
          announcements: d.announcements as Announcement[],
          users: d.users as AppUser[],
          transactions: d.transactions as Transaction[],
          mailLogs: d.mailLogs as MailLog[],
          premium: (d.premium as typeof s.premium) ?? s.premium,
        }));
      })
      .catch((e) => {
        setAdminError(
          e instanceof Error ? e.message : "Không nạp được dữ liệu admin từ database",
        );
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  if (pathname === "/admin/login") return <>{children}</>;
  const pendingCount = state.comics.filter((c) => c.status === "pending").length;

  return (
    <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
      <aside className="h-fit rounded-2xl border border-purple-500/25 bg-[#17122b] p-3">
        <div className="px-2 pb-2">
          <div className="font-black">Khu quản trị</div>
          <div className="text-xs text-purple-200/50">
            {adminError
              ? "Chưa nối được database — đang xem dữ liệu local"
              : "Dữ liệu Supabase — thao tác ghi thẳng vào database"}
          </div>
        </div>
        <nav className="space-y-1">
          {MENU.map((m) => (
            <Link
              key={m.href}
              href={m.href}
              className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm ${
                pathname === m.href ? "bg-purple-600 font-semibold" : "hover:bg-purple-600/25"
              }`}
            >
              {m.label}
              {m.href === "/admin/pending" && pendingCount > 0 && (
                <span className="rounded-full bg-amber-400 px-2 text-xs font-bold text-black">
                  {pendingCount}
                </span>
              )}
            </Link>
          ))}
        </nav>
        <button
          className="mt-3 w-full rounded-lg bg-red-600/25 px-3 py-2 text-sm hover:bg-red-600/50"
          onClick={async () => {
            await fetch("/api/admin/login", { method: "DELETE" });
            router.push("/");
            router.refresh();
          }}
        >
          Đăng xuất admin
        </button>
      </aside>
      <section className="min-w-0">
        {demoMode && (
          <div className="mb-4 rounded-xl border border-amber-500/50 bg-amber-500/15 p-4 text-sm text-amber-200">
            <div className="font-bold">👀 Đang xem bằng tài khoản demo — chỉ xem</div>
            <p className="mt-1 text-amber-200/80">
              Bạn xem được toàn bộ khu quản trị; mọi thao tác sửa/xóa/gửi sẽ bị
              máy chủ chặn để không ảnh hưởng dữ liệu thật.
            </p>
          </div>
        )}
        {adminError && (
          <div className="mb-4 rounded-xl border border-red-500/50 bg-red-500/15 p-4 text-sm text-red-200">
            <div className="font-bold">⚠️ Khu admin chưa ghi được vào database</div>
            <p className="mt-1">{adminError}</p>
            <p className="mt-1 text-red-200/80">
              Dữ liệu đang hiển thị là bản local/seed; mọi thao tác sửa sẽ báo lỗi
              cho tới khi cấu hình xong.
            </p>
          </div>
        )}
        {children}
      </section>
    </div>
  );
}
