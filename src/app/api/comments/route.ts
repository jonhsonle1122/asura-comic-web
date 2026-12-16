import { NextResponse } from "next/server";
import {
  getServiceClient, MISSING_SERVICE_KEY_MSG,
} from "@/lib/supabase-admin";
import { mapComment } from "@/lib/db-map";
import type { CommentItem } from "@/lib/types";

export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Bình luận của khách (chưa đăng nhập) lưu thật qua API server + service role.
 * GET /api/comments?chapterKey=<slug>:<số chương> — danh sách gồm replies 1 cấp.
 * POST /api/comments {chapterKey, chapterId?, userName, body, parentId?}
 */
export async function GET(req: Request) {
  const chapterKey = new URL(req.url).searchParams.get("chapterKey") ?? "";
  if (!chapterKey || chapterKey.length > 300) {
    return NextResponse.json({ error: "Thiếu chapterKey" }, { status: 400 });
  }
  const sb = getServiceClient();
  if (!sb) {
    return NextResponse.json({ error: MISSING_SERVICE_KEY_MSG }, { status: 500 });
  }
  const { data, error } = await sb.from("comments")
    .select("*").eq("chapter_key", chapterKey)
    .order("created_at", { ascending: false }).limit(500);
  if (error) {
    return NextResponse.json({ error: `Lỗi đọc bình luận: ${error.message}` }, { status: 502 });
  }
  const rows = data ?? [];
  const byId = new Map<string, CommentItem>();
  for (const r of rows) byId.set(String(r.id), mapComment(r));
  const top: CommentItem[] = [];
  // rows mới→cũ; replies hiển thị cũ→mới nên duyệt ngược khi gắn
  for (const r of [...rows].reverse()) {
    const item = byId.get(String(r.id))!;
    const parentId = r.parent_id ? String(r.parent_id) : null;
    const parent = parentId ? byId.get(parentId) : undefined;
    if (parent) {
      parent.replies.push({ id: item.id, userName: item.userName, body: item.body });
    }
  }
  for (const r of rows) {
    if (!r.parent_id) top.push(byId.get(String(r.id))!);
  }
  return NextResponse.json({ ok: true, comments: top });
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const chapterKey = typeof body.chapterKey === "string" ? body.chapterKey.trim() : "";
  const userName = (typeof body.userName === "string" ? body.userName.trim() : "") || "Bạn";
  const text = typeof body.body === "string" ? body.body.trim() : "";
  const chapterId = typeof body.chapterId === "string" && body.chapterId
    ? body.chapterId : null;
  const parentId = typeof body.parentId === "string" && body.parentId
    ? body.parentId : null;

  if (!chapterKey || chapterKey.length > 300) {
    return NextResponse.json({ error: "Thiếu chapterKey" }, { status: 400 });
  }
  if (!text || text.length > 1000) {
    return NextResponse.json({ error: "Bình luận phải dài 1–1000 ký tự" }, { status: 400 });
  }
  if (userName.length > 50) {
    return NextResponse.json({ error: "Tên hiển thị tối đa 50 ký tự" }, { status: 400 });
  }
  if (parentId && !UUID_RE.test(parentId)) {
    return NextResponse.json({ error: "parentId không hợp lệ" }, { status: 400 });
  }

  const sb = getServiceClient();
  if (!sb) {
    return NextResponse.json({ error: MISSING_SERVICE_KEY_MSG }, { status: 500 });
  }

  if (parentId) {
    const { data: parent, error } = await sb.from("comments")
      .select("id, chapter_key, parent_id").eq("id", parentId).maybeSingle();
    if (error) {
      return NextResponse.json({ error: `Lỗi kiểm tra bình luận gốc: ${error.message}` }, { status: 502 });
    }
    if (!parent || parent.chapter_key !== chapterKey || parent.parent_id) {
      return NextResponse.json({ error: "Bình luận gốc không tồn tại hoặc không cùng chương" }, { status: 400 });
    }
  }

  const { data, error } = await sb.from("comments").insert({
    chapter_key: chapterKey,
    chapter_id: chapterId,
    user_id: null,
    user_name: userName,
    body: text,
    parent_id: parentId,
  }).select("*").single();
  if (error) {
    return NextResponse.json({ error: `Lỗi đăng bình luận: ${error.message}` }, { status: 502 });
  }
  return NextResponse.json({ ok: true, comment: mapComment(data) });
}
