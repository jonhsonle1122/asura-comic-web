import { NextResponse } from "next/server";
import { loadCatalog } from "@/lib/catalog";
import { rankSimilar } from "@/lib/search-core";

export const dynamic = "force-dynamic";

/**
 * Gợi ý truyện tương tự: GET /api/recommend?comicId=...&limit=6
 * Có embedding (đã chạy add-embedding.sql + admin tạo embedding) →
 * cosine ngữ nghĩa; chưa có → thể loại chung + rating + lượt đọc.
 * Tính phía server để dùng đúng dữ liệu thật + embedding không lộ ra client.
 */
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const comicId = params.get("comicId") ?? "";
  if (!comicId || comicId.length > 200) {
    return NextResponse.json({ error: "Thiếu comicId" }, { status: 400 });
  }
  const limit = Math.min(24, Math.max(1, Math.floor(Number(params.get("limit"))) || 6));
  const { items, source } = await loadCatalog();
  const target = items.find((i) => i.comic.id === comicId);
  if (!target) {
    return NextResponse.json({ error: "Không tìm thấy truyện" }, { status: 404 });
  }
  const { results, mode } = rankSimilar(target, items, limit);
  return NextResponse.json({ ok: true, mode, source, results });
}
