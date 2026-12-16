import { NextResponse } from "next/server";
import {
  getServiceClient, MISSING_SERVICE_KEY_MSG,
} from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";

const ALLOWED_EMOJI = ["❤️", "🔥", "😂", "😮", "😢"];

/**
 * Reaction của khách lưu thật vào bảng reactions (user_id null).
 * unique(chapter_key, user_id) không chặn trùng khi user_id null, nên
 * đổi emoji/tắt reaction phía client không xóa được dòng cũ — chấp nhận
 * ở giai đoạn demo, ghi rõ trong README.
 * GET /api/reactions?chapterKey=... → {counts: {emoji: số}}
 * POST /api/reactions {chapterKey, emoji}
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
  const { data, error } = await sb.from("reactions")
    .select("emoji").eq("chapter_key", chapterKey).limit(10000);
  if (error) {
    return NextResponse.json({ error: `Lỗi đọc reaction: ${error.message}` }, { status: 502 });
  }
  const counts: Record<string, number> = {};
  for (const r of data ?? []) {
    const e = String(r.emoji);
    counts[e] = (counts[e] ?? 0) + 1;
  }
  return NextResponse.json({ ok: true, counts });
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const chapterKey = typeof body.chapterKey === "string" ? body.chapterKey.trim() : "";
  const emoji = typeof body.emoji === "string" ? body.emoji : "";
  if (!chapterKey || chapterKey.length > 300) {
    return NextResponse.json({ error: "Thiếu chapterKey" }, { status: 400 });
  }
  if (!ALLOWED_EMOJI.includes(emoji)) {
    return NextResponse.json({ error: "Emoji không hợp lệ" }, { status: 400 });
  }
  const sb = getServiceClient();
  if (!sb) {
    return NextResponse.json({ error: MISSING_SERVICE_KEY_MSG }, { status: 500 });
  }
  const { error } = await sb.from("reactions").insert({
    chapter_key: chapterKey, user_id: null, emoji,
  });
  if (error) {
    return NextResponse.json({ error: `Lỗi lưu reaction: ${error.message}` }, { status: 502 });
  }
  return NextResponse.json({ ok: true });
}
