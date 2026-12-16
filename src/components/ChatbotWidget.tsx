"use client";

/**
 * Chatbot gợi ý truyện cho độc giả: nút nổi góc dưới-phải trên mọi
 * trang người dùng (ẩn trong /admin), khung chat tông tím tối,
 * thẻ truyện bấm sang trang truyện, hội thoại giữ trong sessionStorage
 * để chuyển trang không mất.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import Cover from "./Cover";

interface ComicCardData {
  id: string;
  slug: string;
  title: string;
  coverUrl: string | null;
  hue: number;
  rating: number;
  categories: string[];
}

interface ChatEntry {
  role: "user" | "assistant";
  content: string;
  comics?: ComicCardData[];
}

const STORAGE_KEY = "asura-chatbot-v1";
const SUGGESTIONS = [
  "Truyện hành động main bá",
  "Ngôn tình ngọt ít chương",
  "Tu tiên giấu nghề",
];

const GREETING: ChatEntry = {
  role: "assistant",
  content:
    "Chào bạn! Mình là trợ lý gợi ý truyện. Bạn thích đọc thể loại gì, " +
    "main bá hay nhẹ nhàng, nhiều chương hay ít chương? Nhắn gu của bạn, mình lục kho gợi đúng truyện nhé.",
};

export default function ChatbotWidget() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [entries, setEntries] = useState<ChatEntry[]>([GREETING]);
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const loaded = useRef(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as ChatEntry[];
        if (Array.isArray(parsed) && parsed.length) setEntries(parsed.slice(-30));
      }
    } catch { /* ignore */ }
    loaded.current = true;
  }, []);

  useEffect(() => {
    if (!loaded.current) return;
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(entries.slice(-30)));
    } catch { /* ignore */ }
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [entries, open, thinking]);

  if (pathname?.startsWith("/admin")) return null;

  const send = async (text: string) => {
    const question = text.trim().slice(0, 500);
    if (!question || thinking) return;
    const next: ChatEntry[] = [...entries, { role: "user", content: question }];
    setEntries(next);
    setInput("");
    setThinking(true);
    try {
      const res = await fetch("/api/chatbot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: next.slice(-12).map(({ role, content }) => ({ role, content })),
        }),
      });
      const j = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        reply?: string;
        comics?: ComicCardData[];
        error?: string;
      };
      if (!res.ok || !j.reply) {
        setEntries((e) => [
          ...e,
          {
            role: "assistant",
            content: j.error || "Mình đang trục trặc chút, bạn thử hỏi lại sau ít giây nhé.",
          },
        ]);
      } else {
        setEntries((e) => [
          ...e,
          { role: "assistant", content: j.reply as string, comics: j.comics ?? [] },
        ]);
      }
    } catch {
      setEntries((e) => [
        ...e,
        { role: "assistant", content: "Mạng đang chập chờn, bạn gửi lại giúp mình nhé." },
      ]);
    } finally {
      setThinking(false);
    }
  };

  return (
    <>
      {!open && (
        <button
          onClick={() => setOpen(true)}
          className="fixed bottom-4 right-4 z-[90] rounded-full bg-purple-600 px-4 py-3 text-sm font-bold text-white shadow-lg shadow-purple-900/50 transition hover:bg-purple-500"
          aria-label="Mở chatbot gợi ý truyện"
        >
          🤖 Gợi ý truyện
        </button>
      )}
      {open && (
        <div className="fixed bottom-4 right-4 z-[90] flex h-[min(560px,calc(100dvh-2rem))] w-[min(380px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-purple-500/40 bg-[#150b28] shadow-2xl shadow-black/60">
          <div className="flex items-center gap-2 border-b border-purple-500/25 bg-purple-900/40 px-4 py-3">
            <span className="text-lg">🤖</span>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-bold text-white">Trợ lý gợi ý truyện</div>
              <div className="text-xs text-purple-200/60">Nhắn gu của bạn, mình gợi truyện trong kho</div>
            </div>
            <button
              onClick={() => setOpen(false)}
              className="rounded-lg px-2 py-1 text-purple-200/70 transition hover:bg-purple-500/20 hover:text-white"
              aria-label="Đóng chatbot"
            >
              ✕
            </button>
          </div>

          <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-3 py-3">
            {entries.map((entry, i) => (
              <div key={i} className={entry.role === "user" ? "flex justify-end" : "flex justify-start"}>
                <div
                  className={
                    entry.role === "user"
                      ? "max-w-[85%] rounded-2xl rounded-br-sm bg-purple-600 px-3 py-2 text-sm text-white"
                      : "max-w-[92%] rounded-2xl rounded-bl-sm bg-purple-500/15 px-3 py-2 text-sm text-purple-50"
                  }
                >
                  <p className="whitespace-pre-wrap leading-relaxed">{entry.content}</p>
                  {entry.comics && entry.comics.length > 0 && (
                    <div className="mt-2 space-y-2">
                      {entry.comics.map((comic) => (
                        <Link
                          key={comic.id}
                          href={`/comic/${comic.slug}`}
                          onClick={() => setOpen(false)}
                          className="flex items-center gap-3 rounded-xl bg-black/30 p-2 transition hover:bg-purple-500/25"
                        >
                          <div className="w-10 shrink-0">
                            <Cover title={comic.title} hue={comic.hue} coverUrl={comic.coverUrl ?? undefined} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-semibold text-white">{comic.title}</div>
                            <div className="truncate text-xs text-purple-200/60">
                              ⭐ {comic.rating.toFixed(1)}
                              {comic.categories.length ? ` · ${comic.categories.join(", ")}` : ""}
                            </div>
                          </div>
                          <span className="shrink-0 text-xs font-bold text-purple-300">Đọc →</span>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {thinking && (
              <div className="flex justify-start">
                <div className="rounded-2xl rounded-bl-sm bg-purple-500/15 px-3 py-2 text-sm text-purple-200/70">
                  Đang lục kho truyện<span className="animate-pulse">…</span>
                </div>
              </div>
            )}
          </div>

          <div className="border-t border-purple-500/25 px-3 py-2">
            <div className="mb-2 flex flex-wrap gap-1.5">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  onClick={() => send(s)}
                  disabled={thinking}
                  className="rounded-full border border-purple-500/40 px-2.5 py-1 text-xs text-purple-100 transition hover:bg-purple-500/25 disabled:opacity-50"
                >
                  {s}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") send(input);
                }}
                maxLength={500}
                placeholder="Vd: truyện báo thù, main lạnh lùng…"
                className="min-w-0 flex-1 rounded-xl border border-purple-500/30 bg-black/30 px-3 py-2 text-sm text-white placeholder:text-purple-200/40 focus:border-purple-400 focus:outline-none"
              />
              <button
                onClick={() => send(input)}
                disabled={thinking || !input.trim()}
                className="shrink-0 rounded-xl bg-purple-600 px-3 py-2 text-sm font-bold text-white transition hover:bg-purple-500 disabled:opacity-50"
              >
                Gửi
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
