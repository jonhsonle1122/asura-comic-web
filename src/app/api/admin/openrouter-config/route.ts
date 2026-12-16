import { NextResponse } from "next/server";
import {
  getServiceClient, isAdminRequest, MISSING_SERVICE_KEY_MSG,
} from "@/lib/supabase-admin";
import {
  OPENROUTER_KEY_SETTING, invalidateOpenRouterCache, openRouterStatus,
  testOpenRouterKey,
} from "@/lib/openrouter";

export const dynamic = "force-dynamic";

/**
 * Cấu hình khóa OpenRouter trong admin (Admin → Cài đặt AI).
 * Khóa lưu ở settings.openrouter_api_key, chỉ server (service role)
 * đọc/ghi; policy settings_public_read không cho anon đọc key này.
 * API KHÔNG BAO GIỜ trả khóa đầy đủ — chỉ trạng thái + 4 ký tự cuối.
 */

export async function GET(req: Request) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "Chưa đăng nhập admin" }, { status: 401 });
  }
  return NextResponse.json(await openRouterStatus());
}

export async function POST(req: Request) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "Chưa đăng nhập admin" }, { status: 401 });
  }
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const apiKey = typeof body.apiKey === "string" ? body.apiKey.trim() : "";
  if (!apiKey || /\s/.test(apiKey) || apiKey.length < 20 || apiKey.length > 300) {
    return NextResponse.json(
      { error: "Khóa không hợp lệ: phải là một chuỗi không khoảng trắng, độ dài hợp lý. Copy nguyên khóa từ openrouter.ai/keys." },
      { status: 400 },
    );
  }
  // Test thật trước khi lưu — khóa sai thì không lưu.
  let ms: number;
  try {
    ms = await testOpenRouterKey(apiKey);
  } catch (e) {
    return NextResponse.json(
      { error: `Khóa không dùng được, chưa lưu: ${e instanceof Error ? e.message : "lỗi không rõ"}` },
      { status: 400 },
    );
  }
  const sb = getServiceClient();
  if (!sb) {
    return NextResponse.json({ error: MISSING_SERVICE_KEY_MSG }, { status: 500 });
  }
  const { error } = await sb.from("settings").upsert({
    key: OPENROUTER_KEY_SETTING,
    value: apiKey,
    updated_at: new Date().toISOString(),
  });
  if (error) {
    return NextResponse.json(
      { error: `Lưu khóa vào database thất bại: ${error.message}` },
      { status: 500 },
    );
  }
  invalidateOpenRouterCache();
  return NextResponse.json({ ...(await openRouterStatus()), testMs: ms });
}

export async function DELETE(req: Request) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "Chưa đăng nhập admin" }, { status: 401 });
  }
  const sb = getServiceClient();
  if (!sb) {
    return NextResponse.json({ error: MISSING_SERVICE_KEY_MSG }, { status: 500 });
  }
  const { error } = await sb.from("settings").delete().eq("key", OPENROUTER_KEY_SETTING);
  if (error) {
    return NextResponse.json(
      { error: `Xóa khóa trong database thất bại: ${error.message}` },
      { status: 500 },
    );
  }
  invalidateOpenRouterCache();
  return NextResponse.json(await openRouterStatus());
}
