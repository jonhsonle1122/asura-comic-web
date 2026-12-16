"use client";

import { useMemo, useState } from "react";
import { uid, useStore } from "@/lib/store";
import { adminMutate } from "@/lib/admin-api";
import { AdminTitle, Panel, btnCls, btnDanger, btnGhost, inputCls } from "@/components/admin-ui";
import type { Chapter } from "@/lib/types";
import PageEditor from "@/components/page-editor";

export default function AdminChaptersPage() {
  const { state, setState, toast } = useStore();
  const [comicId, setComicId] = useState(state.comics[0]?.id ?? "");
  const [form, setForm] = useState({ title: "", isPremium: false, pageCount: 7 });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [pagesOpenId, setPagesOpenId] = useState<string | null>(null);
  const [confirmDeleteChapterId, setConfirmDeleteChapterId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({ number: 1, title: "", isPremium: false, pageCount: 7 });

  const startEdit = (ch: Chapter) => {
    setEditingId(ch.id);
    setEditForm({ number: ch.number, title: ch.title, isPremium: ch.isPremium, pageCount: ch.pageCount });
  };

  const saveEdit = async (ch: Chapter) => {
    const updated: Chapter = {
      ...ch,
      number: Math.max(1, Math.floor(editForm.number) || ch.number),
      title: editForm.title.trim() || `Chương ${editForm.number}`,
      isPremium: editForm.isPremium,
      pageCount: Math.max(1, Math.floor(editForm.pageCount) || ch.pageCount),
    };
    try {
      await adminMutate("chapter.update", {
        id: ch.id, number: updated.number, title: updated.title,
        isPremium: updated.isPremium, pageCount: updated.pageCount,
      });
      setState((s) => ({
        ...s,
        chapters: s.chapters.map((x) => (x.id === ch.id ? updated : x)),
      }));
      setEditingId(null);
      toast(`Đã sửa chương ${updated.number}`);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Lỗi sửa chương", "error");
    }
  };

  const comic = state.comics.find((c) => c.id === comicId);
  const chapters = useMemo(
    () => state.chapters.filter((c) => c.comicId === comicId).sort((a, b) => b.number - a.number),
    [state.chapters, comicId],
  );
  const nextNumber = chapters.reduce((m, c) => Math.max(m, c.number), 0) + 1;

  const addChapter = async () => {
    if (!comic) return;
    const chapter: Chapter = {
      id: uid("ch"), comicId: comic.id, number: nextNumber,
      title: form.title.trim() || `Chương ${nextNumber}`,
      isPremium: form.isPremium, views: 0,
      createdAt: new Date().toISOString().slice(0, 10),
      pageCount: form.pageCount,
    };
    try {
      await adminMutate("chapter.create", {
        id: chapter.id, comicId: comic.id, number: chapter.number,
        title: chapter.title, isPremium: chapter.isPremium,
        pageCount: chapter.pageCount,
      });
      setState((s) => ({
        ...s,
        chapters: [...s.chapters, chapter],
        comics: s.comics.map((c) =>
          c.id === comic.id ? { ...c, updatedAt: chapter.createdAt } : c,
        ),
      }));
      toast(`Đã thêm chương ${nextNumber} cho “${comic.title}” — đọc được ngay phía người dùng`);
      setForm({ title: "", isPremium: false, pageCount: 7 });
    } catch (e) {
      toast(e instanceof Error ? e.message : "Lỗi thêm chương", "error");
    }
  };

  const togglePremium = async (ch: Chapter) => {
    try {
      await adminMutate("chapter.togglePremium", { id: ch.id, isPremium: !ch.isPremium });
      setState((s) => ({
        ...s,
        chapters: s.chapters.map((x) =>
          x.id === ch.id ? { ...x, isPremium: !x.isPremium } : x,
        ),
      }));
      toast(ch.isPremium ? `Đã mở khóa chương ${ch.number}` : `Đã khóa Premium chương ${ch.number}`);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Lỗi đổi khóa Premium", "error");
    }
  };

  const removeChapter = async (ch: Chapter) => {
    try {
      await adminMutate("chapter.delete", { id: ch.id });
      setState((s) => ({ ...s, chapters: s.chapters.filter((x) => x.id !== ch.id) }));
      setConfirmDeleteChapterId(null);
      toast(`Đã xóa chương ${ch.number}`);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Lỗi xóa chương", "error");
    }
  };

  return (
    <div className="space-y-5">
      <AdminTitle sub="Thêm chương mới (kể cả khóa Premium), sửa hoặc xóa chương.">
        Quản lý chương
      </AdminTitle>

      <Panel>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm">Truyện
            <select className={`${inputCls} mt-1 w-full`} value={comicId}
              onChange={(e) => setComicId(e.target.value)}>
              {state.comics.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
          </label>
          <label className="text-sm">Tiêu đề chương {nextNumber} (để trống = mặc định)
            <input className={`${inputCls} mt-1 w-full`} value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder={`Chương ${nextNumber}`} />
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={form.isPremium}
              onChange={(e) => setForm({ ...form, isPremium: e.target.checked })} />
            Khóa Premium chương này
          </label>
          <label className="text-sm">Số trang mẫu
            <input type="number" min={1} max={50} className={`${inputCls} ml-2 w-24`}
              value={form.pageCount}
              onChange={(e) => setForm({ ...form, pageCount: Number(e.target.value) })} />
          </label>
        </div>
        <button className={`${btnCls} mt-3`} onClick={addChapter}>
          Thêm chương {nextNumber}
        </button>
        <p className="mt-2 text-xs text-purple-200/50">
          Bấm nút “Trang” ở mỗi chương để sửa bên trong: tải ảnh trang lên, thay ảnh,
          xóa trang, đổi thứ tự. Chương cào MangaDex bấm “Nhập trang từ nguồn về web”
          trước. Chưa có trang lưu thì chương mẫu dùng panel tự vẽ.
        </p>
      </Panel>

      <Panel>
        <h2 className="mb-3 font-bold">
          {comic?.title} — {chapters.length} chương
        </h2>
        <ul className="divide-y divide-purple-500/15">
          {chapters.map((ch) => (
            <li key={ch.id} className="flex flex-wrap items-center gap-2 py-2.5 text-sm">
              <span className="font-semibold">Chương {ch.number}</span>
              <span className="text-purple-200/60">{ch.title}</span>
              {ch.isPremium && (
                <span className="rounded bg-amber-400 px-2 py-0.5 text-[11px] font-bold text-black">PREMIUM</span>
              )}
              <span className="text-purple-200/50">
                {ch.views.toLocaleString("vi-VN")} lượt đọc · {ch.createdAt}
              </span>
              <span className="ml-auto flex gap-1.5">
                <button className={btnGhost} onClick={() => startEdit(ch)}>Sửa</button>
                <button className={btnGhost}
                  onClick={() => setPagesOpenId(pagesOpenId === ch.id ? null : ch.id)}>
                  Trang
                </button>
                <button className={btnGhost} onClick={() => togglePremium(ch)}>
                  {ch.isPremium ? "Mở khóa" : "Khóa Premium"}
                </button>
                {confirmDeleteChapterId === ch.id ? (
                  <button className={btnDanger} onClick={() => removeChapter(ch)}>
                    Chắc chắn xóa chương {ch.number}
                  </button>
                ) : (
                  <button className={btnDanger}
                    onClick={() => setConfirmDeleteChapterId(ch.id)}>Xóa?</button>
                )}
              </span>
              {editingId === ch.id && (
                <div className="mt-2 grid w-full gap-3 rounded-lg bg-purple-500/10 p-3 sm:grid-cols-4">
                  <label className="text-sm">Số chương
                    <input type="number" min={1} className={`${inputCls} mt-1 w-full`}
                      value={editForm.number}
                      onChange={(e) => setEditForm({ ...editForm, number: Number(e.target.value) })} />
                  </label>
                  <label className="text-sm sm:col-span-2">Tiêu đề chương
                    <input className={`${inputCls} mt-1 w-full`} value={editForm.title}
                      onChange={(e) => setEditForm({ ...editForm, title: e.target.value })} />
                  </label>
                  <label className="text-sm">Số trang mẫu
                    <input type="number" min={1} max={50} className={`${inputCls} mt-1 w-full`}
                      value={editForm.pageCount}
                      onChange={(e) => setEditForm({ ...editForm, pageCount: Number(e.target.value) })} />
                  </label>
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={editForm.isPremium}
                      onChange={(e) => setEditForm({ ...editForm, isPremium: e.target.checked })} />
                    Khóa Premium chương này
                  </label>
                  <span className="flex gap-1.5 sm:col-span-3 sm:justify-end">
                    <button className={btnGhost} onClick={() => setEditingId(null)}>Hủy</button>
                    <button className={btnCls} onClick={() => saveEdit(ch)}>Lưu thay đổi</button>
                  </span>
                </div>
              )}
              {pagesOpenId === ch.id && (
                <PageEditor
                  chapter={ch}
                  toast={toast}
                  onPageCount={(chapterId, count) =>
                    setState((s) => ({
                      ...s,
                      chapters: s.chapters.map((x) =>
                        x.id === chapterId ? { ...x, pageCount: count } : x,
                      ),
                    }))
                  }
                />
              )}
            </li>
          ))}
          {chapters.length === 0 && <li className="py-4 text-purple-200/60">Truyện chưa có chương nào.</li>}
        </ul>
      </Panel>
    </div>
  );
}
