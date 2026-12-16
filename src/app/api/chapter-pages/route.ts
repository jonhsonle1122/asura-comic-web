import { NextResponse } from "next/server";
import { getChapterPages } from "@/lib/mangadex";
import { getServiceClient } from "@/lib/supabase-admin";
import { listStoredPages } from "@/lib/chapter-pages";

export const dynamic = "force-dynamic";

/**
 * GET /api/chapter-pages?chapterId=<mangadexChapterId>
 * Công khai: lấy URL ảnh tươi từ MangaDex at-home (URL hết hạn ~15 phút
 * nên không lưu DB; cache ngắn 5 phút ở CDN/trình duyệt).
 */
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  // Trang đã lưu tại web (trình sửa trang): ưu tiên hơn nguồn MangaDex.
  // Reader chỉ gọi khi chương không bị khóa Premium phía giao diện
  // (khóa Premium hiện là demo phía client, như route MangaDex bên dưới).
  const internalChapterId = params.get("internalChapterId")?.trim();
  if (internalChapterId) {
    const sb = getServiceClient();
    if (!sb) return NextResponse.json({ pages: [] });
    try {
      const stored = await listStoredPages(sb, internalChapterId);
      return NextResponse.json(
        { pages: stored.map((p) => p.imageUrl), stored: stored.length > 0 },
        { headers: { "Cache-Control": "public, max-age=60, s-maxage=60" } },
      );
    } catch {
      return NextResponse.json({ pages: [] });
    }
  }
  const chapterId = params.get("chapterId")?.trim();
  if (!chapterId || !/^[0-9a-f-]{36}$/i.test(chapterId)) {
    return NextResponse.json({ error: "chapterId không hợp lệ" }, { status: 400 });
  }
  try {
    const { pages } = await getChapterPages(chapterId);
    if (!pages.length) {
      return NextResponse.json(
        { error: "Chương này không có trang ảnh trên MangaDex" },
        { status: 404 },
      );
    }
    return NextResponse.json(
      { pages },
      { headers: { "Cache-Control": "public, max-age=300, s-maxage=300" } },
    );
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Lỗi lấy ảnh chương" },
      { status: 502 },
    );
  }
}
