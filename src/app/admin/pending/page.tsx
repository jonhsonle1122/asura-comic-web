"use client";

import { useStore } from "@/lib/store";
import { adminMutate } from "@/lib/admin-api";
import { AdminTitle, Panel, btnCls, btnDanger } from "@/components/admin-ui";
import Cover from "@/components/Cover";

export default function PendingPage() {
  const { state, setState, toast } = useStore();
  const pending = state.comics.filter((c) => c.status === "pending");

  const decide = async (id: string, approve: boolean, title: string) => {
    try {
      await adminMutate(approve ? "comic.approve" : "comic.reject", { id });
      setState((s) => ({
        ...s,
        comics: s.comics.map((c) =>
          c.id === id ? { ...c, status: approve ? ("ongoing" as const) : ("rejected" as const) } : c,
        ),
      }));
      toast(approve ? `Đã duyệt “${title}” — truyện đã hiện ở trang chủ` : `Đã từ chối “${title}”`);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Lỗi duyệt truyện", "error");
    }
  };

  return (
    <div>
      <AdminTitle sub="Truyện người dùng đăng phải qua duyệt mới hiển thị công khai.">
        Duyệt truyện ({pending.length})
      </AdminTitle>
      {pending.length === 0 ? (
        <Panel><p className="text-purple-200/60">Hàng chờ trống. 🎉</p></Panel>
      ) : (
        <div className="space-y-3">
          {pending.map((c) => {
            const author = state.authors.find((a) => a.id === c.authorId);
            const chapterCount = state.chapters.filter((ch) => ch.comicId === c.id).length;
            return (
              <Panel key={c.id} className="flex flex-wrap gap-4">
                <div className="w-24 shrink-0"><Cover title={c.title} hue={c.hue} coverUrl={c.coverUrl} /></div>
                <div className="min-w-0 flex-1">
                  <h2 className="text-lg font-bold">{c.title}</h2>
                  <p className="text-sm text-purple-200/60">
                    Tác giả: {author?.name ?? "—"} · Gửi bởi {c.submittedBy ?? "—"} ·
                    {chapterCount} chương · {c.updatedAt}
                  </p>
                  <p className="mt-1 text-sm text-purple-100/85">{c.synopsis}</p>
                  <div className="mt-3 flex gap-2">
                    <button className={btnCls} onClick={() => decide(c.id, true, c.title)}>
                      ✓ Duyệt & xuất bản
                    </button>
                    <button className={btnDanger} onClick={() => decide(c.id, false, c.title)}>
                      ✕ Từ chối
                    </button>
                  </div>
                </div>
              </Panel>
            );
          })}
        </div>
      )}
    </div>
  );
}
