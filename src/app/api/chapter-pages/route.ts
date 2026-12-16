import { NextResponse } from "next/server";
import { getChapterPages } from "@/lib/mangadex";
import { getServiceClient, isAdminRequest } from "@/lib/supabase-admin";
import { listStoredPages } from "@/lib/chapter-pages";
import { authReader } from "@/lib/premium";

export const dynamic = "force-dynamic";

/**
 * Chương Premium: chỉ trả ảnh khi có cookie admin, hoặc Bearer token
 * độc giả đã mở khóa chương (chapter_unlocks). Chưa mở → 403, API không
 * trả URL ảnh. Giới hạn còn lại: bucket chapter-pages vẫn public nên ai
 * có URL trực tiếp của trang đã lưu vẫn xem được — khóa tuyệt đối cần
 * bucket private + signed URL (đợt sau, xem README).
 */
async function premiumGate(
  req: Request,
  chapterId: string,
): Promise<NextResponse | null> {
  const sb = getServiceClient();
  if (!sb) return null; // chưa nối Supabase: không có dữ liệu premium thật
  const { data: chapter } = await sb
    .from("chapters")
    .select("id, is_premium")
    .eq("id", chapterId)
    .maybeSingle();
  if (!chapter?.is_premium) return null;
  if (await isAdminRequest(req)) return null;
  const auth = await authReader(req);
  if (auth) {
    const { data: unlock } = await sb
      .from("chapter_unlocks")
      .select("chapter_id")
      .eq("user_id", auth.userId)
      .eq("chapter_id", chapterId)
      .maybeSingle();
    if (unlock) return null;
  }
  return NextResponse.json(
    { error: "Chương Premium chưa được mở khóa", premium: true },
    { status: 403, headers: { "Cache-Control": "no-store" } },
  );
}

/**
 * GET /api/chapter-pages?internalChapterId=<id chương trong DB>
 *   → trang đã lưu tại web (trình sửa trang), ưu tiên hơn nguồn MangaDex.
 * GET /api/chapter-pages?chapterId=<mangadexChapterId>
 *   → URL ảnh tươi từ MangaDex at-home (hết hạn ~15 phút, cache 5 phút).
 * Chương Premium cả hai đường đều qua premiumGate ở trên.
 */
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const internalChapterId = params.get("internalChapterId")?.trim();
  if (internalChapterId) {
    const gate = await premiumGate(req, internalChapterId);
    if (gate) return gate;
    const sb = getServiceClient();
    if (!sb) return NextResponse.json({ pages: [] });
    try {
      const stored = await listStoredPages(sb, internalChapterId);
      return NextResponse.json(
        { pages: stored.map((p) => p.imageUrl), stored: stored.length > 0 },
        { headers: { "Cache-Control": "private, max-age=60" } },
      );
    } catch {
      return NextResponse.json({ pages: [] });
    }
  }
  const chapterId = params.get("chapterId")?.trim();
  if (!chapterId || !/^[0-9a-f-]{36}$/i.test(chapterId)) {
    return NextResponse.json({ error: "chapterId không hợp lệ" }, { status: 400 });
  }
  // Chương MangaDex trong DB có source_url='mangadex:{chapterId}':
  // tra ngược để biết có phải Premium không trước khi trả ảnh nguồn.
  const sb = getServiceClient();
  if (sb) {
    const { data: row } = await sb
      .from("chapters")
      .select("id")
      .eq("source_url", `mangadex:${chapterId}`)
      .maybeSingle();
    if (row?.id) {
      const gate = await premiumGate(req, String(row.id));
      if (gate) return gate;
    }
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
      { headers: { "Cache-Control": "private, max-age=300" } },
    );
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Lỗi lấy ảnh chương" },
      { status: 502 },
    );
  }
}
