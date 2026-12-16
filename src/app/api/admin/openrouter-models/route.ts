import { NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/supabase-admin";
import {
  fetchOpenRouterModels, getSelectedOpenRouterModel, pickDefaultFreeModel,
} from "@/lib/openrouter";

export const dynamic = "force-dynamic";

/**
 * Danh sách model thật từ OpenRouter (server tải + cache ~1 giờ)
 * kèm model đang chọn / mặc định để giao diện đánh dấu.
 */
export async function GET(req: Request) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "Chưa đăng nhập admin" }, { status: 401 });
  }
  try {
    const models = await fetchOpenRouterModels();
    const selected = await getSelectedOpenRouterModel(true);
    return NextResponse.json({
      models,
      selectedModel: selected,
      defaultModel: pickDefaultFreeModel(models),
      freeCount: models.filter((m) => m.free).length,
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Không tải được danh sách model OpenRouter" },
      { status: 502 },
    );
  }
}
