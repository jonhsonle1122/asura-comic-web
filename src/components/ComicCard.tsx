"use client";

import Link from "next/link";
import type { Comic } from "@/lib/types";
import { useStore } from "@/lib/store";
import Cover from "./Cover";

export default function ComicCard({ comic }: { comic: Comic }) {
  const { state } = useStore();
  const chapters = state.chapters.filter((c) => c.comicId === comic.id);
  const latest = chapters.reduce((m, c) => Math.max(m, c.number), 0);
  return (
    <Link href={`/comic/${comic.slug}`} className="group block">
      <Cover title={comic.title} hue={comic.hue} coverUrl={comic.coverUrl} className="transition group-hover:scale-[1.03]" />
      <div className="mt-2 line-clamp-2 text-sm font-semibold group-hover:text-purple-300">
        {comic.title}
      </div>
      <div className="mt-0.5 flex items-center gap-2 text-xs text-purple-200/60">
        <span className="text-amber-300">★ {comic.rating.toFixed(1)}</span>
        <span>Chương {latest}</span>
        <span>{comic.status === "completed" ? "Hoàn thành" : "Đang ra"}</span>
      </div>
    </Link>
  );
}
