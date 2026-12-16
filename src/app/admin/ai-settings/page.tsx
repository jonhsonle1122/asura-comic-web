"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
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
      <AdminTitle sub="Khóa AI cho web truyện: Gemini lo tìm kiếm theo nghĩa + gợi ý truyện, OpenRouter một khóa gọi nhiều model cho tính năng AI chữ. Dán khóa tại đây là dùng ngay, không cần vào Vercel, không cần deploy lại.">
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

      <OpenRouterPanel />
    </div>
  );
}

interface OrStatus {
  configured: boolean;
  source: "database" | "env" | "none";
  masked: string | null;
  model: string | null;
  modelIsDefault: boolean;
}

interface OrModel {
  id: string;
  name: string;
  contextLength: number | null;
  promptPricePer1M: number | null;
  completionPricePer1M: number | null;
  free: boolean;
}

const OR_SOURCE_LABEL: Record<OrStatus["source"], string> = {
  database: "Database (dán tại trang này)",
  env: "Biến môi trường Vercel (OPENROUTER_API_KEY)",
  none: "Chưa có khóa",
};

function fmtPrice(v: number | null): string {
  if (v === null) return "—";
  if (v === 0) return "$0";
  return `$${v < 0.01 ? v.toFixed(4) : v.toFixed(2)}`;
}

function OpenRouterPanel() {
  const { toast } = useStore();
  const [status, setStatus] = useState<OrStatus | null>(null);
  const [models, setModels] = useState<OrModel[] | null>(null);
  const [modelsError, setModelsError] = useState<string | null>(null);
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [query, setQuery] = useState("");
  const [freeOnly, setFreeOnly] = useState(false);
  const [picked, setPicked] = useState<string>("");
  const [tryReply, setTryReply] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/openrouter-config");
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || "Không đọc được cấu hình OpenRouter");
      setStatus(j as OrStatus);
      setPicked((p) => p || (j as OrStatus).model || "");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Không đọc được cấu hình OpenRouter", "error");
    }
    try {
      const res = await fetch("/api/admin/openrouter-models");
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || "Không tải được danh sách model");
      setModels(j.models as OrModel[]);
      setModelsError(null);
    } catch (e) {
      setModelsError(e instanceof Error ? e.message : "Không tải được danh sách model");
    }
  }, [toast]);

  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => {
    if (!models) return [];
    const q = query.trim().toLowerCase();
    return models.filter((m) =>
      (!freeOnly || m.free) &&
      (!q || m.id.toLowerCase().includes(q) || m.name.toLowerCase().includes(q)),
    );
  }, [models, query, freeOnly]);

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
      if (j.configured !== undefined) setStatus(j as unknown as OrStatus);
      toast(okMsg(j));
      return j;
    } catch (e) {
      toast(e instanceof Error ? e.message : "Thao tác thất bại", "error");
      return null;
    } finally {
      setBusy(null);
    }
  };

  const saveKey = async () => {
    if (!apiKey.trim()) { toast("Dán khóa OpenRouter vào ô nhập đã", "error"); return; }
    const j = await call("or-save", () => fetch("/api/admin/openrouter-config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ apiKey: apiKey.trim() }),
    }), (r) => `Đã lưu khóa OpenRouter (test OK ${r.testMs}ms)`);
    if (j) setApiKey("");
  };

  const deleteKey = async () => {
    const j = await call("or-delete",
      () => fetch("/api/admin/openrouter-config", { method: "DELETE" }),
      () => "Đã xóa khóa OpenRouter trong database");
    if (j) setConfirmDelete(false);
  };

  const saveModel = async () => {
    if (!picked) { toast("Chọn model trước đã", "error"); return; }
    await call("or-model", () => fetch("/api/admin/openrouter-config/model", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: picked }),
    }), () => `Đã chọn model ${picked}`);
  };

  const tryModel = async () => {
    setTryReply(null);
    const j = await call("or-try", () => fetch("/api/admin/openrouter-config/try", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: picked || undefined }),
    }), (r) => `Model trả lời OK (${r.ms}ms)`);
    if (j) setTryReply(String(j.reply ?? ""));
  };

  const pickedModel = models?.find((m) => m.id === picked);

  return (
    <>
      <Panel>
        <h2 className="mb-3 font-bold">OpenRouter — một khóa gọi nhiều model</h2>
        {status === null ? (
          <p className="text-sm text-purple-200/60">Đang đọc cấu hình…</p>
        ) : (
          <dl className="grid gap-2 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-purple-200/50">Nguồn khóa đang dùng</dt>
              <dd className="font-semibold">{OR_SOURCE_LABEL[status.source]}</dd>
            </div>
            <div>
              <dt className="text-purple-200/50">Khóa</dt>
              <dd className="font-mono font-semibold">{status.masked ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-purple-200/50">Model đang chọn</dt>
              <dd className="font-mono font-semibold">
                {status.model ?? "—"}
                {status.model && status.modelIsDefault && (
                  <span className="ml-2 rounded bg-purple-500/25 px-1.5 py-0.5 text-[11px] font-sans">
                    mặc định miễn phí
                  </span>
                )}
              </dd>
            </div>
          </dl>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <input
            className={`${inputCls} min-w-64 flex-1 font-mono`}
            type={showKey ? "text" : "password"}
            placeholder="Dán khóa OpenRouter vào đây"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            autoComplete="off"
          />
          <button className={btnGhost} onClick={() => setShowKey((v) => !v)}>
            {showKey ? "Ẩn" : "Hiện"}
          </button>
          <button className={btnCls} onClick={saveKey} disabled={busy !== null}>
            {busy === "or-save" ? "Đang test + lưu…" : "Lưu khóa"}
          </button>
          <button className={btnGhost} disabled={busy !== null}
            onClick={() => call("or-test",
              () => fetch("/api/admin/openrouter-config/test", { method: "POST" }),
              (j) => `Kết nối OpenRouter OK — phản hồi ${j.ms}ms`)}>
            {busy === "or-test" ? "Đang kiểm tra…" : "Kiểm tra kết nối"}
          </button>
        </div>
        <p className="mt-2 text-xs text-purple-200/50">
          Lấy khóa tại{" "}
          <a className="text-purple-300 underline" href="https://openrouter.ai/keys"
            target="_blank" rel="noreferrer">
            openrouter.ai/keys
          </a>
          . Lưu khóa sẽ tự kiểm tra thật với OpenRouter trước; khóa sai báo lỗi và không lưu.
          Gói free dùng các model <b>:free</b>, giới hạn 50 lượt/ngày; nạp từ 10 đô credit
          lên 1.000 lượt/ngày.
        </p>
        {status?.source === "database" && (
          <div className="mt-3">
            {confirmDelete ? (
              <span className="flex flex-wrap items-center gap-2 text-sm">
                Xóa khóa OpenRouter trong database? Web sẽ quay về khóa biến môi trường Vercel nếu có.
                <button className={btnDanger} onClick={deleteKey} disabled={busy !== null}>
                  {busy === "or-delete" ? "Đang xóa…" : "Chắc chắn xóa"}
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
        <h2 className="mb-3 font-bold">Chọn model OpenRouter</h2>
        {models === null && !modelsError && (
          <p className="text-sm text-purple-200/60">Đang tải danh sách model thật từ OpenRouter…</p>
        )}
        {modelsError && (
          <p className="text-sm text-red-300">
            {modelsError}{" "}
            <button className="underline" onClick={load}>Tải lại</button>
          </p>
        )}
        {models && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <input
                className={`${inputCls} min-w-56 flex-1`}
                placeholder="Tìm model theo tên hoặc id (vd: gemma, deepseek, claude)…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={freeOnly}
                  onChange={(e) => setFreeOnly(e.target.checked)} />
                Chỉ model miễn phí ({models.filter((m) => m.free).length}/{models.length})
              </label>
            </div>
            <select
              className={`${inputCls} mt-3 w-full font-mono`}
              size={Math.min(10, Math.max(3, filtered.length))}
              value={picked}
              onChange={(e) => setPicked(e.target.value)}
            >
              {filtered.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.free ? "MIỄN PHÍ · " : ""}{m.name} — {m.id}
                  {m.contextLength ? ` · ctx ${Math.round(m.contextLength / 1000)}k` : ""}
                  {m.free ? "" : ` · vào ${fmtPrice(m.promptPricePer1M)}/1M, ra ${fmtPrice(m.completionPricePer1M)}/1M`}
                </option>
              ))}
              {filtered.length === 0 && <option value="">Không có model khớp bộ lọc</option>}
            </select>
            {pickedModel && (
              <p className="mt-2 text-sm text-purple-200/80">
                Đang xem: <b>{pickedModel.name}</b>{" "}
                <span className="font-mono text-xs">{pickedModel.id}</span>
                {pickedModel.free
                  ? <span className="ml-2 rounded bg-emerald-500/25 px-1.5 py-0.5 text-[11px] font-bold">MIỄN PHÍ</span>
                  : <span className="ml-2">Giá vào {fmtPrice(pickedModel.promptPricePer1M)}/1M token, ra {fmtPrice(pickedModel.completionPricePer1M)}/1M token</span>}
                {pickedModel.contextLength
                  ? <span className="ml-2">Context {pickedModel.contextLength.toLocaleString("vi-VN")} token</span>
                  : null}
                {status?.model === pickedModel.id && (
                  <span className="ml-2 text-purple-300">
                    (đang dùng{status.modelIsDefault ? " — mặc định, chưa lưu lựa chọn" : ""})
                  </span>
                )}
              </p>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <button className={btnCls} onClick={saveModel} disabled={busy !== null || !picked}>
                {busy === "or-model" ? "Đang lưu…" : "Lưu model đã chọn"}
              </button>
              <button className={btnGhost} onClick={tryModel} disabled={busy !== null}>
                {busy === "or-try" ? "Đang hỏi model…" : "Thử model"}
              </button>
            </div>
            {tryReply && (
              <div className="mt-3 rounded-lg bg-purple-500/10 p-3 text-sm">
                <span className="text-purple-200/50">Model trả lời: </span>{tryReply}
              </div>
            )}
            <p className="mt-2 text-xs text-purple-200/50">
              Danh sách tải thật từ OpenRouter (cache 1 giờ). Chưa chọn model thì web tự dùng
              model miễn phí mặc định ở trên. &quot;Thử model&quot; gửi một câu chào ngắn bằng
              khóa đã lưu — model :free gói free giới hạn 50 lượt/ngày.
            </p>
          </>
        )}
      </Panel>
    </>
  );
}
