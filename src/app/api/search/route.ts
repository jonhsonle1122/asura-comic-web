import { NextResponse } from "next/server";
import { loadCatalog } from "@/lib/catalog";
import { embedTexts, hasGeminiKey } from "@/lib/gemini";
import { rankSearch } from "@/lib/search-core";

export const dynamic = "force-dynamic";

/**
 * Tìm kiếm thông minh: POST /api/search {query, limit?}
 * - Luôn có điểm từ khóa bỏ dấu (gõ "tu tien" ra "Tu Tiên").
 * - Có GEMINI_API_KEY + truyện đã có embedding → trộn điểm ngữ nghĩa,
 *   kết quả mang cờ ai=true khi AI đóng góp đáng kể.
 * - Thiếu khóa/lỗi Gemini → vẫn trả kết quả từ khóa, không lỗi giao diện.
 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const query = typeof body.query === "string" ? body.query.trim() : "";
  if (!query) {
    return NextResponse.json({ error: "Thiếu câu tìm kiếm" }, { status: 400 });
  }
  if (query.length > 200) {
    return NextResponse.json(
      { error: "Câu tìm kiếm tối đa 200 ký tự" },
      { status: 400 },
    );
  }
  const limit = Math.min(
    48,
    Math.max(1, Math.floor(Number(body.limit)) || 24),
  );

  const { items, source } = await loadCatalog();
  let queryEmbedding: number[] | null = null;
  let mode: "semantic" | "keyword" = "keyword";
  const anyEmbedding = items.some((i) => i.embedding?.length);
  if ((await hasGeminiKey()) && anyEmbedding) {
    try {
      [queryEmbedding] = await embedTexts([query], "RETRIEVAL_QUERY");
      mode = "semantic";
    } catch {
      queryEmbedding = null; // Gemini lỗi → rơi về từ khóa, không chặn tìm kiếm
    }
  }
  const results = rankSearch(query, items, queryEmbedding, limit);
  return NextResponse.json({ ok: true, mode, source, results });
}
