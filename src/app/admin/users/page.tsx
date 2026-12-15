"use client";

import { useStore } from "@/lib/store";
import { AdminTitle, Panel, btnDanger, btnGhost, inputCls } from "@/components/admin-ui";
import type { AppUser } from "@/lib/types";

export default function AdminUsersPage() {
  const { state, setState, toast } = useStore();

  const patch = (id: string, p: Partial<AppUser>, msg: string) => {
    setState((s) => ({
      ...s,
      users: s.users.map((u) => (u.id === id ? { ...u, ...p } : u)),
    }));
    toast(msg);
  };

  return (
    <div>
      <AdminTitle sub="Đổi vai trò độc giả/tác giả/admin, khóa hoặc mở khóa tài khoản.">
        Quản lý người dùng
      </AdminTitle>
      <Panel>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-purple-200/60">
              <tr>
                <th className="py-2 pr-3">Người dùng</th><th className="pr-3">Email</th>
                <th className="pr-3">Vai trò</th><th className="pr-3">Số dư (xu)</th>
                <th className="pr-3">Trạng thái</th><th>Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-purple-500/15">
              {state.users.map((u) => (
                <tr key={u.id} className={u.locked ? "opacity-55" : ""}>
                  <td className="py-2.5 pr-3 font-semibold">{u.name}</td>
                  <td className="pr-3 text-purple-200/70">{u.email}</td>
                  <td className="pr-3">
                    <select
                      className={`${inputCls} py-1`}
                      value={u.role}
                      onChange={(e) =>
                        patch(u.id, { role: e.target.value as AppUser["role"] },
                          `Đã đổi vai trò ${u.name} thành ${e.target.value}`)
                      }
                    >
                      <option value="reader">Độc giả</option>
                      <option value="author">Tác giả</option>
                      <option value="admin">Admin</option>
                    </select>
                  </td>
                  <td className="pr-3">{u.balance.toLocaleString("vi-VN")}</td>
                  <td className="pr-3">{u.locked ? "🔒 Đã khóa" : "Hoạt động"}</td>
                  <td>
                    {u.locked ? (
                      <button className={btnGhost}
                        onClick={() => patch(u.id, { locked: false }, `Đã mở khóa ${u.name}`)}>
                        Mở khóa
                      </button>
                    ) : (
                      <button className={btnDanger}
                        onClick={() => patch(u.id, { locked: true }, `Đã khóa tài khoản ${u.name}`)}>
                        Khóa
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-purple-200/50">
          Bản thật: người dùng đến từ Supabase Auth, vai trò lưu ở bảng profiles và kiểm tra bằng RLS.
        </p>
      </Panel>
    </div>
  );
}
