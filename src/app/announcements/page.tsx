"use client";

import { useStore } from "@/lib/store";

export default function AnnouncementsPage() {
  const { state } = useStore();
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="mb-5 text-2xl font-black">Thông báo</h1>
      <div className="space-y-3">
        {state.announcements.map((a) => (
          <article key={a.id} className="rounded-xl border border-purple-500/25 bg-[#17122b] p-4">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="font-bold">{a.title}</h2>
              <time className="shrink-0 text-xs text-purple-200/50">{a.createdAt}</time>
            </div>
            <p className="mt-1 text-sm text-purple-100/80">{a.body}</p>
          </article>
        ))}
      </div>
    </div>
  );
}
