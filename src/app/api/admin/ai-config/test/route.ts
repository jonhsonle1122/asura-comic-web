import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/supabase-admin";
import {
  MISSING_GEMINI_KEY_MSG, geminiKeyStatus, resolveGeminiKey, testGeminiKey,
} from "@/lib/gemini";

export const dynamic = "force-dynamic";

/** Test khóa Gemini đang hiệu lực (database → env). */
export async function POST(req: Request) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "Chưa đăng nhập admin" }, { status: 401 });
  }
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
