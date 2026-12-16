"use client";

import Link from "next/link";
import { use, useEffect, useMemo, useState } from "react";
import { panelLines } from "@/lib/seed";
import { uid, useStore } from "@/lib/store";
import { authApi, useAuth } from "@/lib/auth";
import { publicApi } from "@/lib/admin-api";
import type { CommentItem } from "@/lib/types";

const REACTIONS = ["❤️", "🔥", "😂", "😮", "😢"];
const BASE_COUNTS: Record<string, number> = {
  "❤️": 1240, "🔥": 1317, "😂": 486, "😮": 392, "😢": 293,
};

export default function ReaderPage({
  params,
}: { params: Promise<{ slug: string; chapter: string }> }) {
  const { slug, chapter: chapterParam } = use(params);
  const chapterNumber = Number(chapterParam);
  const { state, setState, toast } = useStore();
  const { ready: authReady, profile, unlockedChapterIds, accessToken, refreshMe } = useAuth();
  const [priceXu, setPriceXu] = useState(10);
  const [unlocking, setUnlocking] = useState(false);
  useEffect(() => {
    fetch("/api/premium-config")
      .then((r) => r.json())
      .then((j) => { if (Number(j.priceXu) > 0) setPriceXu(Number(j.priceXu)); })
      .catch(() => {});
  }, []);
  const [showControls, setShowControls] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [width, setWidth] = useState<"narrow" | "medium" | "wide" | "full">("medium");
  const [gap, setGap] = useState<"none" | "small" | "large">("small");
  const [commentText, setCommentText] = useState("");
  const [sort, setSort] = useState<"new" | "top">("top");
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  // true khi bình luận/reaction đã nạp thật từ database (thay số mẫu)
  const [realSocial, setRealSocial] = useState(false);

  const comic = state.comics.find((c) => c.slug === slug);
  const chapter = comic
    ? state.chapters.find((c) => c.comicId === comic.id && c.number === chapterNumber)
    : undefined;
  // Chương cào từ MangaDex: sourceUrl = 'mangadex:{chapterId}', ảnh lấy tươi khi đọc
  const mangadexChapterId = chapter?.sourceUrl?.startsWith("mangadex:")
    ? chapter.sourceUrl.slice("mangadex:".length)
    : null;
  const [realPages, setRealPages] = useState<string[] | null>(null);
  const [pagesError, setPagesError] = useState<string | null>(null);
  const [pagesRetry, setPagesRetry] = useState(0);

  const internalChapterId = chapter?.id;
  const premiumLocked =
    Boolean(chapter?.isPremium) &&
    !(internalChapterId && unlockedChapterIds.includes(internalChapterId));
  useEffect(() => {
    if (!internalChapterId || premiumLocked || !authReady) return;
    let cancelled = false;
    setRealPages(null);
    setPagesError(null);
    (async () => {
      try {
        // Ưu tiên trang đã lưu tại web (trình sửa trang trong admin).
        const authHeaders: Record<string, string> = accessToken
          ? { Authorization: `Bearer ${accessToken}` }
          : {};
        const storedRes = await fetch(
          `/api/chapter-pages?internalChapterId=${encodeURIComponent(internalChapterId)}`,
          { headers: authHeaders },
        );
        const stored = await storedRes.json().catch(() => ({ pages: [] }));
        if (cancelled) return;
        if (Array.isArray(stored.pages) && stored.pages.length > 0) {
          setRealPages(stored.pages as string[]);
          return;
        }
        if (!mangadexChapterId) return; // chương mẫu: giữ panel tự vẽ
        const res = await fetch(
          `/api/chapter-pages?chapterId=${encodeURIComponent(mangadexChapterId)}`,
          { headers: authHeaders },
        );
        const j = await res.json();
        if (!res.ok) throw new Error(j.error ?? `Lỗi ${res.status}`);
        if (!cancelled) setRealPages(j.pages as string[]);
      } catch (e) {
        if (!cancelled) setPagesError(e instanceof Error ? e.message : "Lỗi tải ảnh chương");
      }
    })();
    return () => { cancelled = true; };
  }, [internalChapterId, mangadexChapterId, premiumLocked, pagesRetry, authReady, accessToken]);
  const chapterKey = `${slug}:${chapterNumber}`;

  // Nạp bình luận + reaction thật của chương này từ database.
  // Chưa nối Supabase (local seed) thì giữ dữ liệu mẫu trong store.
  useEffect(() => {
    if (state.source !== "supabase") return;
    let cancelled = false;
    (async () => {
      try {
        const [c, r] = await Promise.all([
          publicApi<{ comments: CommentItem[] }>(
            `/api/comments?chapterKey=${encodeURIComponent(chapterKey)}`),
          publicApi<{ counts: Record<string, number> }>(
            `/api/reactions?chapterKey=${encodeURIComponent(chapterKey)}`),
        ]);
        if (cancelled) return;
        setRealSocial(true);
        setState((s) => ({
          ...s,
          comments: [
            ...c.comments,
            ...s.comments.filter((x) => x.chapterKey !== chapterKey),
          ],
          reactionCounts: { ...s.reactionCounts, [chapterKey]: r.counts },
        }));
      } catch {
        // Không nạp được: giữ dữ liệu mẫu, thao tác ghi sẽ báo lỗi thật.
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapterKey, state.source]);
  const locked = premiumLocked;

  // Ghi lịch sử đọc
  useEffect(() => {
    if (!comic || !chapter || locked) return;
    setState((s) => ({
      ...s,
      history: { ...s.history, [comic.id]: chapterNumber },
      readChapters: s.readChapters.includes(`${comic.id}:${chapterNumber}`)
        ? s.readChapters
        : [...s.readChapters, `${comic.id}:${chapterNumber}`],
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [comic?.id, chapterNumber, locked]);

  const comments = useMemo(() => {
    const list = state.comments.filter((c) => c.chapterKey === chapterKey);
    return [...list].sort((a, b) =>
      sort === "top" ? b.likes - a.likes : b.createdAt.localeCompare(a.createdAt),
    );
  }, [state.comments, chapterKey, sort]);

  if (!comic || !chapter) {
    // Dữ liệu Supabase chưa về (còn seed) thì đây là trạng thái chờ,
    // không phải chương không tồn tại — chương cào thật chỉ có ở Supabase.
    if (state.source === "seed") {
      return <p className="py-16 text-center text-purple-200/70">Đang tải chương…</p>;
    }
    return <p className="py-16 text-center text-purple-200/70">Không tìm thấy chương.</p>;
  }

  const allNumbers = state.chapters
    .filter((c) => c.comicId === comic.id)
    .map((c) => c.number)
    .sort((a, b) => a - b);
  const prev = allNumbers.filter((n) => n < chapterNumber).pop();
  const next = allNumbers.find((n) => n > chapterNumber);
  const bookmarked = state.bookmarks.includes(comic.id);
  const myReaction = state.reactions[chapterKey];
  const counts = realSocial
    ? { ...(state.reactionCounts[chapterKey] ?? {}) }
    : { ...BASE_COUNTS, ...(state.reactionCounts[chapterKey] ?? {}) };
  const totalReactions = Object.values(counts).reduce((a, b) => a + b, 0);

  const widthCls = {
    narrow: "max-w-xl", medium: "max-w-3xl", wide: "max-w-5xl", full: "max-w-none",
  }[width];
  const gapCls = { none: "gap-0", small: "gap-2", large: "gap-8" }[gap];

  const react = async (emoji: string) => {
    const prevEmoji = state.reactions[chapterKey];
    if (state.source === "supabase" && prevEmoji !== emoji) {
      try {
        await publicApi("/api/reactions", {
          method: "POST",
          body: JSON.stringify({ chapterKey, emoji }),
        });
      } catch (e) {
        toast(e instanceof Error ? e.message : "Lỗi lưu reaction", "error");
        return;
      }
    }
    setState((s) => {
      const cur = realSocial
        ? { ...(s.reactionCounts[chapterKey] ?? {}) }
        : { ...BASE_COUNTS, ...(s.reactionCounts[chapterKey] ?? {}) };
      const prevEmoji = s.reactions[chapterKey];
      if (prevEmoji === emoji) {
        cur[emoji] = Math.max((cur[emoji] ?? 1) - 1, 0);
        const reactions = { ...s.reactions };
        delete reactions[chapterKey];
        return { ...s, reactions, reactionCounts: { ...s.reactionCounts, [chapterKey]: cur } };
      }
      if (prevEmoji) cur[prevEmoji] = Math.max((cur[prevEmoji] ?? 1) - 1, 0);
      cur[emoji] = (cur[emoji] ?? 0) + 1;
      return {
        ...s,
        reactions: { ...s.reactions, [chapterKey]: emoji },
        reactionCounts: { ...s.reactionCounts, [chapterKey]: cur },
      };
    });
  };

  const postComment = async () => {
    const body = commentText.trim();
    if (!body) return;
    if (state.source === "unavailable") {
      const item = {
        id: uid("cmt"), chapterKey, userName: "Bạn", body, likes: 0,
        createdAt: new Date().toISOString().slice(0, 10), replies: [],
      };
      setState((s) => ({ ...s, comments: [item, ...s.comments] }));
      setCommentText("");
      toast("Đã đăng bình luận");
      return;
    }
    try {
      const r = await publicApi<{ comment: CommentItem }>("/api/comments", {
        method: "POST",
        body: JSON.stringify({
          chapterKey, chapterId: chapter.id, userName: "Bạn", body,
        }),
      });
      setState((s) => ({ ...s, comments: [r.comment, ...s.comments] }));
      setCommentText("");
      toast("Đã đăng bình luận");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Lỗi đăng bình luận", "error");
    }
  };

  const likeComment = async (c: CommentItem) => {
    if (state.source !== "unavailable") {
      try {
        const r = await publicApi<{ likes: number }>("/api/comments/like", {
          method: "POST",
          body: JSON.stringify({ id: c.id }),
        });
        setState((s) => ({
          ...s,
          comments: s.comments.map((x) => (x.id === c.id ? { ...x, likes: r.likes } : x)),
        }));
        return;
      } catch (e) {
        toast(e instanceof Error ? e.message : "Lỗi thích bình luận", "error");
        return;
      }
    }
    setState((s) => ({
      ...s,
      comments: s.comments.map((x) => (x.id === c.id ? { ...x, likes: x.likes + 1 } : x)),
    }));
  };

  const postReply = async (c: CommentItem) => {
    const body = replyText.trim();
    if (!body) return;
    if (state.source !== "unavailable") {
      try {
        const r = await publicApi<{ comment: CommentItem }>("/api/comments", {
          method: "POST",
          body: JSON.stringify({
            chapterKey, chapterId: chapter.id, userName: "Bạn", body, parentId: c.id,
          }),
        });
        setState((s) => ({
          ...s,
          comments: s.comments.map((x) =>
            x.id === c.id
              ? { ...x, replies: [...x.replies, { id: r.comment.id, userName: "Bạn", body }] }
              : x,
          ),
        }));
        setReplyText("");
        setReplyTo(null);
        toast("Đã đăng trả lời");
        return;
      } catch (e) {
        toast(e instanceof Error ? e.message : "Lỗi đăng trả lời", "error");
        return;
      }
    }
    setState((s) => ({
      ...s,
      comments: s.comments.map((x) =>
        x.id === c.id
          ? { ...x, replies: [...x.replies, { id: uid("r"), userName: "Bạn", body }] }
          : x,
      ),
    }));
    setReplyText("");
    setReplyTo(null);
  };

  return (
    <div className="-mx-4 -my-6 bg-black">
      {/* Thanh điều khiển trên */}
      <div className={`sticky top-0 z-40 flex items-center gap-2 bg-black/85 px-4 py-3 backdrop-blur transition ${showControls ? "opacity-100" : "pointer-events-none opacity-0"}`}>
        <Link href={`/comic/${comic.slug}`} className="text-sm text-purple-300 hover:underline">
          ← {comic.title}
        </Link>
        <span className="font-bold">Chương {chapterNumber}</span>
        {chapter.isPremium && (
          <span className="rounded bg-amber-400 px-2 py-0.5 text-[11px] font-bold text-black">PREMIUM</span>
        )}
        <div className="ml-auto flex items-center gap-2">
          <button
            className="rounded-lg bg-purple-600/30 px-3 py-1.5 text-sm hover:bg-purple-600/60"
            onClick={() => {
              setState((s) => ({
                ...s,
                bookmarks: bookmarked
                  ? s.bookmarks.filter((id) => id !== comic.id)
                  : [...s.bookmarks, comic.id],
              }));
              toast(bookmarked ? "Đã gỡ bookmark" : "Đã bookmark truyện");
            }}
          >
            {bookmarked ? "✓ Bookmark" : "🔖 Bookmark"}
          </button>
          <button
            className="rounded-lg bg-purple-600/30 px-3 py-1.5 text-sm hover:bg-purple-600/60"
            onClick={() => setSettingsOpen((v) => !v)}
            aria-label="Cài đặt trang đọc"
          >
            ⚙️
          </button>
        </div>
      </div>

      {settingsOpen && (
        <div className="mx-auto max-w-3xl px-4">
          <div className="rounded-xl border border-purple-500/30 bg-[#17122b] p-4">
            <div className="mb-2 text-sm font-bold">Cài đặt trang đọc</div>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-purple-200/70">Độ rộng ảnh:</span>
              {([["narrow", "Hẹp"], ["medium", "Vừa"], ["wide", "Rộng"], ["full", "Toàn màn hình"]] as const).map(([k, label]) => (
                <button key={k} onClick={() => setWidth(k)}
                  className={`rounded-lg px-3 py-1.5 ${width === k ? "bg-purple-600" : "bg-purple-600/25"}`}>
                  {label}
                </button>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
              <span className="text-purple-200/70">Khoảng cách panel:</span>
              {([["none", "Không"], ["small", "Nhỏ"], ["large", "Lớn"]] as const).map(([k, label]) => (
                <button key={k} onClick={() => setGap(k)}
                  className={`rounded-lg px-3 py-1.5 ${gap === k ? "bg-purple-600" : "bg-purple-600/25"}`}>
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {locked ? (
        <div className="mx-auto max-w-xl px-4 py-20 text-center">
          <div className="text-5xl">🔒</div>
          <h1 className="mt-4 text-2xl font-black">Chương Premium</h1>
          <p className="mt-2 text-purple-200/70">
            Chương {chapterNumber} của “{comic.title}” đang khóa Premium.
            Mở khóa tốn <b className="text-amber-300">{priceXu} xu</b>, mở rồi
            đọc vĩnh viễn trên mọi máy.
          </p>
          {!authReady ? (
            <p className="mt-5 text-sm text-purple-200/60">Đang kiểm tra đăng nhập…</p>
          ) : !profile ? (
            <div className="mt-5 space-y-3">
              <Link
                href="/login"
                className="inline-block rounded-lg bg-amber-500 px-6 py-3 font-bold text-black hover:bg-amber-400"
              >
                Đăng nhập để mở khóa
              </Link>
              <p className="text-sm text-purple-200/60">
                Chưa có tài khoản?{" "}
                <Link href="/register" className="text-purple-300 underline">Đăng ký</Link>
              </p>
            </div>
          ) : (
            <div className="mt-5 space-y-3">
              <p className="text-sm text-purple-200/70">
                Số dư của bạn:{" "}
                <b className="text-amber-300">
                  🪙 {profile.balanceXu.toLocaleString("vi-VN")} xu
                </b>
              </p>
              <button
                className="rounded-lg bg-amber-500 px-6 py-3 font-bold text-black hover:bg-amber-400 disabled:opacity-60"
                disabled={unlocking}
                onClick={async () => {
                  if (!accessToken || !internalChapterId) return;
                  setUnlocking(true);
                  try {
                    const r = await authApi<{ balanceXu: number }>(
                      "/api/unlock", accessToken,
                      { method: "POST", body: JSON.stringify({ chapterId: internalChapterId }) },
                    );
                    await refreshMe();
                    toast(`Đã mở khóa chương ${chapterNumber}, còn ${r.balanceXu.toLocaleString("vi-VN")} xu`);
                  } catch (e) {
                    const err = e as Error & { status?: number };
                    if (err.status === 402) {
                      toast("Không đủ xu, nạp thêm để mở khóa chương này", "warning");
                    } else {
                      toast(err.message || "Lỗi mở khóa chương", "error");
                    }
                  } finally {
                    setUnlocking(false);
                  }
                }}
              >
                {unlocking ? "Đang mở khóa…" : `Mở khóa bằng ${priceXu} xu`}
              </button>
              {profile.balanceXu < priceXu && (
                <p className="text-sm text-purple-200/60">
                  Chưa đủ xu?{" "}
                  <Link href="/wallet" className="text-amber-300 underline">
                    Nạp xu tại Ví xu
                  </Link>
                </p>
              )}
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Panels cuộn dọc — chạm để ẩn/hiện điều khiển */}
          <div
            className={`mx-auto flex ${widthCls} cursor-pointer flex-col ${gapCls} px-2 py-4`}
            onClick={() => setShowControls((v) => !v)}
          >
            {mangadexChapterId || realPages || pagesError ? (
              pagesError ? (
                <div className="py-20 text-center">
                  <p className="text-purple-200/80">Không tải được ảnh chương: {pagesError}</p>
                  <button
                    className="mt-4 rounded-lg bg-purple-600 px-5 py-2.5 font-semibold hover:bg-purple-500"
                    onClick={(e) => { e.stopPropagation(); setPagesRetry((n) => n + 1); }}
                  >
                    Thử lại
                  </button>
                </div>
              ) : !realPages ? (
                <p className="py-20 text-center text-purple-200/70">
                  Đang tải {chapter.pageCount} trang ảnh…
                </p>
              ) : (
                realPages.map((src, i) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={src}
                    src={src}
                    alt={`${comic.title} chương ${chapterNumber} trang ${i + 1}`}
                    loading={i < 3 ? "eager" : "lazy"}
                    referrerPolicy="no-referrer"
                    className="w-full rounded-md"
                  />
                ))
              )
            ) : panelLines.map((lines, i) => (
              <div
                key={i}
                className="relative flex aspect-[4/5] flex-col items-center justify-center overflow-hidden rounded-md p-6 text-center"
                style={{
                  background: `linear-gradient(${160 + i * 18}deg, hsl(${(comic.hue + i * 24) % 360} 55% ${14 + i * 2}%), hsl(${(comic.hue + 80 + i * 20) % 360} 60% 8%))`,
                }}
              >
                <div className="absolute left-3 top-3 text-xs text-white/40">
                  {comic.title} · Ch.{chapterNumber} · {i + 1}/{panelLines.length}
                </div>
                {lines.filter(Boolean).map((line, j) => (
                  <div
                    key={j}
                    className={`max-w-md rounded-2xl bg-white px-4 py-2 font-medium text-black shadow ${
                      j === 0 ? "self-start" : "mt-6 self-end"
                    }`}
                  >
                    {line}
                  </div>
                ))}
              </div>
            ))}
          </div>

          <div className="mx-auto max-w-3xl px-4 pb-16">
            <div className="rounded-2xl border border-purple-500/30 bg-[#17122b] p-6 text-center">
              <div className="text-2xl font-black">You&apos;re all caught up!</div>
              <p className="mt-1 text-sm text-purple-200/70">
                Bạn đã đọc hết chương {chapterNumber} của “{comic.title}”.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {prev && (
                  <Link href={`/read/${comic.slug}/${prev}`} className="rounded-lg bg-purple-600/30 px-4 py-2 hover:bg-purple-600/60">
                    ← Chương trước
                  </Link>
                )}
                <button
                  className="rounded-lg bg-purple-600 px-4 py-2 font-semibold hover:bg-purple-500"
                  onClick={() => {
                    if (!bookmarked) {
                      setState((s) => ({ ...s, bookmarks: [...s.bookmarks, comic.id] }));
                    }
                    toast("Đã bookmark truyện");
                  }}
                >
                  🔖 Bookmark
                </button>
                {next ? (
                  <Link href={`/read/${comic.slug}/${next}`} className="rounded-lg bg-amber-500 px-4 py-2 font-semibold text-black hover:bg-amber-400">
                    Chương sau →
                  </Link>
                ) : (
                  <Link href="/comics" className="rounded-lg bg-amber-500 px-4 py-2 font-semibold text-black hover:bg-amber-400">
                    Đọc truyện khác →
                  </Link>
                )}
              </div>
            </div>

            {/* Reaction + bình luận */}
            <section className="mt-8">
              <h2 className="text-xl font-bold">Bạn thấy chương này thế nào?</h2>
              <p className="text-sm text-purple-200/60">
                {totalReactions.toLocaleString("vi-VN")} reactions · {comments.length} bình luận
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {REACTIONS.map((emoji) => (
                  <button
                    key={emoji}
                    onClick={() => react(emoji)}
                    className={`rounded-full border px-4 py-2 text-sm ${
                      myReaction === emoji
                        ? "border-amber-300 bg-amber-400/20"
                        : "border-purple-500/40 bg-[#17122b] hover:border-purple-300"
                    }`}
                  >
                    {emoji} {(counts[emoji] ?? 0).toLocaleString("vi-VN")}
                  </button>
                ))}
              </div>

              <div className="mt-6 flex gap-2">
                <input
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && postComment()}
                  placeholder="Viết bình luận của bạn…"
                  className="flex-1 rounded-lg border border-purple-500/40 bg-[#17122b] px-4 py-2.5"
                />
                <button onClick={postComment} className="rounded-lg bg-purple-600 px-5 font-semibold hover:bg-purple-500">
                  Đăng
                </button>
              </div>
              <div className="mt-3 flex items-center gap-2 text-sm">
                <span className="text-purple-200/60">Sắp xếp:</span>
                {([["top", "Nổi bật"], ["new", "Mới nhất"]] as const).map(([k, label]) => (
                  <button key={k} onClick={() => setSort(k)}
                    className={`rounded-lg px-3 py-1 ${sort === k ? "bg-purple-600" : "bg-purple-600/25"}`}>
                    {label}
                  </button>
                ))}
              </div>

              <ul className="mt-4 space-y-4">
                {comments.map((c) => (
                  <li key={c.id} className="rounded-xl border border-purple-500/20 bg-[#17122b] p-4">
                    <div className="flex items-center gap-2">
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-purple-700 font-bold">
                        {c.userName[0]?.toUpperCase()}
                      </span>
                      <span className="font-semibold">{c.userName}</span>
                      <span className="text-xs text-purple-200/50">{c.createdAt}</span>
                    </div>
                    <p className="mt-2 text-purple-100/90">{c.body}</p>
                    <div className="mt-2 flex gap-4 text-sm">
                      <button
                        className="text-purple-300 hover:text-amber-300"
                        onClick={() => likeComment(c)}
                      >
                        👍 Thích ({c.likes})
                      </button>
                      <button className="text-purple-300" onClick={() => setReplyTo(replyTo === c.id ? null : c.id)}>
                        Trả lời
                      </button>
                    </div>
                    {c.replies.length > 0 && (
                      <ul className="mt-3 space-y-2 border-l-2 border-purple-500/30 pl-4">
                        {c.replies.map((r) => (
                          <li key={r.id} className="text-sm">
                            <span className="font-semibold">{r.userName}: </span>
                            <span className="text-purple-100/85">{r.body}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                    {replyTo === c.id && (
                      <div className="mt-3 flex gap-2">
                        <input
                          autoFocus
                          value={replyText}
                          onChange={(e) => setReplyText(e.target.value)}
                          placeholder={`Trả lời ${c.userName}…`}
                          className="flex-1 rounded-lg border border-purple-500/40 bg-black/30 px-3 py-2 text-sm"
                        />
                        <button
                          className="rounded-lg bg-purple-600 px-4 text-sm font-semibold"
                          onClick={() => postReply(c)}
                        >
                          Gửi
                        </button>
                      </div>
                    )}
                  </li>
                ))}
                {comments.length === 0 && (
                  <li className="rounded-xl border border-dashed border-purple-500/40 p-6 text-center text-purple-200/60">
                    Chưa có bình luận — hãy là người đầu tiên!
                  </li>
                )}
              </ul>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
