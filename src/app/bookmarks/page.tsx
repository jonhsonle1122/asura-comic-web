"use client";

import Link from "next/link";
import { useStore } from "@/lib/store";
import ComicCard from "@/components/ComicCard";

export default function BookmarksPage() {
  const { state, setState, toast } = useStore();
  const bookmarked = state.comics.filter((c) => state.bookmarks.includes(c.id));
  return (
    <div>
      <h1 className="mb-5 text-2xl font-black">Bookmarks</h1>
      {bookmarked.length === 0 ? (
        <div className="rounded-xl border border-dashed border-purple-500/40 p-8 text-center text-purple-200/70">
          Chưa có truyện nào được bookmark. Mở trang chi tiết một truyện và bấm
          “Bookmark” để lưu vào đây.{" "}
          <Link href="/comics" className="text-purple-300 underline">Xem danh sách truyện</Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {bookmarked.map((c) => (
            <div key={c.id} className="relative">
              <ComicCard comic={c} />
              <button
                title="Gỡ bookmark"
                className="absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-black/70 text-sm hover:bg-red-600"
                onClick={() => {
                  setState((s) => ({ ...s, bookmarks: s.bookmarks.filter((id) => id !== c.id) }));
                  toast(`Đã gỡ bookmark “${c.title}”`);
                }}
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
