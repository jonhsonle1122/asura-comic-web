"use client";

import { useState } from "react";
import { useStore } from "@/lib/store";
import { adminMutate } from "@/lib/admin-api";
import type { MailLog } from "@/lib/types";
import { AdminTitle, Panel, btnCls, inputCls } from "@/components/admin-ui";

export default function AdminMailPage() {
  const { state, setState, toast } = useStore();
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [audience, setAudience] = useState("all");
  const [testEmail, setTestEmail] = useState("");
  const [log, setLog] = useState<string[]>([]);
  const [sending, setSending] = useState(false);

  const recipients =
    audience === "all"
      ? state.users.filter((u) => !u.locked).length
      : state.users.filter((u) => !u.locked && u.role === audience).length;
  const audienceLabel =
    audience === "all" ? "Tất cả người dùng" : audience === "author" ? "Tác giả" : "Độc giả";

  const send = async () => {
    if (!subject.trim() || !body.trim()) { toast("Nhập tiêu đề và nội dung đã"); return; }
    setSending(true);
    setLog([testEmail.trim()
      ? `Đang gửi mail test tới ${testEmail.trim()} qua Resend…`
      : `Đang gửi tới ${recipients} người nhận (${audienceLabel}) qua Resend…`]);
    try {
      const r = await adminMutate<{ mailLog: MailLog; sentCount: number }>("mail.send", {
        subject, body, audience, testEmail: testEmail.trim() || undefined,
      });
      setLog((l) => [...l, `Đã gửi thật ${r.sentCount} email qua Resend và ghi log vào database.`]);
      setState((s) => ({ ...s, mailLogs: [r.mailLog, ...s.mailLogs] }));
      toast(`Đã gửi ${r.sentCount} email qua Resend`);
      setSubject(""); setBody("");
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Lỗi gửi mail";
      setLog((l) => [...l, `Lỗi: ${msg}`]);
      toast(msg, "error");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-5">
      <AdminTitle sub="Soạn và gửi mail thông báo thật qua Resend. Chưa có người dùng thật thì nhập email nhận test (địa chỉ sandbox chỉ gửi được tới email chủ tài khoản Resend).">
        Gửi mail thông báo
      </AdminTitle>
      <Panel>
        <div className="grid gap-3">
          <label className="text-sm">Nhóm nhận
            <select className={`${inputCls} ml-2`} value={audience}
              onChange={(e) => setAudience(e.target.value)}>
              <option value="all">Tất cả người dùng</option>
              <option value="author">Tác giả</option>
              <option value="reader">Độc giả</option>
            </select>
            <span className="ml-2 text-purple-200/60">{recipients} người nhận</span>
          </label>
          <input className={inputCls} placeholder="Tiêu đề mail" value={subject}
            onChange={(e) => setSubject(e.target.value)} />
          <textarea className={inputCls} placeholder="Nội dung mail…" rows={5} value={body}
            onChange={(e) => setBody(e.target.value)} />
          <input className={inputCls} placeholder="Email nhận test (để trống = gửi theo nhóm nhận ở trên)"
            value={testEmail} onChange={(e) => setTestEmail(e.target.value)} />
        </div>
        <button className={`${btnCls} mt-3`} onClick={send} disabled={sending}>
          {sending ? "Đang gửi…" : "✉️ Gửi mail"}
        </button>
        {log.length > 0 && (
          <pre className="mt-3 whitespace-pre-wrap rounded-lg bg-black/50 p-3 font-mono text-sm text-emerald-300">
            {log.join("\n")}
          </pre>
        )}
      </Panel>
      <Panel>
        <h2 className="mb-2 font-bold">Lịch sử mail đã gửi</h2>
        {state.mailLogs.length === 0 ? (
          <p className="text-sm text-purple-200/60">Chưa có log mail nào trong database.</p>
        ) : (
          <ul className="divide-y divide-purple-500/15 text-sm">
            {state.mailLogs.map((m) => (
              <li key={m.id} className="flex flex-wrap gap-2 py-2.5">
                <span className="font-semibold">{m.subject}</span>
                <span className="text-purple-200/60">
                  → {m.audience} · {m.sentCount} người · {m.createdAt}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
