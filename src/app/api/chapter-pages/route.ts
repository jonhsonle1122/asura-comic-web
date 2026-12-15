import { NextResponse } from "next/server";
import { getChapterPages } from "@/lib/mangadex";

export const dynamic = "force-dynamic";

/**
 * GET /api/chapter-pages?chapterId=<mangadexChapterId>
 * Công khai: lấy URL ảnh tươi từ MangaDex at-home (URL hết hạn ~15 phút
 * nên không lưu DB; cache ngắn 5 phút ở CDN/trình duyệt).
 */
export async function GET(req: Request) {
  const chapterId = new URL(req.url).searchParams.get("chapterId")?.trim();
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
