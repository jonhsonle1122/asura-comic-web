import { NextResponse } from "next/server";
import {
  getServiceClient, isAdminRequest, MISSING_SERVICE_KEY_MSG,
} from "@/lib/supabase-admin";
import {
  chatCompletion, resolveOpenRouterKey, MISSING_OPENROUTER_KEY_MSG,
} from "@/lib/openrouter";
import { mapComic } from "@/lib/db-map";

export const dynamic = "force-dynamic";
export const maxDuration = 90;

/**
 * Admin nhờ AI viết tóm tắt truyện (bản nháp, KHÔNG ghi database):
 * POST /api/admin/ai-summary {comicId}
 * Lấy truyện từ database, gọi OpenRouter (khóa + model đã chọn ở
 * Admin → Cài đặt AI), trả {summary, hook, tags, model, ms,
 * currentSynopsis}. Admin xem/sửa nháp rồi mới lưu qua
 * /api/admin/mutate action comic.update (synopsis).
 */

interface AiDraft {
  summary: string;
  hook: string;
  tags: string[];
}

/** Bóc JSON từ câu trả lời model: bỏ code fence, cắt từ { đầu tới } cuối. */
function parseDraft(text: string): AiDraft {
  const cleaned = text
    .replace(/```(?:json)?/gi, "")
    .trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start >= 0 && end > start) {
    try {
      const j = JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
      const summary = typeof j.summary === "string" ? j.summary.trim() : "";
      if (summary) {
        return {
          summary,
          hook: typeof j.hook === "string" ? j.hook.trim() : "",
          tags: Array.isArray(j.tags)
            ? j.tags
                .filter((t): t is string => typeof t === "string" && t.trim().length > 0)
                .map((t) => t.trim())
                .slice(0, 6)
            : [],
        };
      }
    } catch {
      /* rơi xuống text thô bên dưới */
    }
  }
  // Model không trả JSON đúng mẫu: dùng nguyên văn làm tóm tắt.
  return { summary: cleaned, hook: "", tags: [] };
}

export async function POST(req: Request) {
  if (!(await isAdminRequest(req))) {
    return NextResponse.json({ error: "Chưa đăng nhập admin" }, { status: 401 });
  }
  // Kiểm khóa AI trước để thiếu khóa thì hướng dẫn đúng chỗ dán khóa.
  const { key } = await resolveOpenRouterKey();
  if (!key) {
    return NextResponse.json({ error: MISSING_OPENROUTER_KEY_MSG }, { status: 500 });
  }
  const sb = getServiceClient();
  if (!sb) {
    return NextResponse.json({ error: MISSING_SERVICE_KEY_MSG }, { status: 500 });
  }
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const comicId = typeof body.comicId === "string" ? body.comicId.trim() : "";
  if (!comicId || comicId.length > 200) {
    return NextResponse.json({ error: "Thiếu comicId" }, { status: 400 });
  }

  const { data: row, error } = await sb
    .from("comics").select("*").eq("id", comicId).maybeSingle();
  if (error) {
    return NextResponse.json(
      { error: `Lỗi database khi đọc truyện: ${error.message}` },
      { status: 502 },
    );
  }
  if (!row) {
    return NextResponse.json(
      { error: "Không tìm thấy truyện trong database" },
      { status: 404 },
    );
  }
  const comic = mapComic(row);

  const [authorRes, catsRes, chaptersRes] = await Promise.all([
    comic.authorId
      ? sb.from("authors").select("name").eq("id", comic.authorId).maybeSingle()
      : Promise.resolve({ data: null }),
    comic.categoryIds.length
      ? sb.from("categories").select("id,name").in("id", comic.categoryIds)
      : Promise.resolve({ data: [] }),
    sb.from("chapters").select("id", { count: "exact", head: true })
      .eq("comic_id", comic.id),
  ]);
  const authorName =
    (authorRes.data as { name?: string } | null)?.name ?? "";
  const categoryNames = ((catsRes.data ?? []) as { name?: string }[])
    .map((c) => c.name).filter(Boolean) as string[];
  const chapterCount = chaptersRes.count ?? 0;

  const statusLabel: Record<string, string> = {
    ongoing: "Đang ra", completed: "Hoàn thành", pending: "Chờ duyệt",
    rejected: "Đã từ chối", hidden: "Đang ẩn",
  };

  const system =
    "Bạn là biên tập viên giới thiệu truyện tranh cho một web đọc truyện tiếng Việt. " +
    "Viết hấp dẫn, đúng thông tin được cung cấp, không bịa tình tiết không có trong dữ kiện, " +
    "không spoil kết truyện. Chỉ trả về JSON đúng mẫu được yêu cầu, không kèm lời giải thích.";
  const user = [
    `Hãy viết phần giới thiệu cho truyện tranh sau:`,
    `- Tên truyện: ${comic.title}`,
    authorName ? `- Tác giả: ${authorName}` : "",
    categoryNames.length ? `- Thể loại hiện tại: ${categoryNames.join(", ")}` : "",
    `- Trạng thái: ${statusLabel[comic.status] ?? comic.status}`,
    chapterCount ? `- Số chương hiện có trên web: ${chapterCount}` : "",
    comic.synopsis
      ? `- Mô tả hiện tại (có thể là tiếng Anh hoặc sơ sài, hãy viết lại hay hơn bằng tiếng Việt):\n${comic.synopsis.slice(0, 3000)}`
      : "- Truyện chưa có mô tả; hãy dựa vào tên truyện và thể loại để viết giới thiệu thận trọng, không bịa chi tiết cụ thể.",
    ``,
    `Trả về đúng JSON này (không bọc trong code fence):`,
    `{"summary": "tóm tắt tiếng Việt 120-200 chữ, giọng giới thiệu truyện tranh, không spoil kết", "hook": "một câu hook ngắn tối đa 20 chữ", "tags": ["3-6 thể loại/từ khóa tiếng Việt"]}`,
  ].filter(Boolean).join("\n");

  try {
    const { text, model, ms } = await chatCompletion(
      [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      { maxTokens: 900, temperature: 0.7 },
    );
    const draft = parseDraft(text);
    if (!draft.summary) {
      return NextResponse.json(
        { error: "AI không trả nội dung tóm tắt, thử lại sau." },
        { status: 502 },
      );
    }
    return NextResponse.json({
      ok: true,
      ...draft,
      model,
      ms,
      currentSynopsis: comic.synopsis,
      title: comic.title,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Lỗi gọi AI tóm tắt";
    const status = msg === MISSING_OPENROUTER_KEY_MSG
      ? 500
      : /429|hết lượt/.test(msg)
        ? 429
        : 502;
    return NextResponse.json({ error: msg }, { status });
  }
}
