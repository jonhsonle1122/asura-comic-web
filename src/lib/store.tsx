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
import { Toaster, toast as sonnerToast } from "sonner";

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
  // Cấu hình Premium admin đang dùng (nạp từ /api/admin/data trong khu admin)
  premium: {
    priceXu: number;
    packages: { amountVnd: number; xu: number }[];
    bankBin: string;
    bankAccount: string;
    bankHolder: string;
  } | null;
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
  premium: null,
  source: "seed",
};

// Đã cấu hình Supabase thì trạng thái đầu là RỖNG + đang tải (source "seed"
// = đang chờ dữ liệu thật), tuyệt đối không render truyện seed mẫu thoáng qua.
// Seed mẫu chỉ dùng khi thật sự không cấu hình Supabase (chạy thử local).
const loadingState: StoreState = {
  ...seedState,
  comics: [], chapters: [], authors: [], categories: [],
  users: [], announcements: [], transactions: [], comments: [],
};
const initialState: StoreState = hasSupabase ? loadingState : seedState;

const LS_KEY = "asura-comic-web-state-v1";

interface StoreApi {
  state: StoreState;
  setState: (fn: (s: StoreState) => StoreState) => void;
  toast: (msg: string, kind?: "ok" | "error" | "warning") => void;
}

const Ctx = createContext<StoreApi | null>(null);

export function useStore(): StoreApi {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useStore phải dùng trong StoreProvider");
  return ctx;
}

export const uid = (p: string) =>
  `${p}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setStateRaw] = useState<StoreState>(initialState);
  const loaded = useRef(false);

  const setState = useCallback((fn: (s: StoreState) => StoreState) => {
    setStateRaw((prev) => {
      const next = fn(prev);
      try { localStorage.setItem(LS_KEY, JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  }, []);

  const toast = useCallback((msg: string, kind: "ok" | "error" | "warning" = "ok") => {
    if (kind === "error") sonnerToast.error(msg, { duration: 6000 });
    else if (kind === "warning") sonnerToast.warning(msg);
    else sonnerToast.success(msg);
  }, []);

  // Khôi phục state local, rồi (nếu có env) thử đọc dữ liệu thật từ Supabase.
  useEffect(() => {
    if (loaded.current) return;
    loaded.current = true;
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as Partial<StoreState>;
        if (hasSupabase) {
          // Chỉ khôi phục sở thích người dùng; danh mục truyện luôn lấy từ
          // Supabase (bản lưu cũ có thể chứa truyện seed mẫu).
          setStateRaw((prev) => ({
            ...prev,
            bookmarks: saved.bookmarks ?? prev.bookmarks,
            history: saved.history ?? prev.history,
            readChapters: saved.readChapters ?? prev.readChapters,
            myRatings: saved.myRatings ?? prev.myRatings,
            reactions: saved.reactions ?? prev.reactions,
          }));
        } else {
          setStateRaw({ ...seedState, ...saved });
        }
      }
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
        if (comics.error || !comics.data?.length) { markUnavailable(); return; } // đã cấu hình thì giữ rỗng, không đổ seed mẫu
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
      } catch { markUnavailable(); }
    })();
  }, []);

  const api = useMemo<StoreApi>(
    () => ({ state, setState, toast }),
    [state, setState, toast],
  );

  return (
    <Ctx.Provider value={api}>
      {children}
      <Toaster
        theme="dark"
        position="bottom-right"
        richColors
        closeButton
        duration={3500}
        toastOptions={{
          style: {
            background: "#1b1030",
            border: "1px solid rgba(168, 85, 247, 0.35)",
            color: "#f3eaff",
          },
        }}
      />
    </Ctx.Provider>
  );
}
