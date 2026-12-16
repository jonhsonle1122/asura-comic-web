"use client";

import { useState } from "react";
import { uid, useStore } from "@/lib/store";
import { adminMutate } from "@/lib/admin-api";
import { AdminTitle, Panel, btnCls, btnDanger, btnGhost, inputCls } from "@/components/admin-ui";

const slugify = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export default function AdminCategoriesPage() {
  const { state, setState, toast } = useStore();
  const [name, setName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);

  const save = async () => {
    if (!name.trim()) { toast("Nhập tên thể loại đã"); return; }
    try {
      if (editingId) {
        await adminMutate("category.update", { id: editingId, name, slug: slugify(name) });
        setState((s) => ({
          ...s,
          categories: s.categories.map((c) =>
            c.id === editingId ? { ...c, name, slug: slugify(name) } : c,
          ),
        }));
        toast(`Đã lưu thể loại “${name}”`);
        setEditingId(null);
      } else {
        const cat = { id: uid("cat"), name, slug: slugify(name) };
        await adminMutate("category.create", cat);
        setState((s) => ({ ...s, categories: [...s.categories, cat] }));
        toast(`Đã thêm thể loại “${name}” — xuất hiện ngay ở menu Thể loại và Duyệt truyện`);
      }
      setName("");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Lỗi lưu thể loại", "error");
    }
  };

  const remove = async (c: { id: string; name: string }) => {
    try {
      await adminMutate("category.delete", { id: c.id });
      setState((s) => ({
        ...s,
        categories: s.categories.filter((x) => x.id !== c.id),
        comics: s.comics.map((x) => ({
          ...x, categoryIds: x.categoryIds.filter((id) => id !== c.id),
        })),
      }));
      toast(`Đã xóa thể loại “${c.name}”`);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Lỗi xóa thể loại", "error");
    }
  };

  return (
    <div className="space-y-5">
      <AdminTitle sub="Thể loại mới xuất hiện ngay ở menu Thể loại và bộ lọc Duyệt truyện.">
        Quản lý thể loại
      </AdminTitle>
      <Panel>
        <div className="flex flex-wrap gap-2">
          <input className={inputCls} placeholder="Tên thể loại (ví dụ: Đô thị)" value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && save()} />
          <button className={btnCls} onClick={save}>{editingId ? "Lưu" : "Thêm thể loại"}</button>
          {editingId && (
            <button className={btnGhost} onClick={() => { setEditingId(null); setName(""); }}>Hủy</button>
          )}
        </div>
      </Panel>
      <Panel>
        <ul className="divide-y divide-purple-500/15">
          {state.categories.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-2 py-2.5 text-sm">
              <span className="font-semibold">{c.name}</span>
              <span className="text-purple-200/50">/{c.slug} · {state.comics.filter((x) => x.categoryIds.includes(c.id)).length} truyện</span>
              <span className="ml-auto flex gap-1.5">
                <button className={btnGhost} onClick={() => { setEditingId(c.id); setName(c.name); }}>Sửa</button>
                <button className={btnDanger} onClick={() => remove(c)}>Xóa</button>
              </span>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
