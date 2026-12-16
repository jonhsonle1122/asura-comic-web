"use client";

import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
  type ReactNode,
} from "react";
import type {
  Announcement, AppUser, Author, Category, Chapter, Comic, CommentItem,
  MailLog, Transaction,
} from "./types";
import {
  seedAnnouncements, seedAuthors, seedCategories, seedChapters, seedComments,
  seedComics, seedTransactions, seedUsers,
} from "./seed";
import { getSupabase, hasSupabase } from "./supabase";

export interface StoreState {
  comics: Comic[];
  chapters: Chapter[];
  authors: Author[];
  categories: Category[];
  users: AppUser[];
  announcements: Announcement[];
  transactions: Transaction[];
  comments: CommentItem[];
  mailLogs: MailLog[];
  bookmarks: string[]; // comicId
  history: Record<string, number>; // comicId -> chương gần nhất
  readChapters: string[]; // `${comicId}:${number}`
  myRatings: Record<string, number>; // comicId -> sao 1-5
  reactions: Record<string, string>; // chapterKey -> emoji
  reactionCounts: Record<string, Record<string, number>>;
  unlocked: string[]; // chapterKey đã mở khóa Premium
  // "seed" = đang chờ Supabase; "unavailable" = đã thử mà không lấy được, giữ seed.
  source: "seed" | "supabase" | "unavailable";
}

const seedState: StoreState = {
  comics: seedComics,
  chapters: seedChapters,
  authors: seedAuthors,
  categories: seedCategories,
  users: seedUsers,
  announcements: seedAnnouncements,
  transactions: seedTransactions,
  comments: seedComments,
  mailLogs: [],
  bookmarks: [],
  history: {},
  readChapters: [],
  myRatings: {},
  reactions: {},
  reactionCounts: {},
  unlocked: [],
  source: "seed",
};

const LS_KEY = "asura-comic-web-state-v1";

interface StoreApi {
  state: StoreState;
  setState: (fn: (s: StoreState) => StoreState) => void;
  toast: (msg: string) => void;
  toasts: { id: number; msg: string }[];
}

const Ctx = createContext<StoreApi | null>(null);

export function useStore(): StoreApi {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useStore phải dùng trong StoreProvider");
  return ctx;
}

export const uid = (p: string) =>
  `${p}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

/** Ghi best-effort lên Supabase khi có env; lỗi thì bỏ qua (demo vẫn chạy local). */
export function syncSupabase(fn: (sb: NonNullable<ReturnType<typeof getSupabase>>) => PromiseLike<unknown>) {
  const sb = getSupabase();
  if (!sb) return;
  Promise.resolve(fn(sb)).catch(() => undefined);
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setStateRaw] = useState<StoreState>(seedState);
  const [toasts, setToasts] = useState<{ id: number; msg: string }[]>([]);
  const loaded = useRef(false);

  const setState = useCallback((fn: (s: StoreState) => StoreState) => {
    setStateRaw((prev) => {
      const next = fn(prev);
      try { localStorage.setItem(LS_KEY, JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  }, []);

  const toast = useCallback((msg: string) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, msg }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3200);
  }, []);

  // Khôi phục state local, rồi (nếu có env) thử đọc dữ liệu thật từ Supabase.
  useEffect(() => {
    if (loaded.current) return;
    loaded.current = true;
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (raw) setStateRaw({ ...seedState, ...JSON.parse(raw) });
    } catch { /* ignore */ }

    const markUnavailable = () =>
      setStateRaw((prev) =>
        prev.source === "seed" ? { ...prev, source: "unavailable" } : prev,
      );
    if (!hasSupabase) { markUnavailable(); return; }
    const sb = getSupabase();
    if (!sb) { markUnavailable(); return; }
    (async () => {
      try {
        const [comics, chapters, categories, authors] = await Promise.all([
          sb.from("comics").select("*"),
          sb.from("chapters").select("*"),
          sb.from("categories").select("*"),
          sb.from("authors").select("*"),
        ]);
        if (comics.error || !comics.data?.length) { markUnavailable(); return; } // giữ seed
        setStateRaw((prev) => ({
          ...prev,
          source: "supabase",
          comics: comics.data.map((r: Record<string, unknown>) => ({
            id: String(r.id), slug: String(r.slug), title: String(r.title),
            authorId: String(r.author_id ?? ""),
            categoryIds: (r.category_ids as string[]) ?? [],
            synopsis: String(r.synopsis ?? ""),
            status: (r.status as Comic["status"]) ?? "ongoing",
            rating: Number(r.rating ?? 0), ratingCount: Number(r.rating_count ?? 0),
            views: Number(r.views ?? 0), hue: Number(r.hue ?? 262),
            coverUrl: (r.cover_url as string) ?? undefined,
            updatedAt: String(r.updated_at ?? "").slice(0, 10),
            submittedBy: (r.submitted_by as string) ?? undefined,
          })),
          chapters: (chapters.data ?? []).map((r: Record<string, unknown>) => ({
            id: String(r.id), comicId: String(r.comic_id),
            number: Number(r.number), title: String(r.title ?? `Chương ${r.number}`),
            isPremium: Boolean(r.is_premium), views: Number(r.views ?? 0),
            createdAt: String(r.created_at ?? "").slice(0, 10),
            pageCount: Number(r.page_count ?? 7),
            sourceUrl: (r.source_url as string) ?? undefined,
          })),
          categories: categories.data?.length
            ? categories.data.map((r: Record<string, unknown>) => ({
                id: String(r.id), name: String(r.name), slug: String(r.slug),
              }))
            : prev.categories,
          authors: authors.data?.length
            ? authors.data.map((r: Record<string, unknown>) => ({
                id: String(r.id), name: String(r.name),
                bio: (r.bio as string) ?? undefined,
              }))
            : prev.authors,
        }));
      } catch { markUnavailable(); /* giữ seed */ }
    })();
  }, []);

  const api = useMemo<StoreApi>(
    () => ({ state, setState, toast, toasts }),
    [state, setState, toast, toasts],
  );

  return (
    <Ctx.Provider value={api}>
      {children}
      <div className="fixed bottom-4 right-4 z-[100] space-y-2">
        {toasts.map((t) => (
          <div key={t.id} className="rounded-lg bg-purple-600 px-4 py-2 text-sm text-white shadow-lg">
            {t.msg}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}
