"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

function LoginInner() {
  const router = useRouter();
  const params = useSearchParams();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    setError("");
    const res = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    setBusy(false);
    if (!res.ok) {
      setError("Sai mật khẩu admin.");
      return;
    }
    router.push(params.get("next") || "/admin");
    router.refresh();
  };

  return (
    <div className="mx-auto mt-16 max-w-sm rounded-2xl border border-purple-500/30 bg-[#17122b] p-6">
      <h1 className="text-xl font-black">Đăng nhập Admin</h1>
      <p className="mt-1 text-sm text-purple-200/60">
        Mật khẩu lấy từ biến môi trường <code>ADMIN_PASSWORD</code>
        (mặc định chạy thử: <code>admin123</code> — bắt buộc đổi khi vận hành thật).
      </p>
      <input
        type="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && submit()}
        placeholder="Mật khẩu admin"
        className="mt-4 w-full rounded-lg border border-purple-500/40 bg-black/30 px-4 py-2.5"
      />
      {error && <p className="mt-2 text-sm text-red-400">{error}</p>}
      <button
        onClick={submit}
        disabled={busy}
        className="mt-4 w-full rounded-lg bg-purple-600 py-2.5 font-semibold hover:bg-purple-500 disabled:opacity-50"
      >
        {busy ? "Đang kiểm tra…" : "Vào khu quản trị"}
      </button>
    </div>
  );
}

export default function AdminLoginPage() {
  return (
    <Suspense fallback={<p>Đang tải…</p>}>
      <LoginInner />
    </Suspense>
  );
}
