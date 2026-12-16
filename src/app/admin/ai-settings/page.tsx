"use client";

import { useCallback, useEffect, useState } from "react";
import { useStore } from "@/lib/store";
import { AdminTitle, Panel, btnCls, btnDanger, btnGhost, inputCls } from "@/components/admin-ui";

interface AiStatus {
  configured: boolean;
  source: "database" | "env" | "none";
  masked: string | null;
  model: string;
}

const SOURCE_LABEL: Record<AiStatus["source"], string> = {
  database: "Database (dán tại trang này)",
  env: "Biến môi trường Vercel (GEMINI_API_KEY)",
  none: "Chưa có khóa",
};

export default function AdminAiSettingsPage() {
  const { toast } = useStore();
  const [status, setStatus] = useState<AiStatus | null>(null);
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/ai-config");
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || "Không đọc được cấu hình AI");
      setStatus(j as AiStatus);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Không đọc được cấu hình AI", "error");
    }
  }, [toast]);

  useEffect(() => { load(); }, [load]);

  const call = async (
    action: string,
    run: () => Promise<Response>,
    okMsg: (j: Record<string, unknown>) => string,
  ) => {
    setBusy(action);
    try {
      const res = await run();
      const j = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) throw new Error(String(j.error || "Thao tác thất bại"));
      if (j.configured !== undefined) setStatus(j as unknown as AiStatus);
      toast(okMsg(j));
      return j;
    } catch (e) {
      toast(e instanceof Error ? e.message : "Thao tác thất bại", "error");
      return null;
    } finally {
      setBusy(null);
    }
  };

  const testConnection = () =>
    call("test", () => fetch("/api/admin/ai-config/test", { method: "POST" }),
      (j) => `Kết nối Gemini OK — phản hồi ${j.ms}ms`);

  const saveKey = async () => {
    if (!apiKey.trim()) { toast("Dán khóa Gemini vào ô nhập đã", "error"); return; }
    const j = await call("save", () => fetch("/api/admin/ai-config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ apiKey: apiKey.trim() }),
    }), (r) => `Đã lưu khóa Gemini (test OK ${r.testMs}ms) — AI dùng khóa mới ngay`);
    if (j) setApiKey("");
  };

  const deleteKey = async () => {
    const j = await call("delete", () => fetch("/api/admin/ai-config", { method: "DELETE" }),
      () => "Đã xóa khóa trong database");
    if (j) setConfirmDelete(false);
  };

  return (
    <div className="space-y-5">
      <AdminTitle sub="Khóa Gemini API cho tìm kiếm theo nghĩa + gợi ý truyện AI. Dán khóa tại đây là dùng ngay, không cần vào Vercel, không cần deploy lại.">
        Cài đặt AI
      </AdminTitle>

      <Panel>
        <h2 className="mb-3 font-bold">Trạng thái khóa</h2>
        {status === null ? (
          <p className="text-sm text-purple-200/60">Đang đọc cấu hình…</p>
        ) : (
          <dl className="grid gap-2 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-purple-200/50">Nguồn khóa đang dùng</dt>
              <dd className="font-semibold">{SOURCE_LABEL[status.source]}</dd>
            </div>
            <div>
              <dt className="text-purple-200/50">Khóa</dt>
              <dd className="font-mono font-semibold">{status.masked ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-purple-200/50">Model embedding</dt>
              <dd className="font-mono font-semibold">{status.model}</dd>
            </div>
          </dl>
        )}
        <button className={`${btnGhost} mt-3`} onClick={testConnection} disabled={busy !== null}>
          {busy === "test" ? "Đang kiểm tra…" : "Kiểm tra kết nối"}
        </button>
      </Panel>

      <Panel>
        <h2 className="mb-3 font-bold">Gắn / đổi khóa Gemini</h2>
        <div className="flex flex-wrap gap-2">
          <input
            className={`${inputCls} min-w-64 flex-1 font-mono`}
            type={showKey ? "text" : "password"}
            placeholder="Dán khóa Gemini API vào đây"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            autoComplete="off"
          />
          <button className={btnGhost} onClick={() => setShowKey((v) => !v)}>
            {showKey ? "Ẩn" : "Hiện"}
          </button>
          <button className={btnCls} onClick={saveKey} disabled={busy !== null}>
            {busy === "save" ? "Đang test + lưu…" : "Lưu khóa"}
          </button>
        </div>
        <p className="mt-2 text-xs text-purple-200/50">
          Lưu khóa sẽ tự kiểm tra khóa thật với Gemini trước; khóa sai sẽ báo lỗi và không lưu.
          Khóa lưu trong database, chỉ máy chủ đọc được, trang này không bao giờ hiện lại khóa đầy đủ
          (chỉ 4 ký tự cuối).
        </p>
        {status?.source === "database" && (
          <div className="mt-3">
            {confirmDelete ? (
              <span className="flex flex-wrap items-center gap-2 text-sm">
                Xóa khóa trong database? Web sẽ quay về khóa biến môi trường Vercel nếu có.
                <button className={btnDanger} onClick={deleteKey} disabled={busy !== null}>
                  {busy === "delete" ? "Đang xóa…" : "Chắc chắn xóa"}
                </button>
                <button className={btnGhost} onClick={() => setConfirmDelete(false)}>Hủy</button>
              </span>
            ) : (
              <button className={btnDanger} onClick={() => setConfirmDelete(true)}>
                Xóa khóa trong database
              </button>
            )}
          </div>
        )}
      </Panel>

      <Panel>
        <h2 className="mb-2 font-bold">Lấy khóa miễn phí</h2>
        <ol className="list-decimal space-y-1 pl-5 text-sm text-purple-200/80">
          <li>
            Mở{" "}
            <a className="text-purple-300 underline" href="https://aistudio.google.com/apikey"
              target="_blank" rel="noreferrer">
              aistudio.google.com/apikey
            </a>{" "}
            bằng Gmail của bạn.
          </li>
          <li>Bấm <b>Create API key</b>, copy khóa hiện ra.</li>
          <li>Quay lại trang này, dán khóa vào ô trên, bấm <b>Lưu khóa</b>.</li>
          <li>
            Truyện mới cào về cần học lại: vào Tool cào truyện bấm
            &quot;Tạo embedding AI cho kho truyện&quot;.
          </li>
        </ol>
      </Panel>
    </div>
  );
}
