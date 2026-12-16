"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useStore } from "@/lib/store";
import { adminMutate } from "@/lib/admin-api";
import { Panel, btnCls, btnGhost, inputCls } from "@/components/admin-ui";

interface Draft {
  summary: string;
  hook: string;
  tags: string[];
  model: string;
  ms: number;
}

/**
 * Panel AI tóm tắt truyện dùng chung (Quản lý truyện + trang cào):
 * mở là gọi AI viết nháp ngay, admin sửa nháp rồi mới lưu vào
 * comics.synopsis qua mutate comic.update. Thể loại gợi ý chỉ để
 * tham khảo, không tự gắn.
 */
export function AiSummaryPanel({
  comicId,
  title,
  currentSynopsis,
  onSaved,
  onClose,
}: {
  comicId: string;
  title: string;
  currentSynopsis: string;
  onSaved?: (newSynopsis: string) => void;
  onClose: () => void;
}) {
  const { toast } = useStore();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [embedding, setEmbedding] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [edited, setEdited] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [shownCurrent, setShownCurrent] = useState(currentSynopsis);
  const started = useRef(false);

  const generate = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/ai-summary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ comicId }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error ?? `Lỗi ${res.status}`);
      setDraft({
        summary: j.summary, hook: j.hook ?? "", tags: j.tags ?? [],
        model: j.model, ms: j.ms,
      });
      setEdited(j.summary);
      if (typeof j.currentSynopsis === "string") setShownCurrent(j.currentSynopsis);
      setSaved(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Lỗi gọi AI tóm tắt");
    } finally {
      setLoading(false);
    }
  }, [comicId]);

  // Mở panel là viết nháp luôn (một lần; "Viết lại" mới gọi tiếp để
  // không tốn lượt free của OpenRouter).
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void generate();
  }, [generate]);

  const save = async () => {
    const text = edited.trim();
    if (!text || saving) return;
    setSaving(true);
    try {
      await adminMutate("comic.update", { id: comicId, synopsis: text });
      setSaved(true);
      setShownCurrent(text);
      onSaved?.(text);
      toast(
        `Đã lưu tóm tắt AI cho “${title}”. Nhớ tạo lại embedding để tìm kiếm theo nghĩa cập nhật mô tả mới.`,
      );
    } catch (e) {
      toast(e instanceof Error ? e.message : "Lỗi lưu tóm tắt", "error");
    } finally {
      setSaving(false);
    }
  };

  const recreateEmbedding = async () => {
    if (embedding) return;
    setEmbedding(true);
    try {
      const res = await fetch("/api/admin/embeddings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ force: false }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error ?? `Lỗi ${res.status}`);
      toast(j.message ?? "Đã tạo lại embedding.");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Lỗi tạo embedding", "error");
    } finally {
      setEmbedding(false);
    }
  };

  const busy = loading || saving;

  return (
    <Panel className="border-purple-400/40">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="font-bold">🤖 AI tóm tắt: {title}</h2>
        {draft && (
          <span className="text-xs text-purple-200/50">
            model {draft.model} · {(draft.ms / 1000).toFixed(1)}s
          </span>
        )}
        <button className={`${btnGhost} ml-auto`} onClick={onClose} disabled={busy}>
          Đóng
        </button>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <div>
          <div className="mb-1 text-sm font-semibold text-purple-200/70">
            Mô tả hiện tại
          </div>
          <p className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded-lg bg-black/30 p-3 text-sm text-purple-100/80">
            {shownCurrent || "(chưa có mô tả)"}
          </p>
        </div>
        <div>
          <div className="mb-1 text-sm font-semibold text-purple-200/70">
            Bản nháp AI (sửa được trước khi lưu)
          </div>
          {loading ? (
            <p className="rounded-lg bg-black/30 p-3 text-sm text-purple-200/70">
              Đang nhờ AI viết tóm tắt… (model free có thể mất vài giây)
            </p>
          ) : (
            <textarea
              className={`${inputCls} w-full`}
              rows={7}
              value={edited}
              onChange={(e) => { setEdited(e.target.value); setSaved(false); }}
              placeholder="Bản nháp AI sẽ hiện ở đây…"
              disabled={!draft}
            />
          )}
          {draft?.hook && (
            <p className="mt-2 text-sm">
              <span className="font-semibold text-purple-200/70">Hook: </span>
              {draft.hook}
            </p>
          )}
          {draft && draft.tags.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-sm">
              <span className="font-semibold text-purple-200/70">
                Thể loại/từ khóa gợi ý (tham khảo, không tự gắn):
              </span>
              {draft.tags.map((t) => (
                <span
                  key={t}
                  className="rounded-full bg-purple-500/20 px-2.5 py-0.5 text-xs"
                >
                  {t}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {error && (
        <p className="mt-3 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">
          {error}
        </p>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        <button
          className={btnCls}
          onClick={save}
          disabled={busy || !edited.trim() || saved}
        >
          {saving ? "Đang lưu…" : saved ? "Đã lưu ✓" : "Lưu tóm tắt này"}
        </button>
        <button className={btnGhost} onClick={generate} disabled={busy}>
          {loading ? "Đang viết…" : "↻ Viết lại"}
        </button>
        {saved && (
          <button className={btnGhost} onClick={recreateEmbedding} disabled={embedding}>
            {embedding ? "Đang tạo embedding…" : "Tạo lại embedding cho kho truyện"}
          </button>
        )}
      </div>
      <p className="mt-2 text-xs text-purple-200/50">
        Mỗi lần “Viết lại” tốn 1 lượt OpenRouter (gói free 50 lượt/ngày với
        model :free). Lưu xong nên tạo lại embedding vì embedding cũ dựa
        trên mô tả cũ.
      </p>
    </Panel>
  );
}
