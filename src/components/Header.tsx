"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useStore } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import { rankSearch, type ScoredComic, type SearchableComic } from "@/lib/search-core";
import Cover from "./Cover";

const SAMPLE_QUERIES = [
  "tu tiên main giấu nghề",
  "ngôn tình tổng tài",
  "hành động báo thù",
  "trùng sinh trả thù",
  "hệ thống càng thua càng mạnh",
];

export default function Header() {
  const { state } = useStore();
  const { ready: authReady, profile, signOut } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [genreOpen, setGenreOpen] = useState(false);
  const genreRef = useRef<HTMLDivElement>(null);
  const [userOpen, setUserOpen] = useState(false);
  const userRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen(true);
      }
      if (e.key === "Escape") { setSearchOpen(false); setGenreOpen(false); setUserOpen(false); }
    };
    const onClick = (e: MouseEvent) => {
      if (genreRef.current && !genreRef.current.contains(e.target as Node)) setGenreOpen(false);
      if (userRef.current && !userRef.current.contains(e.target as Node)) setUserOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onClick);
    };
  }, []);

  const [results, setResults] = useState<ScoredComic[]>([]);
  const [searchMode, setSearchMode] = useState<"semantic" | "keyword">("keyword");
  const [searching, setSearching] = useState(false);

  // Tìm kiếm thông minh qua /api/search (bỏ dấu + AI hiểu nghĩa khi có khóa);
  // API lỗi thì rơi về chấm điểm từ khóa ngay trên dữ liệu đã nạp.
  useEffect(() => {
    const q = query.trim();
    if (!q) { setResults([]); setSearching(false); return; }
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ query: q, limit: 8 }),
        });
        const j = await res.json();
        if (!res.ok) throw new Error(j.error ?? `Lỗi ${res.status}`);
        setResults(j.results ?? []);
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
        setResults(rankSearch(q, items, null, 8));
        setSearchMode("keyword");
      } finally {
        setSearching(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [query, state.comics, state.authors, state.categories]);

  const nav = [
    { href: "/", label: "Trang chủ" },
    { href: "/comics", label: "Truyện tranh" },
    { href: "/browse", label: "Duyệt truyện" },
    { href: "/announcements", label: "Thông báo" },
  ];

  if (pathname.startsWith("/read/")) return null; // trang đọc toàn màn hình

  return (
    <>
      <header className="sticky top-0 z-50 border-b border-purple-500/20 bg-[#140f28]/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3">
          <Link href="/" className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-purple-600 text-lg font-black">A</span>
            <span className="leading-tight">
              <span className="block font-black tracking-wide">ASURA</span>
              <span className="block text-[10px] tracking-widest text-purple-300/70">COMIC WEB</span>
            </span>
          </Link>
          <nav className="ml-2 hidden items-center gap-1 md:flex">
            {nav.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                className={`rounded-lg px-3 py-2 text-sm font-medium hover:bg-purple-600/30 ${
                  pathname === n.href ? "bg-purple-600 text-white" : "text-purple-100/85"
                }`}
              >
                {n.label}
              </Link>
            ))}
            <div className="relative" ref={genreRef}>
              <button
                onClick={() => setGenreOpen((v) => !v)}
                className="rounded-lg px-3 py-2 text-sm font-medium text-purple-100/85 hover:bg-purple-600/30"
              >
                Thể loại ▾
              </button>
              {genreOpen && (
                <div className="absolute left-0 top-full mt-1 w-56 rounded-xl border border-purple-500/30 bg-[#1b1433] p-2 shadow-xl">
                  {state.categories.map((cat) => {
                    const count = state.comics.filter(
                      (c) => c.categoryIds.includes(cat.id) &&
                        (c.status === "ongoing" || c.status === "completed"),
                    ).length;
                    return (
                      <button
                        key={cat.id}
                        className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm hover:bg-purple-600/30"
                        onClick={() => {
                          setGenreOpen(false);
                          router.push(`/browse?genre=${cat.slug}`);
                        }}
                      >
                        <span>{cat.name}</span>
                        <span className="text-xs text-purple-300/60">{count} truyện</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <button
              onClick={() => setSearchOpen(true)}
              className="flex items-center gap-2 rounded-lg border border-purple-500/30 bg-black/30 px-3 py-2 text-sm text-purple-200/60"
            >
              🔍 Tìm truyện…
              <kbd className="rounded bg-purple-600/40 px-1.5 text-[11px] text-purple-100">Ctrl K</kbd>
            </button>
            <Link href="/bookmarks" className="hidden rounded-lg border border-purple-400/40 px-3 py-2 text-sm hover:bg-purple-600/30 sm:block">
              Bookmarks
            </Link>
            {!authReady ? (
              <span
                aria-hidden="true"
                className="h-[38px] w-[92px] animate-pulse rounded-lg border border-purple-400/20 bg-purple-600/10"
              />
            ) : profile ? (
              <>
                <Link href="/wallet" className="rounded-lg border border-amber-400/50 px-3 py-2 text-sm font-semibold text-amber-300 hover:bg-amber-400/15">
                  🪙 {profile.balanceXu.toLocaleString("vi-VN")} xu
                </Link>
                <div className="relative" ref={userRef}>
                  <button
                    onClick={() => setUserOpen((v) => !v)}
                    className="flex items-center gap-2 rounded-lg border border-purple-400/40 py-1.5 pl-1.5 pr-2.5 text-sm hover:bg-purple-600/30"
                    title={profile.email}
                  >
                    {profile.avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={profile.avatarUrl}
                        alt="Ảnh đại diện"
                        referrerPolicy="no-referrer"
                        className="h-7 w-7 rounded-full object-cover"
                      />
                    ) : (
                      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-purple-600 text-sm font-black">
                        {(profile.displayName || profile.email || "?").trim().charAt(0).toUpperCase()}
                      </span>
                    )}
                    <span className="hidden max-w-32 truncate text-purple-100/85 lg:block">
                      {profile.displayName || profile.email}
                    </span>
                    <span className="text-purple-300/70">▾</span>
                  </button>
                  {userOpen && (
                    <div className="absolute right-0 top-full mt-1 w-48 rounded-xl border border-purple-500/30 bg-[#1b1433] p-2 shadow-xl">
                      <Link
                        href="/profile"
                        onClick={() => setUserOpen(false)}
                        className="block rounded-lg px-3 py-2 text-sm hover:bg-purple-600/30"
                      >
                        👤 Hồ sơ
                      </Link>
                      <Link
                        href="/wallet"
                        onClick={() => setUserOpen(false)}
                        className="block rounded-lg px-3 py-2 text-sm hover:bg-purple-600/30"
                      >
                        🪙 Ví xu
                      </Link>
                      <button
                        onClick={() => { setUserOpen(false); void signOut(); }}
                        className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-purple-600/30"
                      >
                        Đăng xuất
                      </button>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <Link href="/login" className="rounded-lg border border-purple-400/40 px-3 py-2 text-sm hover:bg-purple-600/30">
                Đăng nhập
              </Link>
            )}
            <Link href="/admin" className="rounded-lg bg-purple-600 px-3 py-2 text-sm font-semibold hover:bg-purple-500">
              Admin
            </Link>
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-4 pb-2 md:hidden">
          {[...nav, { href: "/bookmarks", label: "Bookmarks" }].map((n) => (
            <Link key={n.href} href={n.href} className="whitespace-nowrap rounded-lg bg-purple-600/20 px-3 py-1.5 text-sm">
              {n.label}
            </Link>
          ))}
        </nav>
      </header>

      {searchOpen && (
        <div className="fixed inset-0 z-[90] bg-black/70 p-4" onClick={() => setSearchOpen(false)}>
          <div
            className="mx-auto mt-16 max-w-xl rounded-2xl border border-purple-500/40 bg-[#1b1433] p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm theo tên hoặc mô tả… (ví dụ: tu tiên main giấu nghề)"
              className="w-full rounded-lg border border-purple-500/40 bg-black/40 px-4 py-3"
            />
            {!query.trim() && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {SAMPLE_QUERIES.map((q) => (
                  <button
                    key={q}
                    onClick={() => setQuery(q)}
                    className="rounded-full bg-purple-600/25 px-3 py-1 text-xs text-purple-100 hover:bg-purple-600/50"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}
            <div className="mt-3 space-y-1">
              {searching && query.trim() && (
                <p className="px-2 py-2 text-sm text-purple-200/60">Đang tìm…</p>
              )}
              {results.map(({ comic: c, ai }) => (
                <button
                  key={c.id}
                  className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-purple-600/25"
                  onClick={() => { setSearchOpen(false); setQuery(""); router.push(`/comic/${c.slug}`); }}
                >
                  <div className="w-10 shrink-0"><Cover title={c.title} hue={c.hue} coverUrl={c.coverUrl} /></div>
                  <div>
                    <div className="flex items-center gap-1.5 text-sm font-semibold">
                      {c.title}
                      {ai && (
                        <span className="rounded bg-fuchsia-500/80 px-1.5 py-0.5 text-[10px] font-bold text-white">
                          AI
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-amber-300">★ {c.rating.toFixed(1)}</div>
                  </div>
                </button>
              ))}
              {query.trim() && !searching && results.length === 0 && (
                <p className="px-2 py-3 text-sm text-purple-200/60">Không tìm thấy truyện khớp.</p>
              )}
              {query.trim() && results.length > 0 && (
                <p className="px-2 pt-2 text-[11px] text-purple-200/40">
                  {searchMode === "semantic"
                    ? "Tìm theo nghĩa bằng AI (Gemini) + từ khóa"
                    : "Tìm theo từ khóa bỏ dấu"}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
