"use client";

import { useStore } from "@/lib/store";
import ComicCard from "@/components/ComicCard";

export default function ComicsPage() {
  const { state } = useStore();
  const published = state.comics.filter(
    (c) => c.status === "ongoing" || c.status === "completed",
  );
  return (
    <div>
      <h1 className="mb-1 text-2xl font-black">Truyện tranh</h1>
      <p className="mb-5 text-sm text-purple-200/60">Toàn bộ {published.length} truyện đã xuất bản.</p>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        {published.map((c) => <ComicCard key={c.id} comic={c} />)}
      </div>
    </div>
  );
}
