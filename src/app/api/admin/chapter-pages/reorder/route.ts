import { NextResponse } from "next/server";
import {
  getServiceClient,
  isAdminRequest,
  MISSING_SERVICE_KEY_MSG,
} from "@/lib/supabase-admin";
import { listStoredPages, renumberPages } from "@/lib/chapter-pages";

export const dynamic = "force-dynamic";

/**
 * POST /api/admin/chapter-pages/reorder {chapterId, pageIds[]}
 * Đặt thứ tự trang đúng mảng gửi lên; validate đủ và đúng tập trang.
 */
export async function POST(req: Request) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "Chưa đăng nhập admin" }, { status: 401 });
  }
  const sb = getServiceClient();
  if (!sb) {
    return NextResponse.json({ error: MISSING_SERVICE_KEY_MSG }, { status: 500 });
  }
  try {
    const body = (await req.json().catch(() => ({}))) as {
      chapterId?: string;
      pageIds?: unknown;
    };
    const chapterId = String(body.chapterId ?? "").trim();
    const pageIds = Array.isArray(body.pageIds)
      ? body.pageIds.map((x) => String(x))
      : [];
    if (!chapterId || pageIds.length === 0) {
      return NextResponse.json(
        { error: "Thiếu chapterId hoặc pageIds" },
        { status: 400 },
      );
    }
    const current = await listStoredPages(sb, chapterId);
    const currentIds = new Set(current.map((p) => p.id));
    if (
      pageIds.length !== current.length ||
      new Set(pageIds).size !== pageIds.length ||
      pageIds.some((id) => !currentIds.has(id))
    ) {
      return NextResponse.json(
        { error: "Danh sách thứ tự không khớp các trang hiện có của chương" },
        { status: 400 },
      );
    }
    const byId = new Map(current.map((p) => [p.id, p]));
    await renumberPages(sb, pageIds.map((id) => byId.get(id)!));
    const pages = await listStoredPages(sb, chapterId);
    return NextResponse.json({ pages });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Lỗi sắp xếp trang" },
      { status: 502 },
    );
  }
}
