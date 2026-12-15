"use client";

import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useStore } from "@/lib/store";
import ComicCard from "@/components/ComicCard";

function BrowseInner() {
  const { state } = useStore();
  const params = useSearchParams();
  const initialGenre = params.get("genre") ?? "all";
  const [genre, setGenre] = useState(initialGenre);
  const [status, setStatus] = useState("all");
  const [sort, setSort] = useState("updated");

  const results = useMemo(() => {
    let list = state.comics.filter(
      (c) => c.status === "ongoing" || c.status === "completed",
    );
    if (genre !== "all") {
      const cat = state.categories.find((c) => c.slug === genre);
      if (cat) list = list.filter((c) => c.categoryIds.includes(cat.id));
    }
    if (status !== "all") list = list.filter((c) => c.status === status);
    const sorted = [...list];
    if (sort === "updated") sorted.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    if (sort === "rating") sorted.sort((a, b) => b.rating - a.rating);
    if (sort === "views") sorted.sort((a, b) => b.views - a.views);
    if (sort === "title") sorted.sort((a, b) => a.title.localeCompare(b.title, "vi"));
    return sorted;
  }, [state, genre, status, sort]);

  const selectCls =
    "rounded-lg border border-purple-500/40 bg-[#17122b] px-3 py-2 text-sm";

  return (
    <div>
      <h1 className="mb-4 text-2xl font-black">Duyệt truyện</h1>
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
        <span className="text-sm text-purple-300">{results.length} kết quả</span>
      </div>
      {results.length === 0 ? (
        <p className="rounded-xl border border-dashed border-purple-500/40 p-8 text-center text-purple-200/70">
          Không có truyện nào khớp bộ lọc.
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {results.map((c) => <ComicCard key={c.id} comic={c} />)}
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
