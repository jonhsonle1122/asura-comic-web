import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/supabase-admin";
import { chatCompletion } from "@/lib/openrouter";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Thử model đã chọn bằng một câu chào ngắn qua khóa đã lưu. */
export async function POST(req: Request) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "Chưa đăng nhập admin" }, { status: 401 });
  }
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const model =
    typeof body.model === "string" && body.model.trim() ? body.model.trim() : undefined;
  try {
    const r = await chatCompletion(
      [
        {
          role: "user",
          content: "Chào bạn! Hãy trả lời ngắn gọn một câu tiếng Việt giới thiệu bạn là model AI nào.",
        },
      ],
      { model, maxTokens: 200 },
    );
    return NextResponse.json({ ok: true, reply: r.text, model: r.model, ms: r.ms });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Thử model thất bại" },
      { status: 502 },
    );
  }
}
