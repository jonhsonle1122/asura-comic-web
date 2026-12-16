import { NextResponse } from "next/server";
import {
  getServiceClient, isAdminRequest, MISSING_SERVICE_KEY_MSG,
} from "@/lib/supabase-admin";
import {
  OPENROUTER_MODEL_SETTING, fetchOpenRouterModels, invalidateOpenRouterCache,
  openRouterStatus,
} from "@/lib/openrouter";

export const dynamic = "force-dynamic";

/** Lưu model OpenRouter admin đã chọn vào settings.openrouter_model. */
export async function POST(req: Request) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "Chưa đăng nhập admin" }, { status: 401 });
  }
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const model = typeof body.model === "string" ? body.model.trim() : "";
  if (!model || /\s/.test(model) || model.length > 200) {
    return NextResponse.json({ error: "Model không hợp lệ" }, { status: 400 });
  }
  // Đối chiếu với danh sách thật để tránh lưu model không tồn tại.
  try {
    const models = await fetchOpenRouterModels();
    if (!models.some((m) => m.id === model)) {
      return NextResponse.json(
        { error: `Model "${model}" không có trong danh sách OpenRouter hiện tại` },
        { status: 400 },
      );
    }
  } catch {
    // Lỗi mạng khi tải danh sách: vẫn cho lưu, model sẽ được kiểm chứng
    // ở lượt "Thử model" đầu tiên.
  }
  const sb = getServiceClient();
  if (!sb) {
    return NextResponse.json({ error: MISSING_SERVICE_KEY_MSG }, { status: 500 });
  }
  const { error } = await sb.from("settings").upsert({
    key: OPENROUTER_MODEL_SETTING,
    value: model,
    updated_at: new Date().toISOString(),
  });
  if (error) {
    return NextResponse.json(
      { error: `Lưu model vào database thất bại: ${error.message}` },
      { status: 500 },
    );
  }
  invalidateOpenRouterCache();
  return NextResponse.json(await openRouterStatus());
}
