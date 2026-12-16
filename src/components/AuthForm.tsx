"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { getSupabase, hasSupabase, supabaseAnonKey, supabaseUrl } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { useStore } from "@/lib/store";

export default function AuthForm({ mode }: { mode: "login" | "register" }) {
  const router = useRouter();
  const { toast } = useStore();
  const { ready, profile } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  // Chỉ hiện nút Google khi Supabase thật sự đã bật Google provider;
  // chưa bật mà hiện nút thì độc giả bấm vào chỉ gặp lỗi.
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const isLogin = mode === "login";

  useEffect(() => {
    if (!hasSupabase || !supabaseUrl || !supabaseAnonKey) return;
    let cancelled = false;
    fetch(`${supabaseUrl}/auth/v1/settings`, {
      headers: { apikey: supabaseAnonKey },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!cancelled) setGoogleEnabled(Boolean(j?.external?.google));
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (ready && profile) router.replace("/wallet");
  }, [ready, profile, router]);

  const submit = async () => {
    const sb = getSupabase();
    if (!sb) {
      toast("Web chưa nối Supabase nên chưa đăng nhập được", "error");
      return;
    }
    if (!email.trim() || password.length < 6) {
      toast("Nhập email và mật khẩu từ 6 ký tự", "warning");
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      if (isLogin) {
        const { error } = await sb.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) throw error;
        toast("Đăng nhập thành công");
        router.replace("/wallet");
      } else {
        const { data, error } = await sb.auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: `${window.location.origin}/login` },
        });
        if (error) throw error;
        if (data.session) {
          toast("Đăng ký thành công, chào bạn đến Asura Comic Web");
          router.replace("/wallet");
        } else {
          setNotice(
            "Đã gửi email xác nhận tới hộp thư của bạn. Bấm link trong email rồi quay lại đăng nhập.",
          );
        }
      }
    } catch (e) {
      toast(
        e instanceof Error ? e.message : "Đăng nhập thất bại, thử lại sau",
        "error",
      );
    } finally {
      setBusy(false);
    }
  };

  const google = async () => {
    const sb = getSupabase();
    if (!sb) {
      toast("Web chưa nối Supabase nên chưa đăng nhập được", "error");
      return;
    }
    const { error } = await sb.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/wallet` },
    });
    if (error) {
      toast(
        "Đăng nhập Google chưa mở, bạn dùng email và mật khẩu trước nhé",
        "warning",
      );
    }
  };

  const inputCls =
    "w-full rounded-lg border border-purple-500/40 bg-black/40 px-4 py-3 text-sm";

  return (
    <div className="mx-auto max-w-md py-10">
      <h1 className="text-center text-2xl font-black">
        {isLogin ? "Đăng nhập" : "Đăng ký tài khoản"}
      </h1>
      <p className="mt-2 text-center text-sm text-purple-200/60">
        Tài khoản độc giả để nạp xu, mở khóa chương Premium và đọc trên mọi máy.
      </p>
      {!hasSupabase && (
        <p className="mt-4 rounded-lg border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-sm text-amber-200">
          Bản chạy local chưa nối Supabase nên đăng nhập chưa hoạt động.
        </p>
      )}
      <div className="mt-6 space-y-3 rounded-2xl border border-purple-500/25 bg-[#17122b] p-5">
        <input
          className={inputCls}
          type="email"
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
        />
        <input
          className={inputCls}
          type="password"
          placeholder="Mật khẩu (từ 6 ký tự)"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete={isLogin ? "current-password" : "new-password"}
          onKeyDown={(e) => { if (e.key === "Enter") void submit(); }}
        />
        {notice && (
          <p className="rounded-lg bg-emerald-500/15 px-3 py-2 text-sm text-emerald-200">
            {notice}
          </p>
        )}
        <button
          className="w-full rounded-lg bg-purple-600 px-4 py-3 font-semibold hover:bg-purple-500 disabled:opacity-60"
          onClick={() => void submit()}
          disabled={busy}
        >
          {busy ? "Đang xử lý…" : isLogin ? "Đăng nhập" : "Đăng ký"}
        </button>
        {googleEnabled && (
          <button
            className="w-full rounded-lg border border-purple-400/40 px-4 py-3 text-sm hover:bg-purple-600/25"
            onClick={() => void google()}
          >
            Tiếp tục với Google
          </button>
        )}
        <p className="text-center text-sm text-purple-200/60">
          {isLogin ? (
            <>Chưa có tài khoản? <Link href="/register" className="text-purple-300 underline">Đăng ký</Link></>
          ) : (
            <>Đã có tài khoản? <Link href="/login" className="text-purple-300 underline">Đăng nhập</Link></>
          )}
        </p>
      </div>
    </div>
  );
}
