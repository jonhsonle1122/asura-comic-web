/**
 * Client gọi API admin phía server (/api/admin/*). Mọi thao tác ghi của
 * khu admin đi qua đây và CHỜ kết quả thật: lỗi thì throw Error với thông
 * điệp từ server để UI hiện toast lỗi, không báo thành công giả.
 */
export async function adminMutate<T = Record<string, unknown>>(
  action: string,
  payload: Record<string, unknown>,
): Promise<T> {
  const res = await fetch("/api/admin/mutate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, payload }),
  });
  const j = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(typeof j.error === "string" ? j.error : `Lỗi ${res.status}`);
  }
  return j as T;
}

export async function fetchAdminData(): Promise<Record<string, unknown>> {
  const res = await fetch("/api/admin/data", { cache: "no-store" });
  const j = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(typeof j.error === "string" ? j.error : `Lỗi ${res.status}`);
  }
  return j;
}

/** Gọi API công khai (bình luận/đánh giá/reaction), lỗi throw thông điệp thật. */
export async function publicApi<T = Record<string, unknown>>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const j = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(typeof j.error === "string" ? j.error : `Lỗi ${res.status}`);
  }
  return j as T;
}
