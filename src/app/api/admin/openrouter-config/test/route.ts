import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/supabase-admin";
import {
  MISSING_OPENROUTER_KEY_MSG, openRouterStatus, resolveOpenRouterKey,
  testOpenRouterKey,
} from "@/lib/openrouter";

export const dynamic = "force-dynamic";

/** Test khóa OpenRouter đang hiệu lực (database → env). */
export async function POST(req: Request) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "Chưa đăng nhập admin" }, { status: 401 });
  }
  const { key } = await resolveOpenRouterKey(true);
  if (!key) {
    return NextResponse.json({ error: MISSING_OPENROUTER_KEY_MSG }, { status: 400 });
  }
  try {
    const ms = await testOpenRouterKey(key);
    return NextResponse.json({ ok: true, ms, ...(await openRouterStatus()) });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Lỗi kiểm tra kết nối OpenRouter" },
      { status: 502 },
    );
  }
}
