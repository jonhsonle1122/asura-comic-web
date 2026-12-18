import { NextResponse } from "next/server";
import { adminWriteGuard } from "@/lib/supabase-admin";
import {
  MISSING_GEMINI_KEY_MSG, geminiKeyStatus, resolveGeminiKey, testGeminiKey,
} from "@/lib/gemini";

export const dynamic = "force-dynamic";

/** Test khóa Gemini đang hiệu lực (database → env). */
export async function POST(req: Request) {
  const blocked = await adminWriteGuard(req);
  if (blocked) return blocked;
  const { key } = await resolveGeminiKey(true);
  if (!key) {
    return NextResponse.json({ error: MISSING_GEMINI_KEY_MSG }, { status: 400 });
  }
  try {
    const ms = await testGeminiKey(key);
    return NextResponse.json({ ok: true, ms, ...(await geminiKeyStatus()) });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Lỗi kiểm tra kết nối Gemini" },
      { status: 502 },
    );
  }
}
