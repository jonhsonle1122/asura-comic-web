"use client";

import Link from "next/link";
import { use, useEffect, useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import { publicApi } from "@/lib/admin-api";
import Cover from "@/components/Cover";
import ComicCard from "@/components/ComicCard";
import { rankSimilar, type ScoredComic, type SearchableComic } from "@/lib/search-core";

export default function ComicDetailPage({
  params,
}: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const { state, setState, toast } = useStore();
  const [hover, setHover] = useState(0);
  const [chapterQuery, setChapterQuery] = useState("");
  const [desc, setDesc] = useState(true);
  const [similar, setSimilar] = useState<ScoredComic[]>([]);
  const [similarMode, setSimilarMode] = useState<"semantic" | "category">("category");

  const comic = state.comics.find((c) => c.slug === slug);
  const chapters = useMemo(() => {
    if (!comic) return [];
    let list = state.chapters.filter((c) => c.comicId === comic.id);
    if (chapterQuery.trim()) {
      list = list.filter((c) => String(c.number).includes(chapterQuery.trim()));
    }
    return [...list].sort((a, b) => (desc ? b.number - a.number : a.number - b.number));
  }, [state.chapters, comic, chapterQuery, desc]);

  // "Có thể bạn cũng thích": server tính theo embedding AI nếu có,
  // không thì thể loại chung; API lỗi → tính ngay trên dữ liệu đã nạp.
  const comicId = comic?.id;
  useEffect(() => {
    if (!comicId) return;
    let cancelled = false;
    (async () => {
      try {
        const r = await publicApi<{ mode: string; results: ScoredComic[] }>(
          `/api/recommend?comicId=${encodeURIComponent(comicId)}&limit=6`,
        );
        if (cancelled) return;
        setSimilar(r.results ?? []);
        setSimilarMode(r.mode === "semantic" ? "semantic" : "category");
      } catch {
        if (cancelled) return;
        const items: SearchableComic[] = state.comics
          .filter((c) => c.status === "ongoing" || c.status === "completed")
          .map((c) => ({
            comic: c,
            authorName: state.authors.find((a) => a.id === c.authorId)?.name ?? "",
            categoryNames: state.categories
              .filter((x) => c.categoryIds.includes(x.id))
              .map((x) => x.name),
          }));
        const target = items.find((i) => i.comic.id === comicId);
        if (target) {
          const { results, mode } = rankSimilar(target, items, 6);
          setSimilar(results);
          setSimilarMode(mode);
        }
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [comicId]);

  if (!comic || (comic.status !== "ongoing" && comic.status !== "completed")) {
    // Dữ liệu Supabase chưa về (còn seed) thì đây là trạng thái chờ,
    // không phải truyện không tồn tại — truyện cào thật chỉ có ở Supabase.
    if (!comic && state.source === "seed") {
      return <p className="py-16 text-center text-purple-200/70">Đang tải truyện…</p>;
    }
    return <p className="py-16 text-center text-purple-200/70">Không tìm thấy truyện.</p>;
  }

  const author = state.authors.find((a) => a.id === comic.authorId);
  const cats = state.categories.filter((c) => comic.categoryIds.includes(c.id));
  const bookmarked = state.bookmarks.includes(comic.id);
  const myRating = state.myRatings[comic.id] ?? 0;
  const lastRead = state.history[comic.id];

  const rate = async (stars: number) => {
    const prev = myRating;
    const next = prev === stars ? 0 : stars;
    // Chưa nối Supabase (chạy local seed): chấm local như cũ.
    if (state.source === "unavailable") {
      setState((s) => {
        const count = s.comics.find((c) => c.id === comic.id)!.ratingCount;
        const avg = s.comics.find((c) => c.id === comic.id)!.rating;
        let newCount = count;
        let newAvg = avg;
        if (prev === 0 && next > 0) {
          newAvg = (avg * count + next * 2) / (count + 1);
          newCount = count + 1;
        } else if (prev > 0 && next === 0) {
          newAvg = count > 1 ? (avg * count - prev * 2) / (count - 1) : avg;
          newCount = Math.max(count - 1, 0);
        } else if (prev > 0 && next > 0) {
          newAvg = (avg * count - prev * 2 + next * 2) / count;
        }
        return {
          ...s,
          myRatings: { ...s.myRatings, [comic.id]: next },
          comics: s.comics.map((c) =>
            c.id === comic.id
              ? { ...c, rating: Math.round(newAvg * 10) / 10, ratingCount: newCount }
              : c,
          ),
        };
      });
      toast(next ? `Bạn đã chấm ${next} sao` : "Đã hủy đánh giá");
      return;
    }
    // Có Supabase: ghi thật qua API, chờ kết quả mới cập nhật giao diện.
    try {
      const r = await publicApi<{ rating: number; ratingCount: number }>("/api/ratings", {
        method: "POST",
        body: JSON.stringify({ comicId: comic.id, stars: next, prevStars: prev }),
      });
      setState((s) => ({
        ...s,
        myRatings: { ...s.myRatings, [comic.id]: next },
        comics: s.comics.map((c) =>
          c.id === comic.id ? { ...c, rating: r.rating, ratingCount: r.ratingCount } : c,
        ),
      }));
      toast(next ? `Bạn đã chấm ${next} sao` : "Đã hủy đánh giá");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Lỗi lưu đánh giá", "error");
    }
  };

  return (
    <div className="grid gap-8 md:grid-cols-[240px_1fr]">
      <div>
        <Cover title={comic.title} hue={comic.hue} coverUrl={comic.coverUrl} />
        <button
          className={`mt-3 w-full rounded-lg py-2.5 font-semibold ${
            bookmarked ? "bg-purple-800" : "bg-purple-600 hover:bg-purple-500"
          }`}
          onClick={() => {
            setState((s) => ({
              ...s,
              bookmarks: bookmarked
                ? s.bookmarks.filter((id) => id !== comic.id)
                : [...s.bookmarks, comic.id],
            }));
            toast(bookmarked ? "Đã gỡ bookmark" : "Đã thêm vào Bookmarks");
          }}
        >
          {bookmarked ? "✓ Đã bookmark" : "🔖 Bookmark"}
        </button>
        <Link
          href={`/read/${comic.slug}/${lastRead ?? 1}`}
          className="mt-2 block rounded-lg bg-amber-500 py-2.5 text-center font-semibold text-black hover:bg-amber-400"
        >
          {lastRead ? `Đọc tiếp chương ${lastRead}` : "Đọc từ chương 1"}
        </Link>
      </div>

      <div>
        <h1 className="text-3xl font-black">{comic.title}</h1>
        <p className="mt-1 text-sm text-purple-200/70">
          Tác giả: <span className="text-purple-200">{author?.name ?? "Chưa rõ"}</span> ·
          Trạng thái: {comic.status === "completed" ? "Hoàn thành" : "Đang ra"} ·
          {comic.views.toLocaleString("vi-VN")} lượt đọc
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {cats.map((c) => (
            <Link
              key={c.id}
              href={`/browse?genre=${c.slug}`}
              className="rounded-full bg-purple-600/30 px-3 py-1 text-xs hover:bg-purple-600/60"
            >
              {c.name}
            </Link>
          ))}
        </div>
        <p className="mt-4 leading-relaxed text-purple-100/85">{comic.synopsis}</p>

        <div className="mt-5 flex flex-wrap items-center gap-3 rounded-xl border border-purple-500/25 bg-[#17122b] p-4">
          <div>
            <div className="text-2xl font-black text-amber-300">{comic.rating.toFixed(1)}/10</div>
            <div className="text-xs text-purple-200/60">
              {comic.ratingCount.toLocaleString("vi-VN")} lượt đánh giá
            </div>
          </div>
          <div className="flex" onMouseLeave={() => setHover(0)}>
            {[1, 2, 3, 4, 5].map((s) => (
              <button
                key={s}
                aria-label={`Chấm ${s} sao`}
                className={`text-3xl leading-none ${
                  (hover || myRating) >= s ? "text-amber-300" : "text-purple-200/30"
                }`}
                onMouseEnter={() => setHover(s)}
                onClick={() => rate(s)}
              >
                ★
              </button>
            ))}
          </div>
          {myRating > 0 && (
            <span className="text-sm text-purple-200/70">Bạn đã chấm {myRating} sao (bấm lại để hủy)</span>
          )}
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <h2 className="text-xl font-bold">Danh sách chương</h2>
          <input
            value={chapterQuery}
            onChange={(e) => setChapterQuery(e.target.value)}
            placeholder="Tìm số chương…"
            className="rounded-lg border border-purple-500/40 bg-black/30 px-3 py-1.5 text-sm"
          />
          <button
            onClick={() => setDesc((v) => !v)}
            className="rounded-lg bg-purple-600/30 px-3 py-1.5 text-sm hover:bg-purple-600/60"
          >
            {desc ? "Mới → cũ" : "Cũ → mới"}
          </button>
        </div>
        <ul className="mt-3 divide-y divide-purple-500/15 rounded-xl border border-purple-500/25 bg-[#17122b]">
          {chapters.map((ch) => {
            const read = state.readChapters.includes(`${comic.id}:${ch.number}`);
            return (
              <li key={ch.id}>
                <Link
                  href={`/read/${comic.slug}/${ch.number}`}
                  className={`flex items-center gap-3 px-4 py-3 hover:bg-purple-600/15 ${read ? "opacity-55" : ""}`}
                >
                  <span className="font-semibold">Chương {ch.number}</span>
                  {read && <span className="text-emerald-400">✓ đã đọc</span>}
                  {ch.isPremium && (
                    <span className="rounded bg-amber-400 px-2 py-0.5 text-[11px] font-bold text-black">
                      PREMIUM
                    </span>
                  )}
                  <span className="ml-auto text-xs text-purple-200/50">
                    {ch.views.toLocaleString("vi-VN")} lượt đọc · {ch.createdAt}
                  </span>
                </Link>
              </li>
            );
          })}
          {chapters.length === 0 && (
            <li className="px-4 py-6 text-center text-purple-200/60">Không có chương khớp.</li>
          )}
        </ul>

        {similar.length > 0 && (
          <section className="mt-8">
            <h2 className="mb-3 flex items-center gap-2 text-xl font-bold">
              Có thể bạn cũng thích
              {similarMode === "semantic" && (
                <span className="rounded bg-fuchsia-500/80 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  AI
                </span>
              )}
            </h2>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              {similar.map(({ comic: c }) => (
                <ComicCard key={c.id} comic={c} />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
