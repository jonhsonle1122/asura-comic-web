import { NextResponse } from "next/server";
import {
  getServiceClient, MISSING_SERVICE_KEY_MSG,
} from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** POST /api/comments/like {id} — tăng likes của 1 bình luận. */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const id = typeof body.id === "string" ? body.id : "";
  if (!UUID_RE.test(id)) {
    return NextResponse.json({ error: "id bình luận không hợp lệ" }, { status: 400 });
  }
  const sb = getServiceClient();
  if (!sb) {
    return NextResponse.json({ error: MISSING_SERVICE_KEY_MSG }, { status: 500 });
  }
  const { data: cur, error: e1 } = await sb.from("comments")
    .select("likes").eq("id", id).maybeSingle();
  if (e1) return NextResponse.json({ error: `Lỗi đọc bình luận: ${e1.message}` }, { status: 502 });
  if (!cur) return NextResponse.json({ error: "Không tìm thấy bình luận" }, { status: 404 });
  const likes = Number(cur.likes ?? 0) + 1;
  const { error: e2 } = await sb.from("comments").update({ likes }).eq("id", id);
  if (e2) return NextResponse.json({ error: `Lỗi thích bình luận: ${e2.message}` }, { status: 502 });
  return NextResponse.json({ ok: true, likes });
}
