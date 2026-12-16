"use client";

import { useMemo, useState } from "react";
import { uid, useStore } from "@/lib/store";
import { adminMutate } from "@/lib/admin-api";
import { AdminTitle, Panel, btnCls, btnDanger, btnGhost, inputCls } from "@/components/admin-ui";
import type { Comic } from "@/lib/types";
import { AiSummaryPanel } from "@/components/ai-summary-panel";

const slugify = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export default function AdminComicsPage() {
  const { state, setState, toast } = useStore();
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Comic | null>(null);
  const [aiComic, setAiComic] = useState<Comic | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [form, setForm] = useState({ title: "", authorId: "", categoryId: "", synopsis: "", hue: 262 });

  const list = useMemo(
    () => state.comics.filter((c) => c.title.toLowerCase().includes(query.toLowerCase())),
    [state.comics, query],
  );

  const saveForm = async () => {
    if (!form.title.trim()) { toast("Nhập tên truyện đã"); return; }
    try {
      if (editing) {
        await adminMutate("comic.update", {
          id: editing.id, title: form.title,
          authorId: form.authorId || editing.authorId,
          categoryIds: form.categoryId ? [form.categoryId] : editing.categoryIds,
          synopsis: form.synopsis, hue: form.hue,
        });
        setState((s) => ({
          ...s,
          comics: s.comics.map((c) =>
            c.id === editing.id
              ? { ...c, title: form.title, authorId: form.authorId || c.authorId,
                  categoryIds: form.categoryId ? [form.categoryId] : c.categoryIds,
                  synopsis: form.synopsis, hue: form.hue }
              : c,
          ),
        }));
        toast(`Đã lưu “${form.title}”`);
        setEditing(null);
      } else {
        const comic: Comic = {
          id: uid("cm"), slug: slugify(form.title) || uid("truyen"),
          title: form.title, authorId: form.authorId || state.authors[0]?.id || "",
          categoryIds: form.categoryId ? [form.categoryId] : [],
          synopsis: form.synopsis || "Chưa có tóm tắt.", status: "ongoing",
          rating: 0, ratingCount: 0, views: 0, hue: form.hue,
          updatedAt: new Date().toISOString().slice(0, 10),
        };
        await adminMutate("comic.create", {
          id: comic.id, slug: comic.slug, title: comic.title,
          authorId: comic.authorId, categoryIds: comic.categoryIds,
          synopsis: comic.synopsis, status: comic.status, hue: comic.hue,
        });
        setState((s) => ({ ...s, comics: [comic, ...s.comics] }));
        toast(`Đã thêm truyện “${comic.title}”`);
      }
      setForm({ title: "", authorId: "", categoryId: "", synopsis: "", hue: 262 });
    } catch (e) {
      toast(e instanceof Error ? e.message : "Lỗi lưu truyện", "error");
    }
  };

  const setStatus = async (c: Comic, action: "comic.hide" | "comic.show", msg: string) => {
    try {
      await adminMutate(action, { id: c.id });
      setState((s) => ({
        ...s,
        comics: s.comics.map((x) =>
          x.id === c.id ? { ...x, status: action === "comic.hide" ? ("hidden" as const) : ("ongoing" as const) } : x),
      }));
      toast(msg);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Lỗi đổi trạng thái truyện", "error");
    }
  };

  // Xóa truyện hai bước ngay trên giao diện (không window.confirm —
  // trình duyệt tự động hóa tự hủy hộp thoại, người dùng thật dễ bấm nhầm).
  const remove = async (c: Comic) => {
    setDeletingId(c.id);
    try {
      await adminMutate("comic.delete", { id: c.id });
      setState((s) => ({
        ...s,
        comics: s.comics.filter((x) => x.id !== c.id),
        chapters: s.chapters.filter((ch) => ch.comicId !== c.id),
      }));
      setConfirmDeleteId(null);
      toast(`Đã xóa “${c.title}”`);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Lỗi xóa truyện", "error");
    } finally {
      setDeletingId(null);
    }
  };

  const statusLabel: Record<Comic["status"], string> = {
    ongoing: "Đang ra", completed: "Hoàn thành", pending: "Chờ duyệt",
    rejected: "Đã từ chối", hidden: "Đang ẩn",
  };

  return (
    <div className="space-y-5">
      <AdminTitle sub="Thêm/sửa/ẩn/xóa truyện. Thay đổi hiện ngay phía người dùng.">
        Quản lý truyện
      </AdminTitle>

      <Panel>
        <h2 className="mb-3 font-bold">{editing ? `Sửa: ${editing.title}` : "Thêm truyện mới"}</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <input className={inputCls} placeholder="Tên truyện" value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <select className={inputCls} value={form.authorId}
            onChange={(e) => setForm({ ...form, authorId: e.target.value })}>
            <option value="">— Chọn tác giả —</option>
            {state.authors.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          <select className={inputCls} value={form.categoryId}
            onChange={(e) => setForm({ ...form, categoryId: e.target.value })}>
            <option value="">— Chọn thể loại chính —</option>
            {state.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <label className="flex items-center gap-2 text-sm">
            Màu bìa
            <input type="range" min={0} max={360} value={form.hue}
              onChange={(e) => setForm({ ...form, hue: Number(e.target.value) })} />
            <span className="h-6 w-10 rounded" style={{ background: `hsl(${form.hue} 70% 40%)` }} />
          </label>
          <textarea className={`${inputCls} sm:col-span-2`} placeholder="Tóm tắt" rows={2}
            value={form.synopsis} onChange={(e) => setForm({ ...form, synopsis: e.target.value })} />
        </div>
        <div className="mt-3 flex gap-2">
          <button className={btnCls} onClick={saveForm}>{editing ? "Lưu thay đổi" : "Thêm truyện"}</button>
          {editing && (
            <button className={btnGhost} onClick={() => { setEditing(null); setForm({ title: "", authorId: "", categoryId: "", synopsis: "", hue: 262 }); }}>
              Hủy sửa
            </button>
          )}
        </div>
      </Panel>

      {aiComic && (
        <AiSummaryPanel
          key={aiComic.id}
          comicId={aiComic.id}
          title={aiComic.title}
          currentSynopsis={aiComic.synopsis}
          onSaved={(text) => {
            setState((s) => ({
              ...s,
              comics: s.comics.map((c) =>
                c.id === aiComic.id ? { ...c, synopsis: text } : c),
            }));
            setAiComic({ ...aiComic, synopsis: text });
          }}
          onClose={() => setAiComic(null)}
        />
      )}

      <Panel>
        <input className={`${inputCls} mb-3 w-full`} placeholder="Tìm truyện…"
          value={query} onChange={(e) => setQuery(e.target.value)} />
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-purple-200/60">
              <tr><th className="py-2 pr-3">Truyện</th><th className="pr-3">Trạng thái</th>
              <th className="pr-3">Chương</th><th className="pr-3">Lượt đọc</th><th>Thao tác</th></tr>
            </thead>
            <tbody className="divide-y divide-purple-500/15">
              {list.map((c) => (
                <tr key={c.id}>
                  <td className="py-2.5 pr-3 font-semibold">{c.title}</td>
                  <td className="pr-3">{statusLabel[c.status]}</td>
                  <td className="pr-3">{state.chapters.filter((ch) => ch.comicId === c.id).length}</td>
                  <td className="pr-3">{c.views.toLocaleString("vi-VN")}</td>
                  <td>
                    <div className="flex flex-wrap gap-1.5">
                      <button className={btnGhost} onClick={() => {
                        setEditing(c);
                        setForm({ title: c.title, authorId: c.authorId, categoryId: c.categoryIds[0] ?? "", synopsis: c.synopsis, hue: c.hue });
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}>Sửa</button>
                      {(c.status === "ongoing" || c.status === "completed") && (
                        <button className={btnGhost}
                          onClick={() => setStatus(c, "comic.hide", `Đã ẩn “${c.title}” khỏi trang người dùng`)}>
                          Ẩn
                        </button>
                      )}
                      {c.status === "hidden" && (
                        <button className={btnGhost}
                          onClick={() => setStatus(c, "comic.show", `Đã hiện lại “${c.title}”`)}>
                          Hiện lại
                        </button>
                      )}
                      <button className={btnGhost} onClick={() => {
                        setAiComic(c);
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}>🤖 AI tóm tắt</button>
                      {confirmDeleteId === c.id ? (
                        <>
                          <button className={btnDanger} disabled={deletingId === c.id}
                            onClick={() => remove(c)}>
                            {deletingId === c.id ? "Đang xóa…" : `Chắc chắn xóa “${c.title}” + toàn bộ chương`}
                          </button>
                          <button className={btnGhost} disabled={deletingId === c.id}
                            onClick={() => setConfirmDeleteId(null)}>Hủy</button>
                        </>
                      ) : (
                        <button className={btnDanger} onClick={() => setConfirmDeleteId(c.id)}>Xóa</button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
