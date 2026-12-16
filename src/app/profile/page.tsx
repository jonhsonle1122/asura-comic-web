"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { authApi, useAuth } from "@/lib/auth";
import { getSupabase } from "@/lib/supabase";
import { useStore } from "@/lib/store";
import Cover from "@/components/Cover";

interface UnlockedChapter {
  chapterId: string;
  comicSlug: string;
  comicTitle: string;
  coverUrl: string;
  hue: number;
  chapterNumber: number;
  chapterTitle: string;
  amountXu: number;
  unlockedAt: string;
}

interface ProfilePayment {
  id: string;
  type: string;
  status: string;
  amountVnd: number;
  amountXu: number;
  comicTitle: string;
  createdAt: string;
}

interface ProfileData {
  unlockedChapters: UnlockedChapter[];
  payments: ProfilePayment[];
}

const roleLabel: Record<string, string> = {
  reader: "Độc giả",
  author: "Tác giả",
  admin: "Quản trị",
};
const typeLabel: Record<string, string> = {
  topup: "Nạp xu",
  unlock: "Mở khóa chương",
  withdraw: "Rút tiền",
};
const statusLabel: Record<string, string> = {
  done: "Hoàn tất",
  pending: "Chờ admin duyệt",
  rejected: "Đã từ chối",
};

const inputCls =
  "w-full rounded-lg border border-purple-500/40 bg-black/40 px-3 py-2 text-sm outline-none focus:border-purple-400";
const btnCls =
  "rounded-lg bg-purple-600 px-4 py-2 text-sm font-semibold hover:bg-purple-500 disabled:opacity-50";
const btnGhost =
  "rounded-lg border border-purple-400/40 px-4 py-2 text-sm hover:bg-purple-600/30 disabled:opacity-50";
const panelCls = "rounded-2xl border border-purple-500/25 bg-[#17122b] p-5";

export default function ProfilePage() {
  const { ready, profile, accessToken, refreshMe } = useAuth();
  const { state, toast } = useStore();
  const [data, setData] = useState<ProfileData | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [avatarUrlInput, setAvatarUrlInput] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    if (!accessToken) return;
    try {
      setData(await authApi<ProfileData>("/api/me/profile", accessToken));
    } catch (e) {
      toast(e instanceof Error ? e.message : "Lỗi tải hồ sơ", "error");
    }
  }, [accessToken, toast]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (profile) setDisplayName(profile.displayName);
  }, [profile?.displayName]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!ready) return <p className="py-16 text-center text-purple-200/70">Đang tải hồ sơ…</p>;
  if (!profile) {
    return (
      <div className="mx-auto max-w-md py-16 text-center">
        <div className="text-5xl">👤</div>
        <h1 className="mt-4 text-2xl font-black">Hồ sơ độc giả</h1>
        <p className="mt-2 text-purple-200/70">
          Đăng nhập để chỉnh tên hiển thị, ảnh đại diện và xem chương đã mở khóa.
        </p>
        <Link
          href="/login"
          className="mt-5 inline-block rounded-lg bg-purple-600 px-6 py-3 font-semibold hover:bg-purple-500"
        >
          Đăng nhập
        </Link>
      </div>
    );
  }

  const saveName = async () => {
    if (!accessToken) return;
    setBusy("name");
    try {
      await authApi("/api/me/profile", accessToken, {
        method: "PATCH",
        body: JSON.stringify({ displayName: displayName.trim() }),
      });
      await refreshMe();
      toast("Đã lưu tên hiển thị");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Lỗi lưu tên hiển thị", "error");
    } finally {
      setBusy(null);
    }
  };

  const saveAvatarUrl = async () => {
    if (!accessToken) return;
    setBusy("avatarUrl");
    try {
      await authApi("/api/me/profile", accessToken, {
        method: "PATCH",
        body: JSON.stringify({ avatarUrl: avatarUrlInput.trim() }),
      });
      setAvatarUrlInput("");
      await refreshMe();
      toast("Đã lưu ảnh đại diện từ URL");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Lỗi lưu ảnh đại diện", "error");
    } finally {
      setBusy(null);
    }
  };

  const uploadAvatar = async (file: File) => {
    if (!accessToken) return;
    if (file.size > 2 * 1024 * 1024) {
      toast("Ảnh đại diện phải nhỏ hơn hoặc bằng 2MB", "error");
      return;
    }
    setBusy("avatarUpload");
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/me/avatar", {
        method: "POST",
        headers: { Authorization: `Bearer ${accessToken}` },
        body: form,
      });
      const j = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) throw new Error(typeof j.error === "string" ? j.error : `Lỗi ${res.status}`);
      await refreshMe();
      toast("Đã cập nhật ảnh đại diện");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Lỗi upload ảnh đại diện", "error");
    } finally {
      setBusy(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const deleteAvatar = async () => {
    if (!accessToken) return;
    setBusy("avatarDelete");
    try {
      await authApi("/api/me/avatar", accessToken, { method: "DELETE" });
      await refreshMe();
      toast("Đã xóa ảnh đại diện");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Lỗi xóa ảnh đại diện", "error");
    } finally {
      setBusy(null);
    }
  };

  const changePassword = async () => {
    if (newPassword.length < 6) {
      toast("Mật khẩu mới phải từ 6 ký tự trở lên", "error");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast("Mật khẩu xác nhận không khớp", "error");
      return;
    }
    const sb = getSupabase();
    if (!sb) {
      toast("Chưa nối Supabase nên không đổi mật khẩu được", "error");
      return;
    }
    setBusy("password");
    try {
      const { error } = await sb.auth.updateUser({ password: newPassword });
      if (error) throw error;
      setNewPassword("");
      setConfirmPassword("");
      toast("Đã đổi mật khẩu");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Lỗi đổi mật khẩu", "error");
    } finally {
      setBusy(null);
    }
  };

  const initial = (profile.displayName || profile.email || "?").trim().charAt(0).toUpperCase();
  const reading = Object.entries(state.history)
    .map(([comicId, chapter]) => ({
      comic: state.comics.find((c) => c.id === comicId),
      chapter,
    }))
    .filter((x) => x.comic);
  const bookmarked = state.bookmarks
    .map((id) => state.comics.find((c) => c.id === id))
    .filter(Boolean);

  return (
    <div className="mx-auto max-w-3xl space-y-5 py-4">
      <h1 className="text-2xl font-black">👤 Hồ sơ độc giả</h1>

      <section className={panelCls}>
        <div className="flex flex-wrap items-center gap-4">
          {profile.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={profile.avatarUrl}
              alt="Ảnh đại diện"
              referrerPolicy="no-referrer"
              className="h-20 w-20 rounded-full object-cover ring-2 ring-purple-500/50"
            />
          ) : (
            <span className="flex h-20 w-20 items-center justify-center rounded-full bg-purple-600 text-3xl font-black">
              {initial}
            </span>
          )}
          <div className="min-w-0">
            <div className="truncate text-xl font-black">
              {profile.displayName || profile.email}
            </div>
            <div className="text-sm text-purple-200/60">{profile.email}</div>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm">
              <span className="rounded bg-purple-600/40 px-2 py-0.5 text-xs font-semibold">
                {roleLabel[profile.role] ?? profile.role}
              </span>
              <span className="font-semibold text-amber-300">
                🪙 {profile.balanceXu.toLocaleString("vi-VN")} xu
              </span>
              <Link href="/wallet" className="text-purple-300 underline hover:text-purple-100">
                Vào ví xu
              </Link>
            </div>
          </div>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="text-sm text-purple-200/70">Tên hiển thị (tối đa 50 ký tự)</label>
            <div className="mt-1 flex gap-2">
              <input
                className={inputCls}
                value={displayName}
                maxLength={50}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Tên hiển thị"
              />
              <button className={btnCls} disabled={busy !== null} onClick={() => void saveName()}>
                {busy === "name" ? "Đang lưu…" : "Lưu"}
              </button>
            </div>
            <label className="mt-4 block text-sm text-purple-200/70">Email (chỉ xem)</label>
            <input className={`${inputCls} mt-1 opacity-60`} value={profile.email} readOnly />
          </div>
          <div>
            <label className="text-sm text-purple-200/70">
              Ảnh đại diện (jpg/png/webp, ≤2MB)
            </label>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="mt-1 w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-purple-600 file:px-3 file:py-2 file:font-semibold file:text-white hover:file:bg-purple-500"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void uploadAvatar(f);
              }}
            />
            {busy === "avatarUpload" && (
              <p className="mt-1 text-sm text-purple-200/60">Đang tải ảnh lên…</p>
            )}
            <div className="mt-3 flex gap-2">
              <input
                className={inputCls}
                value={avatarUrlInput}
                onChange={(e) => setAvatarUrlInput(e.target.value)}
                placeholder="Hoặc dán URL ảnh https://…"
              />
              <button
                className={btnGhost}
                disabled={busy !== null || !avatarUrlInput.trim()}
                onClick={() => void saveAvatarUrl()}
              >
                Lưu URL
              </button>
            </div>
            {profile.avatarUrl && (
              <button
                className="mt-3 text-sm text-red-300 underline hover:text-red-100 disabled:opacity-50"
                disabled={busy !== null}
                onClick={() => void deleteAvatar()}
              >
                Xóa ảnh đại diện, về mặc định
              </button>
            )}
          </div>
        </div>
      </section>

      <section className={panelCls}>
        <h2 className="font-bold">🔑 Đổi mật khẩu</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <input
            type="password"
            className={inputCls}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Mật khẩu mới (từ 6 ký tự)"
            autoComplete="new-password"
          />
          <input
            type="password"
            className={inputCls}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Nhập lại mật khẩu mới"
            autoComplete="new-password"
          />
        </div>
        <button
          className={`${btnCls} mt-3`}
          disabled={busy !== null || !newPassword}
          onClick={() => void changePassword()}
        >
          {busy === "password" ? "Đang đổi…" : "Đổi mật khẩu"}
        </button>
      </section>

      <section className={panelCls}>
        <h2 className="font-bold">🔓 Chương đã mở khóa</h2>
        {!data ? (
          <p className="mt-2 text-sm text-purple-200/60">Đang tải…</p>
        ) : data.unlockedChapters.length === 0 ? (
          <p className="mt-2 text-sm text-purple-200/60">
            Chưa mở khóa chương Premium nào. Mở khóa xong chương sẽ hiện ở đây, đọc lại mọi máy.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-purple-500/15">
            {data.unlockedChapters.map((u) => (
              <li key={u.chapterId}>
                <Link
                  href={`/read/${u.comicSlug}/${u.chapterNumber}`}
                  className="flex items-center gap-3 py-2.5 hover:bg-purple-600/15"
                >
                  <div className="w-9 shrink-0">
                    <Cover title={u.comicTitle} hue={u.hue} coverUrl={u.coverUrl || undefined} />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold">{u.comicTitle}</div>
                    <div className="text-xs text-purple-200/60">
                      Chương {u.chapterNumber}
                      {u.chapterTitle ? ` — ${u.chapterTitle}` : ""} · mở {u.unlockedAt}
                      {u.amountXu > 0 ? ` · ${u.amountXu} xu` : ""}
                    </div>
                  </div>
                  <span className="ml-auto text-sm text-purple-300">Đọc →</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={panelCls}>
        <h2 className="font-bold">📚 Truyện đang đọc / Bookmark</h2>
        <p className="mt-1 text-xs text-purple-200/50">
          Danh sách này đang lưu trên máy này (trình duyệt hiện tại), chưa đồng bộ theo tài khoản.
        </p>
        {reading.length === 0 && bookmarked.length === 0 ? (
          <p className="mt-2 text-sm text-purple-200/60">Chưa có truyện đang đọc hay bookmark nào.</p>
        ) : (
          <div className="mt-3 space-y-4">
            {reading.length > 0 && (
              <div>
                <div className="text-sm font-semibold text-purple-200/80">Đang đọc dở</div>
                <ul className="mt-1 divide-y divide-purple-500/15">
                  {reading.map(({ comic, chapter }) => (
                    <li key={comic!.id}>
                      <Link
                        href={`/read/${comic!.slug}/${chapter}`}
                        className="flex items-center gap-3 py-2 hover:bg-purple-600/15"
                      >
                        <div className="w-9 shrink-0">
                          <Cover title={comic!.title} hue={comic!.hue} coverUrl={comic!.coverUrl} />
                        </div>
                        <span className="min-w-0 truncate text-sm font-semibold">{comic!.title}</span>
                        <span className="ml-auto text-xs text-purple-200/60">
                          Đọc tiếp chương {chapter} →
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {bookmarked.length > 0 && (
              <div>
                <div className="text-sm font-semibold text-purple-200/80">Bookmark</div>
                <ul className="mt-1 divide-y divide-purple-500/15">
                  {bookmarked.map((comic) => (
                    <li key={comic!.id}>
                      <Link
                        href={`/comic/${comic!.slug}`}
                        className="flex items-center gap-3 py-2 hover:bg-purple-600/15"
                      >
                        <div className="w-9 shrink-0">
                          <Cover title={comic!.title} hue={comic!.hue} coverUrl={comic!.coverUrl} />
                        </div>
                        <span className="min-w-0 truncate text-sm font-semibold">{comic!.title}</span>
                        <span className="ml-auto text-xs text-amber-300">
                          ★ {comic!.rating.toFixed(1)}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </section>

      <section className={panelCls}>
        <div className="flex items-center justify-between">
          <h2 className="font-bold">🧾 Giao dịch xu gần đây</h2>
          <Link href="/wallet" className="text-sm text-purple-300 underline hover:text-purple-100">
            Xem đầy đủ ở Ví xu
          </Link>
        </div>
        {!data ? (
          <p className="mt-2 text-sm text-purple-200/60">Đang tải…</p>
        ) : data.payments.length === 0 ? (
          <p className="mt-2 text-sm text-purple-200/60">Chưa có giao dịch nào.</p>
        ) : (
          <ul className="mt-3 divide-y divide-purple-500/15 text-sm">
            {data.payments.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-2 py-2">
                <span className="font-semibold">{typeLabel[p.type] ?? p.type}</span>
                {p.comicTitle && <span className="text-purple-200/60">{p.comicTitle}</span>}
                <span className="text-purple-200/50">{p.createdAt}</span>
                <span className="ml-auto font-semibold">
                  {p.amountXu > 0 && (
                    <span className={p.type === "topup" ? "text-emerald-300" : "text-amber-300"}>
                      {p.type === "topup" ? "+" : "−"}
                      {p.amountXu.toLocaleString("vi-VN")} xu
                    </span>
                  )}
                  {p.amountVnd > 0 ? (
                    <span className="text-purple-200/60">
                      {p.amountXu > 0 ? " · " : ""}
                      {p.amountVnd.toLocaleString("vi-VN")}đ
                    </span>
                  ) : (
                    ""
                  )}
                </span>
                <span className="rounded bg-purple-600/30 px-2 py-0.5 text-xs">
                  {statusLabel[p.status] ?? p.status}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
