"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "@/lib/store";
import Cover from "./Cover";

export default function Header() {
  const { state } = useStore();
  const pathname = usePathname();
  const router = useRouter();
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [genreOpen, setGenreOpen] = useState(false);
  const genreRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen(true);
      }
      if (e.key === "Escape") { setSearchOpen(false); setGenreOpen(false); }
    };
    const onClick = (e: MouseEvent) => {
      if (genreRef.current && !genreRef.current.contains(e.target as Node)) setGenreOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onClick);
    };
  }, []);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return state.comics
      .filter((c) => c.status === "ongoing" || c.status === "completed")
      .filter((c) => c.title.toLowerCase().includes(q))
      .slice(0, 8);
  }, [query, state.comics]);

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
              placeholder="Gõ tên truyện… (ví dụ: pháp sư)"
              className="w-full rounded-lg border border-purple-500/40 bg-black/40 px-4 py-3"
            />
            <div className="mt-3 space-y-1">
              {results.map((c) => (
                <button
                  key={c.id}
                  className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-purple-600/25"
                  onClick={() => { setSearchOpen(false); setQuery(""); router.push(`/comic/${c.slug}`); }}
                >
                  <div className="w-10 shrink-0"><Cover title={c.title} hue={c.hue} coverUrl={c.coverUrl} /></div>
                  <div>
                    <div className="text-sm font-semibold">{c.title}</div>
                    <div className="text-xs text-amber-300">★ {c.rating.toFixed(1)}</div>
                  </div>
                </button>
              ))}
              {query && results.length === 0 && (
                <p className="px-2 py-3 text-sm text-purple-200/60">Không tìm thấy truyện khớp.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
