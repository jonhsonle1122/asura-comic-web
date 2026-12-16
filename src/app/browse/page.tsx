"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useStore } from "@/lib/store";
import ComicCard from "@/components/ComicCard";
import { rankSearch, type ScoredComic, type SearchableComic } from "@/lib/search-core";

const SAMPLE_QUERIES = [
  "tu tiên main giấu nghề",
  "ngôn tình tổng tài",
  "hành động báo thù",
  "trùng sinh trả thù",
];

function BrowseInner() {
  const { state } = useStore();
  const params = useSearchParams();
  const initialGenre = params.get("genre") ?? "all";
  const [genre, setGenre] = useState(initialGenre);
  const [query, setQuery] = useState(params.get("q") ?? "");
  const [searchResults, setSearchResults] = useState<ScoredComic[] | null>(null);
  const [searchMode, setSearchMode] = useState<"semantic" | "keyword">("keyword");
  const [searching, setSearching] = useState(false);
  const [status, setStatus] = useState("all");
  const [sort, setSort] = useState("updated");

  // Tìm kiếm thông minh /api/search khi có câu hỏi; bộ lọc thể loại/
  // trạng thái vẫn áp lên kết quả tìm kiếm.
  useEffect(() => {
    const q = query.trim();
    if (!q) { setSearchResults(null); setSearching(false); return; }
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ query: q, limit: 48 }),
        });
        const j = await res.json();
        if (!res.ok) throw new Error(j.error ?? `Lỗi ${res.status}`);
        setSearchResults(j.results ?? []);
        setSearchMode(j.mode === "semantic" ? "semantic" : "keyword");
      } catch {
        const items: SearchableComic[] = state.comics
          .filter((c) => c.status === "ongoing" || c.status === "completed")
          .map((comic) => ({
            comic,
            authorName: state.authors.find((a) => a.id === comic.authorId)?.name ?? "",
            categoryNames: state.categories
              .filter((c) => comic.categoryIds.includes(c.id))
              .map((c) => c.name),
          }));
        setSearchResults(rankSearch(q, items, null, 48));
        setSearchMode("keyword");
      } finally {
        setSearching(false);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [query, state.comics, state.authors, state.categories]);

  const results = useMemo(() => {
    let list = searchResults
      ? searchResults.map((r) => r.comic)
      : state.comics.filter(
          (c) => c.status === "ongoing" || c.status === "completed",
        );
    if (genre !== "all") {
      const cat = state.categories.find((c) => c.slug === genre);
      if (cat) list = list.filter((c) => c.categoryIds.includes(cat.id));
    }
    if (status !== "all") list = list.filter((c) => c.status === status);
    const sorted = [...list];
    if (searchResults) return sorted; // giữ thứ tự điểm tìm kiếm
    if (sort === "updated") sorted.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    if (sort === "rating") sorted.sort((a, b) => b.rating - a.rating);
    if (sort === "views") sorted.sort((a, b) => b.views - a.views);
    if (sort === "title") sorted.sort((a, b) => a.title.localeCompare(b.title, "vi"));
    return sorted;
  }, [state, genre, status, sort, searchResults]);

  const selectCls =
    "rounded-lg border border-purple-500/40 bg-[#17122b] px-3 py-2 text-sm";

  return (
    <div>
      <h1 className="mb-4 text-2xl font-black">Duyệt truyện</h1>
      <div className="mb-4">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Tìm thông minh: gõ tên không dấu hoặc mô tả truyện muốn đọc…"
          className="w-full rounded-xl border border-purple-500/40 bg-black/30 px-4 py-3"
        />
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {SAMPLE_QUERIES.map((q) => (
            <button
              key={q}
              onClick={() => setQuery(q)}
              className="rounded-full bg-purple-600/25 px-3 py-1 text-xs text-purple-100 hover:bg-purple-600/50"
            >
              {q}
            </button>
          ))}
          {query.trim() && (
            <span className="text-[11px] text-purple-200/40">
              {searching
                ? "Đang tìm…"
                : searchMode === "semantic"
                  ? "Tìm theo nghĩa bằng AI (Gemini) + từ khóa"
                  : "Tìm theo từ khóa bỏ dấu"}
            </span>
          )}
        </div>
      </div>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <label className="text-sm text-purple-200/70">Thể loại
          <select className={`${selectCls} ml-2`} value={genre} onChange={(e) => setGenre(e.target.value)}>
            <option value="all">Tất cả</option>
            {state.categories.map((c) => (
              <option key={c.id} value={c.slug}>{c.name}</option>
            ))}
          </select>
        </label>
        <label className="text-sm text-purple-200/70">Trạng thái
          <select className={`${selectCls} ml-2`} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="all">Tất cả</option>
            <option value="ongoing">Đang ra</option>
            <option value="completed">Hoàn thành</option>
          </select>
        </label>
        <label className="text-sm text-purple-200/70">Sắp xếp
          <select className={`${selectCls} ml-2`} value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="updated">Mới cập nhật</option>
            <option value="rating">Đánh giá cao</option>
            <option value="views">Lượt đọc</option>
            <option value="title">Tên A–Z</option>
          </select>
        </label>
        <span className="text-sm text-purple-300">{state.source === "seed" ? "Đang tải…" : `${results.length} kết quả`}</span>
      </div>
      {state.source === "seed" ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6" aria-busy="true">
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className="aspect-[3/4] animate-pulse rounded-xl bg-purple-300/15" />
          ))}
        </div>
      ) : results.length === 0 ? (
        <p className="rounded-xl border border-dashed border-purple-500/40 p-8 text-center text-purple-200/70">
          Không có truyện nào khớp bộ lọc.
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {results.map((c) => {
            const ai = searchResults?.find((r) => r.comic.id === c.id)?.ai;
            return (
              <div key={c.id} className="relative">
                {ai && (
                  <span className="absolute left-2 top-2 z-10 rounded bg-fuchsia-500/85 px-1.5 py-0.5 text-[10px] font-bold text-white">
                    AI
                  </span>
                )}
                <ComicCard comic={c} />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function BrowsePage() {
  return (
    <Suspense fallback={<p>Đang tải…</p>}>
      <BrowseInner />
    </Suspense>
  );
}
