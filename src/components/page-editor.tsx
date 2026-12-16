"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { btnCls, btnDanger, btnGhost } from "@/components/admin-ui";
import type { Chapter } from "@/lib/types";

interface StoredPage {
  id: string;
  chapterId: string;
  pageIndex: number;
  imageUrl: string;
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, init);
  const j = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(typeof j.error === "string" ? j.error : `Lỗi ${res.status}`);
  }
  return j as T;
}

/**
 * Trình sửa trang trong chương: lưới thumbnail trang đã lưu tại web,
 * tải thêm ảnh, thay ảnh, xóa (xác nhận hai bước, không window.confirm),
 * đổi vị trí ← →, nhập trang từ nguồn MangaDex về web.
 */
export default function PageEditor({
  chapter,
  toast,
  onPageCount,
}: {
  chapter: Chapter;
  toast: (msg: string, kind?: "ok" | "error") => void;
  onPageCount: (chapterId: string, count: number) => void;
}) {
  const [pages, setPages] = useState<StoredPage[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const replacePageIdRef = useRef<string | null>(null);
  const isMangadex = chapter.sourceUrl?.startsWith("mangadex:");

  const apply = useCallback(
    (next: StoredPage[]) => {
      setPages(next);
      if (next.length > 0) onPageCount(chapter.id, next.length);
    },
    [chapter.id, onPageCount],
  );

  useEffect(() => {
    let cancelled = false;
    api<{ pages: StoredPage[] }>(
      `/api/admin/chapter-pages?chapterId=${encodeURIComponent(chapter.id)}`,
    )
      .then((r) => {
        if (!cancelled) setPages(r.pages);
      })
      .catch((e) => {
        if (!cancelled) {
          setPages([]);
          toast(e instanceof Error ? e.message : "Lỗi tải danh sách trang", "error");
        }
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapter.id]);

  const run = async (fn: () => Promise<StoredPage[]>, doneMsg: string) => {
    setBusy(true);
    try {
      apply(await fn());
      toast(doneMsg);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Lỗi trình sửa trang", "error");
    } finally {
      setBusy(false);
      setConfirmDeleteId(null);
    }
  };

  const upload = () =>
    run(async () => {
      const form = new FormData();
      form.set("chapterId", chapter.id);
      for (const f of selectedFiles) form.append("files", f);
      const r = await api<{ pages: StoredPage[]; added: number }>(
        "/api/admin/chapter-pages",
        { method: "POST", body: form },
      );
      setSelectedFiles([]);
      return r.pages;
    }, `Đã tải ${selectedFiles.length} trang lên chương ${chapter.number}`);

  const importSource = () =>
    run(async () => {
      const r = await api<{ pages: StoredPage[]; imported: number }>(
        "/api/admin/chapter-pages/import-source",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chapterId: chapter.id }),
        },
      );
      return r.pages;
    }, `Đã nhập trang chương ${chapter.number} từ MangaDex về web`);

  const removePage = (page: StoredPage) =>
    run(async () => {
      const r = await api<{ pages: StoredPage[] }>("/api/admin/chapter-pages", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pageId: page.id }),
      });
      return r.pages;
    }, `Đã xóa trang ${page.pageIndex}`);

  const move = (index: number, dir: -1 | 1) => {
    if (!pages) return;
    const target = index + dir;
    if (target < 0 || target >= pages.length) return;
    const ids = pages.map((p) => p.id);
    [ids[index], ids[target]] = [ids[target], ids[index]];
    void run(async () => {
      const r = await api<{ pages: StoredPage[] }>(
        "/api/admin/chapter-pages/reorder",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chapterId: chapter.id, pageIds: ids }),
        },
      );
      return r.pages;
    }, "Đã đổi thứ tự trang");
  };

  const onReplaceFile = (file: File | undefined) => {
    const pageId = replacePageIdRef.current;
    if (!file || !pageId) return;
    void run(async () => {
      const form = new FormData();
      form.set("pageId", pageId);
      form.set("file", file);
      const r = await api<{ pages: StoredPage[] }>(
        "/api/admin/chapter-pages/replace",
        { method: "POST", body: form },
      );
      return r.pages;
    }, "Đã thay ảnh trang");
  };

  return (
    <div className="mt-2 w-full rounded-lg bg-purple-500/10 p-3">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span className="font-semibold">
          Trang trong chương {chapter.number}
          {pages ? ` — ${pages.length} trang đã lưu tại web` : ""}
        </span>
        {isMangadex && (
          <button className={`${btnGhost} ml-auto`} disabled={busy} onClick={importSource}>
            {busy ? "Đang xử lý…" : "Nhập trang từ nguồn về web để sửa"}
          </button>
        )}
      </div>

      {pages === null ? (
        <p className="text-sm text-purple-200/60">Đang tải danh sách trang…</p>
      ) : pages.length === 0 ? (
        <p className="mb-3 text-sm text-purple-200/70">
          {isMangadex
            ? "Chương cào từ MangaDex — ảnh lấy từ nguồn, chưa lưu tại web. Bấm “Nhập trang từ nguồn về web để sửa” để tải ảnh về rồi sửa từng trang."
            : "Chương mẫu đang dùng panel tự vẽ. Tải ảnh trang lên là reader hiện ảnh thật thay panel mẫu."}
        </p>
      ) : (
        <div className="mb-3 grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-8">
          {pages.map((page, i) => (
            <div
              key={page.id}
              className="overflow-hidden rounded-lg border border-purple-500/25 bg-black/40"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={page.imageUrl}
                alt={`Trang ${page.pageIndex}`}
                loading="lazy"
                className="aspect-[3/4] w-full object-cover object-top"
              />
              <div className="space-y-1 p-1.5 text-center">
                <div className="text-xs font-semibold">Trang {page.pageIndex}</div>
                <div className="flex justify-center gap-1">
                  <button
                    className={btnGhost}
                    disabled={busy || i === 0}
                    onClick={() => move(i, -1)}
                    title="Đưa trang lên trước"
                  >
                    ←
                  </button>
                  <button
                    className={btnGhost}
                    disabled={busy || i === pages.length - 1}
                    onClick={() => move(i, 1)}
                    title="Đưa trang xuống sau"
                  >
                    →
                  </button>
                </div>
                <button
                  className={`${btnGhost} w-full`}
                  disabled={busy}
                  onClick={() => {
                    replacePageIdRef.current = page.id;
                    replaceInputRef.current?.click();
                  }}
                >
                  Thay ảnh
                </button>
                {confirmDeleteId === page.id ? (
                  <button
                    className={`${btnDanger} w-full`}
                    disabled={busy}
                    onClick={() => removePage(page)}
                  >
                    Chắc chắn xóa
                  </button>
                ) : (
                  <button
                    className={`${btnDanger} w-full`}
                    disabled={busy}
                    onClick={() => setConfirmDeleteId(page.id)}
                  >
                    Xóa?
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
          className="text-sm"
          onChange={(e) => setSelectedFiles(Array.from(e.target.files ?? []))}
        />
        <button
          className={btnCls}
          disabled={busy || selectedFiles.length === 0}
          onClick={upload}
        >
          {busy
            ? "Đang xử lý…"
            : `Tải trang lên${selectedFiles.length ? ` (${selectedFiles.length} ảnh)` : ""}`}
        </button>
        <span className="text-xs text-purple-200/50">
          jpg/png/webp/gif/avif, mỗi ảnh ≤10MB, tối đa 100 ảnh/lần, nối tiếp cuối chương.
        </span>
      </div>
      <input
        ref={replaceInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
        className="hidden"
        onChange={(e) => {
          onReplaceFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </div>
  );
}
