import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  getServiceClient, isAdminRequest, MISSING_SERVICE_KEY_MSG,
} from "@/lib/supabase-admin";
import { mapChapter, mapComic, mapMailLog } from "@/lib/db-map";

export const dynamic = "force-dynamic";

/**
 * POST /api/admin/mutate {action, payload}
 * Mọi thao tác ghi của khu admin đi qua đây: kiểm cookie admin, ghi bằng
 * service role (bỏ qua RLS). GIỚI HẠN CỨNG: chỉ các action trong danh sách
 * trắng dưới đây, mỗi action chỉ chạm đúng bảng/cột đã định sẵn — client
 * không gửi được tên bảng hay cột tùy ý.
 */

class ApiError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

type Payload = Record<string, unknown>;

const str = (p: Payload, key: string, max: number, required = true): string => {
  const v = typeof p[key] === "string" ? (p[key] as string).trim() : "";
  if (required && !v) throw new ApiError(`Thiếu trường ${key}`);
  if (v.length > max) throw new ApiError(`Trường ${key} quá dài (tối đa ${max} ký tự)`);
  return v;
};
const idOf = (p: Payload, key = "id"): string => str(p, key, 200);
const intOf = (p: Payload, key: string, min: number, max: number): number => {
  const v = Math.floor(Number(p[key]));
  if (!Number.isFinite(v) || v < min || v > max) {
    throw new ApiError(`Trường ${key} phải là số nguyên ${min}–${max}`);
  }
  return v;
};
const boolOf = (p: Payload, key: string): boolean => p[key] === true;
const strList = (p: Payload, key: string, maxItems = 10): string[] => {
  if (!Array.isArray(p[key])) return [];
  return (p[key] as unknown[])
    .filter((x): x is string => typeof x === "string" && x.length <= 200)
    .slice(0, maxItems);
};
const oneOf = <T extends string>(p: Payload, key: string, allowed: readonly T[]): T => {
  const v = p[key];
  if (typeof v !== "string" || !(allowed as readonly string[]).includes(v)) {
    throw new ApiError(`Trường ${key} không hợp lệ`);
  }
  return v as T;
};
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const COMIC_STATUSES = ["ongoing", "completed", "pending", "rejected", "hidden"] as const;

function check(error: { message: string } | null, what: string) {
  if (error) throw new ApiError(`Lỗi database khi ${what}: ${error.message}`, 502);
}

/** Cập nhật 1 dòng, bắt buộc có dòng khớp (không báo thành công giả). */
async function updateOne(
  sb: SupabaseClient, table: string, id: string,
  patch: Record<string, unknown>, what: string,
) {
  const { data, error } = await sb.from(table).update(patch).eq("id", id).select("id");
  check(error, what);
  if (!data?.length) throw new ApiError(`Không tìm thấy ${what} trong database`, 404);
}

async function deleteOne(sb: SupabaseClient, table: string, id: string, what: string) {
  const { data, error } = await sb.from(table).delete().eq("id", id).select("id");
  check(error, what);
  if (!data?.length) throw new ApiError(`Không tìm thấy ${what} trong database`, 404);
}

const ACTIONS: Record<
  string,
  (sb: SupabaseClient, p: Payload) => Promise<Record<string, unknown>>
> = {
  /* ---------- Truyện ---------- */
  "comic.approve": async (sb, p) => {
    await updateOne(sb, "comics", idOf(p), { status: "ongoing" }, "duyệt truyện");
    return {};
  },
  "comic.reject": async (sb, p) => {
    await updateOne(sb, "comics", idOf(p), { status: "rejected" }, "từ chối truyện");
    return {};
  },
  "comic.hide": async (sb, p) => {
    await updateOne(sb, "comics", idOf(p), { status: "hidden" }, "ẩn truyện");
    return {};
  },
  "comic.show": async (sb, p) => {
    await updateOne(sb, "comics", idOf(p), { status: "ongoing" }, "hiện lại truyện");
    return {};
  },
  "comic.create": async (sb, p) => {
    const row = {
      id: idOf(p),
      slug: str(p, "slug", 200),
      title: str(p, "title", 300),
      author_id: str(p, "authorId", 200, false) || null,
      category_ids: strList(p, "categoryIds"),
      synopsis: str(p, "synopsis", 5000, false),
      status: p.status ? oneOf(p, "status", COMIC_STATUSES) : "ongoing",
      hue: intOf(p, "hue", 0, 360),
      cover_url: str(p, "coverUrl", 1000, false) || null,
    };
    const { data, error } = await sb.from("comics").insert(row).select("*").single();
    check(error, "thêm truyện");
    return { comic: mapComic(data) };
  },
  "comic.update": async (sb, p) => {
    const patch: Record<string, unknown> = {};
    if (p.title !== undefined) patch.title = str(p, "title", 300);
    if (p.authorId !== undefined) patch.author_id = str(p, "authorId", 200, false) || null;
    if (p.categoryIds !== undefined) patch.category_ids = strList(p, "categoryIds");
    if (p.synopsis !== undefined) patch.synopsis = str(p, "synopsis", 5000, false);
    if (p.hue !== undefined) patch.hue = intOf(p, "hue", 0, 360);
    if (p.status !== undefined) patch.status = oneOf(p, "status", COMIC_STATUSES);
    if (p.coverUrl !== undefined) patch.cover_url = str(p, "coverUrl", 1000, false) || null;
    if (!Object.keys(patch).length) throw new ApiError("Không có trường nào để cập nhật");
    patch.updated_at = new Date().toISOString();
    await updateOne(sb, "comics", idOf(p), patch, "sửa truyện");
    return {};
  },
  "comic.delete": async (sb, p) => {
    // chapters/chapter_pages/comments… tự xóa theo FK cascade
    await deleteOne(sb, "comics", idOf(p), "xóa truyện");
    return {};
  },

  /* ---------- Chương ---------- */
  "chapter.create": async (sb, p) => {
    const comicId = idOf(p, "comicId");
    const row = {
      id: idOf(p),
      comic_id: comicId,
      number: intOf(p, "number", 1, 100000),
      title: str(p, "title", 300, false) || `Chương ${intOf(p, "number", 1, 100000)}`,
      is_premium: boolOf(p, "isPremium"),
      page_count: intOf(p, "pageCount", 1, 500),
    };
    const { data, error } = await sb.from("chapters").insert(row).select("*").single();
    check(error, "thêm chương");
    await sb.from("comics")
      .update({ updated_at: new Date().toISOString() }).eq("id", comicId);
    return { chapter: mapChapter(data) };
  },
  "chapter.update": async (sb, p) => {
    const patch: Record<string, unknown> = {};
    if (p.number !== undefined) patch.number = intOf(p, "number", 1, 100000);
    if (p.title !== undefined) patch.title = str(p, "title", 300, false);
    if (p.isPremium !== undefined) patch.is_premium = boolOf(p, "isPremium");
    if (p.pageCount !== undefined) patch.page_count = intOf(p, "pageCount", 1, 500);
    if (!Object.keys(patch).length) throw new ApiError("Không có trường nào để cập nhật");
    await updateOne(sb, "chapters", idOf(p), patch, "sửa chương");
    return {};
  },
  "chapter.delete": async (sb, p) => {
    await deleteOne(sb, "chapters", idOf(p), "xóa chương");
    return {};
  },
  "chapter.togglePremium": async (sb, p) => {
    await updateOne(sb, "chapters", idOf(p),
      { is_premium: boolOf(p, "isPremium") }, "đổi khóa Premium chương");
    return {};
  },

  /* ---------- Tác giả ---------- */
  "author.create": async (sb, p) => {
    const { error } = await sb.from("authors").insert({
      id: idOf(p), name: str(p, "name", 200), bio: str(p, "bio", 2000, false) || null,
    });
    check(error, "thêm tác giả");
    return {};
  },
  "author.update": async (sb, p) => {
    await updateOne(sb, "authors", idOf(p), {
      name: str(p, "name", 200), bio: str(p, "bio", 2000, false) || null,
    }, "sửa tác giả");
    return {};
  },
  "author.delete": async (sb, p) => {
    const id = idOf(p);
    const { data, error } = await sb.from("comics").select("id").eq("author_id", id).limit(1);
    check(error, "kiểm tra truyện của tác giả");
    if (data?.length) throw new ApiError("Tác giả đang có truyện — không xóa được", 409);
    await deleteOne(sb, "authors", id, "xóa tác giả");
    return {};
  },

  /* ---------- Thể loại ---------- */
  "category.create": async (sb, p) => {
    const { error } = await sb.from("categories").insert({
      id: idOf(p), name: str(p, "name", 200), slug: str(p, "slug", 200),
    });
    check(error, "thêm thể loại");
    return {};
  },
  "category.update": async (sb, p) => {
    await updateOne(sb, "categories", idOf(p), {
      name: str(p, "name", 200), slug: str(p, "slug", 200),
    }, "sửa thể loại");
    return {};
  },
  "category.delete": async (sb, p) => {
    const id = idOf(p);
    // Gỡ thể loại khỏi mọi truyện đang gắn, rồi mới xóa thể loại
    const { data, error } = await sb.from("comics")
      .select("id, category_ids").contains("category_ids", [id]).limit(1000);
    check(error, "tìm truyện gắn thể loại");
    for (const c of data ?? []) {
      const ids = (c.category_ids as string[]).filter((x) => x !== id);
      const { error: e2 } = await sb.from("comics")
        .update({ category_ids: ids }).eq("id", c.id);
      check(e2, "gỡ thể loại khỏi truyện");
    }
    await deleteOne(sb, "categories", id, "xóa thể loại");
    return {};
  },

  /* ---------- Người dùng (profiles) ---------- */
  "user.updateRole": async (sb, p) => {
    const id = idOf(p);
    if (!UUID_RE.test(id)) {
      throw new ApiError("Người dùng này chưa có trong database (chưa có tài khoản Supabase Auth)", 400);
    }
    const role = oneOf(p, "role", ["reader", "author", "admin"] as const);
    await updateOne(sb, "profiles", id, { role }, "đổi vai trò người dùng");
    return {};
  },
  "user.toggleLock": async (sb, p) => {
    const id = idOf(p);
    if (!UUID_RE.test(id)) {
      throw new ApiError("Người dùng này chưa có trong database (chưa có tài khoản Supabase Auth)", 400);
    }
    await updateOne(sb, "profiles", id, { locked: boolOf(p, "locked") }, "khóa/mở khóa người dùng");
    return {};
  },

  /* ---------- Thông báo ---------- */
  "announcement.create": async (sb, p) => {
    const { error } = await sb.from("announcements").insert({
      id: idOf(p), title: str(p, "title", 300), body: str(p, "body", 5000, false),
    });
    check(error, "thêm thông báo");
    return {};
  },
  "announcement.delete": async (sb, p) => {
    await deleteOne(sb, "announcements", idOf(p), "xóa thông báo");
    return {};
  },

  /* ---------- Doanh thu / rút tiền ---------- */
  "revenue.withdrawApprove": async (sb, p) => decideWithdraw(sb, p, "done"),
  "revenue.withdrawReject": async (sb, p) => decideWithdraw(sb, p, "rejected"),
  "revenue.topupApprove": async (sb, p) => decideTopup(sb, p, true),
  "revenue.topupReject": async (sb, p) => decideTopup(sb, p, false),
  // Cấu hình Premium: giá mở khóa (xu) + ngân hàng nhận VietQR nạp xu.
  "settings.updatePremium": async (sb, p) => {
    const priceXu = intOf(p, "priceXu", 1, 100000);
    const bankBin = str(p, "bankBin", 20, false);
    const bankAccount = str(p, "bankAccount", 40, false);
    const bankHolder = str(p, "bankHolder", 100, false);
    if ((bankBin && !/^\d{6}$/.test(bankBin)) || (bankAccount && !/^[0-9A-Za-z]+$/.test(bankAccount))) {
      throw new ApiError("Mã BIN ngân hàng phải 6 chữ số, số tài khoản chỉ gồm chữ/số");
    }
    const rows = [
      { key: "premium_chapter_price_xu", value: priceXu },
      { key: "bank_bin", value: bankBin },
      { key: "bank_account", value: bankAccount },
      { key: "bank_holder", value: bankHolder },
    ].map((r) => ({ ...r, updated_at: new Date().toISOString() }));
    const { error } = await sb.from("settings").upsert(rows, { onConflict: "key" });
    check(error, "lưu cấu hình Premium");
    return { priceXu, bankBin, bankAccount, bankHolder };
  },

  /* ---------- Mail (mô phỏng gửi, chỉ ghi log thật) ---------- */
  "mail.send": async (sb, p) => {
    const subject = str(p, "subject", 300);
    const body = str(p, "body", 10000);
    const audience = str(p, "audience", 100);
    const testEmail = typeof p.testEmail === "string" ? p.testEmail.trim() : "";
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) {
      throw new ApiError(
        "Chưa gắn RESEND_API_KEY trên Vercel nên chưa gửi mail thật được",
        500,
      );
    }
    let recipients: string[] = [];
    if (testEmail) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(testEmail)) {
        throw new ApiError("Email nhận test không hợp lệ", 400);
      }
      recipients = [testEmail];
    } else {
      let q = sb.from("profiles").select("email, role, locked").eq("locked", false);
      if (audience === "author" || audience === "reader") q = q.eq("role", audience);
      const { data: rows, error: qErr } = await q;
      check(qErr, "lấy danh sách người nhận");
      recipients = (rows ?? [])
        .map((r) => r.email as string | null)
        .filter((e): e is string => !!e);
    }
    if (recipients.length === 0) {
      throw new ApiError(
        "Chưa có người nhận nào có email trong database — nhập email nhận test để gửi thử",
        400,
      );
    }
    const from = process.env.MAIL_FROM || "Asura Comic Web <onboarding@resend.dev>";
    const res = await fetch("https://api.resend.com/emails/batch", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(
        recipients.slice(0, 100).map((to) => ({ from, to: [to], subject, text: body })),
      ),
    });
    const resBody = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg =
        (resBody as { message?: string }).message ||
        `Resend trả lỗi ${res.status}`;
      throw new ApiError(`Gửi mail thất bại: ${msg}`, 502);
    }
    const sent = Math.min(recipients.length, 100);
    const { data, error } = await sb.from("mail_logs").insert({
      subject,
      audience: testEmail ? `test:${testEmail}` : audience,
      sent_count: sent,
    }).select("*").single();
    check(error, "ghi log mail");
    return { mailLog: mapMailLog(data), sentCount: sent, recipients };
  },
};

async function decideWithdraw(
  sb: SupabaseClient, p: Payload, status: "done" | "rejected",
): Promise<Record<string, unknown>> {
  const id = idOf(p);
  if (!UUID_RE.test(id)) {
    throw new ApiError("Giao dịch này chưa có trong database (dữ liệu mẫu)", 400);
  }
  const { data, error } = await sb.from("payments")
    .update({ status })
    .eq("id", id).eq("type", "withdraw").eq("status", "pending")
    .select("id");
  check(error, "duyệt rút tiền");
  if (!data?.length) {
    throw new ApiError("Không tìm thấy yêu cầu rút tiền đang chờ duyệt", 404);
  }
  return {};
}

/**
 * Duyệt/từ chối yêu cầu nạp xu (VietQR admin duyệt tay).
 * Chống duyệt hai lần: chỉ chuyển trạng thái khi còn pending (update có
 * điều kiện status='pending'), cộng xu đúng một lần theo amount_xu.
 */
async function decideTopup(
  sb: SupabaseClient, p: Payload, approve: boolean,
): Promise<Record<string, unknown>> {
  const id = idOf(p);
  if (!UUID_RE.test(id)) {
    throw new ApiError("Giao dịch này chưa có trong database (dữ liệu mẫu)", 400);
  }
  const { data: payment, error: readErr } = await sb
    .from("payments")
    .select("id, user_id, amount_xu, status, type")
    .eq("id", id)
    .maybeSingle();
  check(readErr, "đọc yêu cầu nạp xu");
  if (!payment || payment.type !== "topup") {
    throw new ApiError("Không tìm thấy yêu cầu nạp xu", 404);
  }
  if (payment.status !== "pending") {
    throw new ApiError("Yêu cầu này đã được xử lý rồi", 409);
  }
  const { data: updated, error: updErr } = await sb
    .from("payments")
    .update({ status: approve ? "done" : "rejected" })
    .eq("id", id).eq("type", "topup").eq("status", "pending")
    .select("id");
  check(updErr, "duyệt nạp xu");
  if (!updated?.length) {
    throw new ApiError("Yêu cầu này vừa được xử lý ở nơi khác", 409);
  }
  if (!approve) return { status: "rejected" };
  const xu = Number(payment.amount_xu ?? 0);
  if (!payment.user_id || xu <= 0) {
    throw new ApiError("Yêu cầu nạp thiếu người dùng/số xu", 400);
  }
  // Cộng xu có điều kiện chống đua số dư (đọc lại tối đa 3 lần).
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data: prof, error: profErr } = await sb
      .from("profiles")
      .select("balance_xu")
      .eq("id", payment.user_id)
      .single();
    check(profErr, "đọc số dư người dùng");
    const balance = Number(prof?.balance_xu ?? 0);
    const { data: credited, error: creditErr } = await sb
      .from("profiles")
      .update({ balance_xu: balance + xu })
      .eq("id", payment.user_id)
      .eq("balance_xu", balance)
      .select("balance_xu");
    check(creditErr, "cộng xu");
    if (credited?.length) {
      return { status: "done", creditedXu: xu, balanceXu: Number(credited[0].balance_xu) };
    }
  }
  throw new ApiError("Số dư thay đổi liên tục, kiểm tra lại trong Quản lý người dùng", 409);
}

export async function POST(req: Request) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "Chưa đăng nhập admin" }, { status: 401 });
  }
  const sb = getServiceClient();
  if (!sb) {
    return NextResponse.json({ error: MISSING_SERVICE_KEY_MSG }, { status: 500 });
  }
  const body = (await req.json().catch(() => ({}))) as Payload;
  const action = typeof body.action === "string" ? body.action : "";
  const handler = ACTIONS[action];
  if (!handler) {
    return NextResponse.json({ error: `Action không hợp lệ: ${action}` }, { status: 400 });
  }
  const payload = (body.payload ?? {}) as Payload;
  try {
    const result = await handler(sb, payload);
    return NextResponse.json({ ok: true, ...result });
  } catch (e) {
    if (e instanceof ApiError) {
      return NextResponse.json({ error: e.message }, { status: e.status });
    }
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Lỗi không xác định" },
      { status: 500 },
    );
  }
}
