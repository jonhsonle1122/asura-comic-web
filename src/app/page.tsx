"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import ComicCard from "@/components/ComicCard";
import Cover from "@/components/Cover";

export default function HomePage() {
  const { state } = useStore();
  const [tab, setTab] = useState<"week" | "month" | "all">("week");

  const published = useMemo(
    () => state.comics.filter((c) => c.status === "ongoing" || c.status === "completed"),
    [state.comics],
  );
  const trending = [...published].sort((a, b) => b.views - a.views).slice(0, 6);
  const latest = [...published].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 12);
  const popular = [...published]
    .sort((a, b) => (tab === "all" ? b.views - a.views : b.rating * b.ratingCount - a.rating * a.ratingCount))
    .slice(0, 5);
  // "Gợi ý cho bạn": theo thể loại của truyện đã đọc/bookmark (local),
  // chưa có lịch sử thì truyện rating cao. Không cần đăng nhập.
  const suggested = useMemo(() => {
    const seenIds = new Set([
      ...Object.keys(state.history),
      ...state.bookmarks,
    ]);
    const catWeight = new Map<string, number>();
    for (const c of published) {
      if (!seenIds.has(c.id)) continue;
      for (const catId of c.categoryIds) {
        catWeight.set(catId, (catWeight.get(catId) ?? 0) + 1);
      }
    }
    const pool = published.filter((c) => !seenIds.has(c.id));
    if (catWeight.size === 0) {
      return {
        personalized: false,
        list: [...pool].sort((a, b) => b.rating - a.rating || b.views - a.views).slice(0, 6),
      };
    }
    const scored = pool.map((c) => ({
      comic: c,
      score:
        c.categoryIds.reduce((sum, id) => sum + (catWeight.get(id) ?? 0), 0) * 2 +
        c.rating / 10 +
        Math.log10(c.views + 1) / 10,
    }));
    return {
      personalized: true,
      list: scored.sort((a, b) => b.score - a.score).slice(0, 6).map((x) => x.comic),
    };
  }, [published, state.history, state.bookmarks]);

  const continueReading = Object.entries(state.history)
    .map(([comicId, chapter]) => ({ comic: published.find((c) => c.id === comicId), chapter }))
    .filter((x) => x.comic);

  // Đang chờ dữ liệu thật từ Supabase: skeleton, không hiện truyện mẫu.
  if (state.source === "seed") {
    return (
      <div className="space-y-10" aria-busy="true">
        <section className="rounded-2xl bg-gradient-to-r from-purple-800 via-purple-700 to-indigo-800 p-6">
          <h1 className="text-2xl font-black">Đọc truyện tranh mỗi ngày</h1>
          <p className="mt-1 text-purple-100/80">Đang tải truyện…</p>
          <div className="mt-5 flex gap-3 overflow-hidden pb-1">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="aspect-[3/4] w-28 shrink-0 animate-pulse rounded-xl bg-purple-300/20" />
            ))}
          </div>
        </section>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className="space-y-2">
              <div className="aspect-[3/4] animate-pulse rounded-xl bg-purple-300/15" />
              <div className="h-4 animate-pulse rounded bg-purple-300/15" />
              <div className="h-3 w-2/3 animate-pulse rounded bg-purple-300/10" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-10">
      <section className="rounded-2xl bg-gradient-to-r from-purple-800 via-purple-700 to-indigo-800 p-6">
        <h1 className="text-2xl font-black">Đọc truyện tranh mỗi ngày</h1>
        <p className="mt-1 text-purple-100/80">
          {published.length} truyện đang phát hành · cập nhật chương mới 19:00 hằng ngày
        </p>
        <div className="no-scrollbar mt-5 flex gap-3 overflow-x-auto pb-1">
          {trending.map((c) => (
            <Link key={c.id} href={`/comic/${c.slug}`} className="w-28 shrink-0">
              <Cover title={c.title} hue={c.hue} coverUrl={c.coverUrl} />
            </Link>
          ))}
        </div>
      </section>

      {continueReading.length > 0 && (
        <section>
          <h2 className="mb-3 text-xl font-bold">Đọc tiếp</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {continueReading.map(({ comic, chapter }) => (
              <Link
                key={comic!.id}
                href={`/read/${comic!.slug}/${chapter}`}
                className="flex items-center gap-3 rounded-xl border border-purple-500/25 bg-[#17122b] p-3 hover:border-purple-400"
              >
                <div className="w-12 shrink-0"><Cover title={comic!.title} hue={comic!.hue} coverUrl={comic!.coverUrl} /></div>
                <div>
                  <div className="font-semibold">{comic!.title}</div>
                  <div className="text-sm text-purple-300">Đọc tiếp chương {chapter} →</div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {suggested.list.length > 0 && (
        <section>
          <h2 className="mb-3 text-xl font-bold">
            ✨ Gợi ý cho bạn
            <span className="ml-2 text-sm font-normal text-purple-200/50">
              {suggested.personalized
                ? "theo thể loại bạn hay đọc"
                : "truyện được đánh giá cao"}
            </span>
          </h2>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {suggested.list.map((c) => <ComicCard key={c.id} comic={c} />)}
          </div>
        </section>
      )}

      <section>
        <h2 className="mb-3 text-xl font-bold">🔥 Trending Today</h2>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {trending.map((c) => <ComicCard key={c.id} comic={c} />)}
        </div>
      </section>

      <div className="grid gap-8 lg:grid-cols-[1fr_300px]">
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xl font-bold">Latest Updates</h2>
            <Link href="/comics" className="text-sm text-purple-300 hover:underline">Xem tất cả →</Link>
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
            {latest.map((c) => <ComicCard key={c.id} comic={c} />)}
          </div>
        </section>

        <aside className="rounded-2xl border border-purple-500/25 bg-[#17122b] p-4">
          <h2 className="font-bold">Popular</h2>
          <div className="mt-2 flex gap-1">
            {([["week", "Tuần"], ["month", "Tháng"], ["all", "Toàn thời gian"]] as const).map(([k, label]) => (
              <button
                key={k}
                onClick={() => setTab(k)}
                className={`rounded-lg px-2.5 py-1 text-xs ${tab === k ? "bg-purple-600" : "bg-purple-600/20"}`}
              >
                {label}
              </button>
            ))}
          </div>
          <ol className="mt-3 space-y-3">
            {popular.map((c, i) => (
              <li key={c.id}>
                <Link href={`/comic/${c.slug}`} className="flex items-center gap-3 hover:text-purple-300">
                  <span className="w-5 text-center font-black text-purple-400">{i + 1}</span>
                  <span className="w-10 shrink-0"><Cover title={c.title} hue={c.hue} coverUrl={c.coverUrl} /></span>
                  <span>
                    <span className="block text-sm font-semibold leading-snug">{c.title}</span>
                    <span className="text-xs text-amber-300">★ {c.rating.toFixed(1)}</span>
                    <span className="text-xs text-purple-200/50"> · {c.views.toLocaleString("vi-VN")} lượt đọc</span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
          <h3 className="mt-6 font-bold">Thông báo mới</h3>
          <ul className="mt-2 space-y-2 text-sm">
            {state.announcements.slice(0, 3).map((a) => (
              <li key={a.id}>
                <Link href="/announcements" className="text-purple-200/80 hover:text-purple-300">
                  • {a.title}
                </Link>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </div>
  );
}
