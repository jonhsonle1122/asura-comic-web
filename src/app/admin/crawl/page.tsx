"use client";

import Link from "next/link";
import { useState } from "react";
import { AdminTitle, Panel, btnCls, btnGhost, inputCls } from "@/components/admin-ui";
import { AiSummaryPanel } from "@/components/ai-summary-panel";

interface SearchResult {
  mangadexId: string;
  title: string;
  coverUrl: string | null;
  status: string;
  year: number | null;
  description: string;
}

interface ImportResult {
  comicId: string;
  comicSlug: string;
  title: string;
  chaptersAdded: number;
  chaptersSkipped: number;
  totalViChapters: number;
  log: string[];
}

export default function AdminCrawlPage() {
  const [keyword, setKeyword] = useState("");
  const [maxChapters, setMaxChapters] = useState(50);
  const [results, setResults] = useState<SearchResult[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [importingId, setImportingId] = useState<string | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const [imported, setImported] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [embedding, setEmbedding] = useState(false);
  const [embeddingMsg, setEmbeddingMsg] = useState<string | null>(null);
  const [embeddingError, setEmbeddingError] = useState<string | null>(null);
  const [showAiSummary, setShowAiSummary] = useState(false);

  const createEmbeddings = async (force = false) => {
    if (embedding) return;
    setEmbedding(true);
    setEmbeddingMsg(null);
    setEmbeddingError(null);
    try {
      const res = await fetch("/api/admin/embeddings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ force }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error ?? `Lỗi ${res.status}`);
      setEmbeddingMsg(j.message ?? `Đã xử lý ${j.processed} truyện.`);
    } catch (e) {
      setEmbeddingError(e instanceof Error ? e.message : "Lỗi tạo embedding");
    } finally {
      setEmbedding(false);
    }
  };

  const search = async () => {
    const kw = keyword.trim();
    if (!kw || searching) return;
    setSearching(true);
    setError(null);
    setImported(null);
    try {
      const res = await fetch("/api/admin/crawl/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ keyword: kw }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error ?? `Lỗi ${res.status}`);
      setResults(j.results);
      if (!j.results.length) setError("Không tìm thấy truyện nào có bản dịch tiếng Việt với từ khóa này.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Lỗi tìm kiếm");
    } finally {
      setSearching(false);
    }
  };

  const importComic = async (r: SearchResult) => {
    if (importingId) return;
    setImportingId(r.mangadexId);
    setError(null);
    setImported(null);
    setShowAiSummary(false);
    setLog([`Đang cào “${r.title}” từ MangaDex… (tối đa ${maxChapters} chương, có thể mất ~30 giây)`]);
    try {
      const res = await fetch("/api/admin/crawl/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mangadexId: r.mangadexId, maxChapters }),
      });
      const j = await res.json();
      if (Array.isArray(j.log)) setLog(j.log);
      if (!res.ok) throw new Error(j.error ?? `Lỗi ${res.status}`);
      setImported(j as ImportResult);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Lỗi cào truyện");
    } finally {
      setImportingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <AdminTitle sub="Cào truyện thật từ MangaDex API (bản dịch tiếng Việt do cộng đồng đóng góp). Truyện + chương ghi thẳng vào Supabase, bìa thật, ảnh chương lấy tươi từ MangaDex khi đọc.">
        Tool cào truyện — MangaDex
      </AdminTitle>

      <Panel>
        <div className="flex flex-wrap items-end gap-3">
          <label className="min-w-64 flex-1 text-sm">
            Từ khóa tìm truyện
            <input
              className={`${inputCls} mt-1 w-full`}
              placeholder="Ví dụ: chainsaw man, one piece…"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && search()}
            />
          </label>
          <label className="text-sm">
            Số chương tối đa / lần
            <select
              className={`${inputCls} mt-1 block`}
              value={maxChapters}
              onChange={(e) => setMaxChapters(Number(e.target.value))}
            >
              {[10, 20, 30, 50].map((n) => (
                <option key={n} value={n}>{n} chương đầu</option>
              ))}
            </select>
          </label>
          <button className={btnCls} onClick={search} disabled={searching || !keyword.trim()}>
            {searching ? "Đang tìm…" : "🔍 Tìm trên MangaDex"}
          </button>
        </div>
        <p className="mt-2 text-xs text-purple-200/50">
          Chỉ hiện truyện có bản dịch tiếng Việt. Mỗi lần cào tối đa 50 chương để tránh
          timeout — cào lại cùng truyện sẽ bổ sung/cập nhật, chương đã có được bỏ qua.
          Cần biến môi trường SUPABASE_SERVICE_ROLE_KEY trên Vercel (xem README).
        </p>
        {error && (
          <p className="mt-3 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">
            {error}
          </p>
        )}
      </Panel>

      {results && results.length > 0 && (
        <Panel>
          <h2 className="mb-3 font-bold">Kết quả ({results.length} truyện)</h2>
          <ul className="space-y-3">
            {results.map((r) => (
              <li
                key={r.mangadexId}
                className="flex gap-4 rounded-xl border border-purple-500/20 bg-black/20 p-3"
              >
                {r.coverUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={`/api/img?url=${encodeURIComponent(r.coverUrl)}`}
                    alt={r.title}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="aspect-[3/4] w-20 shrink-0 rounded-lg object-cover"
                  />
                ) : (
                  <div className="flex aspect-[3/4] w-20 shrink-0 items-center justify-center rounded-lg bg-purple-600/25 text-2xl">
                    📖
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="font-bold">{r.title}</div>
                  <div className="text-xs text-purple-200/60">
                    {r.status === "completed" ? "Hoàn thành" : "Đang ra"}
                    {r.year ? ` · ${r.year}` : ""} · MangaDex ID {r.mangadexId.slice(0, 8)}…
                  </div>
                  <p className="mt-1 line-clamp-3 text-sm text-purple-100/80">{r.description}</p>
                  <button
                    className={`${btnCls} mt-2`}
                    onClick={() => importComic(r)}
                    disabled={importingId !== null}
                  >
                    {importingId === r.mangadexId ? "Đang cào…" : "⬇ Cào truyện này"}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Panel>
        <h2 className="mb-1 font-bold">🤖 Embedding AI — tìm kiếm theo nghĩa + gợi ý truyện</h2>
        <p className="mb-3 text-sm text-purple-200/60">
          Nhúng tiêu đề + thể loại + mô tả của kho truyện bằng Gemini
          (gemini-embedding-001) để độc giả tìm theo mô tả như “tu tiên main
          giấu nghề” và trang truyện gợi ý truyện tương tự. Chạy sau khi cào
          thêm truyện mới; truyện đã có embedding mới nhất sẽ tự bỏ qua
          (tối đa 100 truyện/lần). Cần chạy supabase/add-embedding.sql một
          lần và gắn GEMINI_API_KEY trên Vercel — thiếu thì bấm nút sẽ hiện
          hướng dẫn cụ thể.
        </p>
        <div className="flex flex-wrap gap-2">
          <button className={btnCls} onClick={() => createEmbeddings(false)} disabled={embedding}>
            {embedding ? "Đang tạo embedding…" : "Tạo embedding AI cho kho truyện"}
          </button>
          <button className={btnGhost} onClick={() => createEmbeddings(true)} disabled={embedding}>
            Tạo lại toàn bộ
          </button>
        </div>
        {embeddingMsg && (
          <p className="mt-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-sm">
            ✅ {embeddingMsg}
          </p>
        )}
        {embeddingError && (
          <p className="mt-3 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm">
            {embeddingError}
          </p>
        )}
      </Panel>

      {(log.length > 0 || imported) && (
        <Panel>
          <h2 className="mb-2 font-bold">Kết quả cào</h2>
          {imported && (
            <div className="mb-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-sm">
              ✅ Đã cào “{imported.title}”: thêm {imported.chaptersAdded} chương mới,
              bỏ qua {imported.chaptersSkipped} (tổng {imported.totalViChapters} chương tiếng Việt
              hợp lệ trên MangaDex).{" "}
              <Link href={`/comic/${imported.comicSlug}`} className="font-semibold text-emerald-300 underline">
                Xem truyện →
              </Link>
              {!showAiSummary && (
                <button
                  className={`${btnCls} ml-3`}
                  onClick={() => setShowAiSummary(true)}
                >
                  🤖 AI tóm tắt truyện vừa cào
                </button>
              )}
            </div>
          )}
          <pre className="whitespace-pre-wrap rounded-lg bg-black/50 p-4 font-mono text-sm text-emerald-300">
            {log.join("\n")}
          </pre>
          {imported && imported.totalViChapters > maxChapters && (
            <p className="mt-2 text-xs text-purple-200/60">
              Truyện còn chương chưa cào (giới hạn {maxChapters}/lần, cào từ chương đầu).
              Muốn lấy tiếp các chương sau cần nâng giới hạn hoặc chạy nhiều đợt — xem README.
            </p>
          )}
          <button className={`${btnGhost} mt-3`} onClick={() => { setLog([]); setImported(null); setShowAiSummary(false); }}>
            Xóa log
          </button>
        </Panel>
      )}

      {imported && showAiSummary && (
        <AiSummaryPanel
          key={imported.comicId}
          comicId={imported.comicId}
          title={imported.title}
          currentSynopsis=""
          onClose={() => setShowAiSummary(false)}
        />
      )}
    </div>
  );
}
