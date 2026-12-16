"use client";

import { useState } from "react";
import { uid, useStore } from "@/lib/store";
import { adminMutate } from "@/lib/admin-api";
import { AdminTitle, Panel, btnCls, btnDanger, btnGhost, inputCls } from "@/components/admin-ui";

export default function AdminAuthorsPage() {
  const { state, setState, toast } = useStore();
  const [name, setName] = useState("");
  const [bio, setBio] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);

  const save = async () => {
    if (!name.trim()) { toast("Nhập tên tác giả đã"); return; }
    try {
      if (editingId) {
        await adminMutate("author.update", { id: editingId, name, bio });
        setState((s) => ({
          ...s,
          authors: s.authors.map((a) => (a.id === editingId ? { ...a, name, bio } : a)),
        }));
        toast(`Đã lưu tác giả “${name}”`);
        setEditingId(null);
      } else {
        const author = { id: uid("au"), name, bio };
        await adminMutate("author.create", author);
        setState((s) => ({ ...s, authors: [...s.authors, author] }));
        toast(`Đã thêm tác giả “${name}”`);
      }
      setName(""); setBio("");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Lỗi lưu tác giả", "error");
    }
  };

  const remove = async (a: { id: string; name: string }) => {
    if (state.comics.some((c) => c.authorId === a.id)) {
      toast("Tác giả đang có truyện — không xóa được");
      return;
    }
    try {
      await adminMutate("author.delete", { id: a.id });
      setState((s) => ({ ...s, authors: s.authors.filter((x) => x.id !== a.id) }));
      toast(`Đã xóa tác giả “${a.name}”`);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Lỗi xóa tác giả", "error");
    }
  };

  return (
    <div className="space-y-5">
      <AdminTitle>Quản lý tác giả</AdminTitle>
      <Panel>
        <div className="flex flex-wrap gap-2">
          <input className={inputCls} placeholder="Tên tác giả" value={name}
            onChange={(e) => setName(e.target.value)} />
          <input className={`${inputCls} flex-1`} placeholder="Giới thiệu ngắn" value={bio}
            onChange={(e) => setBio(e.target.value)} />
          <button className={btnCls} onClick={save}>{editingId ? "Lưu" : "Thêm tác giả"}</button>
          {editingId && (
            <button className={btnGhost} onClick={() => { setEditingId(null); setName(""); setBio(""); }}>
              Hủy
            </button>
          )}
        </div>
      </Panel>
      <Panel>
        <ul className="divide-y divide-purple-500/15">
          {state.authors.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-2 py-2.5 text-sm">
              <span className="font-semibold">{a.name}</span>
              <span className="text-purple-200/60">{a.bio}</span>
              <span className="text-purple-200/50">
                · {state.comics.filter((c) => c.authorId === a.id).length} truyện
              </span>
              <span className="ml-auto flex gap-1.5">
                <button className={btnGhost} onClick={() => { setEditingId(a.id); setName(a.name); setBio(a.bio ?? ""); }}>
                  Sửa
                </button>
                <button className={btnDanger} onClick={() => remove(a)}>Xóa</button>
              </span>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
