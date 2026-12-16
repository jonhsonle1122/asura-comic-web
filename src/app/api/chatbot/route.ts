import { NextResponse } from "next/server";
import { loadCatalog } from "@/lib/catalog";
import { embedTexts, geminiChat, hasGeminiKey } from "@/lib/gemini";
import { chatCompletion } from "@/lib/openrouter";
import { rankSearch, type SearchableComic } from "@/lib/search-core";
import { fixChatbotReply } from "@/lib/chatbot-reply";

export const dynamic = "force-dynamic";

/**
 * Chatbot gợi ý truyện cho độc giả: POST /api/chatbot
 * {messages: [{role:"user"|"assistant", content}]}
 *
 * - Truy hồi tối đa 8 truyện ứng viên từ kho thật (published) bằng
 *   search-core + embedding Gemini (nếu có khóa); danh sách này là
 *   nguồn sự thật duy nhất, prompt cấm bịa truyện ngoài danh sách.
 * - Sinh câu trả lời theo thứ tự: Gemini chat (gemini-3.5-flash-lite,
 *   gói free hào phóng) → OpenRouter model admin đã chọn → trả lời
 *   dự phòng cố định kèm truyện khớp nhất. Không bao giờ lỗi giao diện
 *   vì thiếu khóa/hết lượt.
 * - Model phải kèm mã [comic:slug] sau tên truyện được nhắc; server
 *   bóc mã ra để trả thẻ truyện và xóa mã khỏi text hiển thị.
 * - Chống lạm dụng: tối đa 10 tin/phút/IP (bộ nhớ tiến trình).
 */

const MAX_MESSAGES = 12;
const MAX_CONTENT = 500;
const MAX_CANDIDATES = 8;
const RATE_LIMIT = 10;
const RATE_WINDOW_MS = 60_000;

const rateMap = new Map<string, number[]>();

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const hits = (rateMap.get(ip) ?? []).filter((t) => now - t < RATE_WINDOW_MS);
  if (hits.length >= RATE_LIMIT) {
    rateMap.set(ip, hits);
    return true;
  }
  hits.push(now);
  rateMap.set(ip, hits);
  // Dọn map thỉnh thoảng để không phình bộ nhớ.
  if (rateMap.size > 5000) {
    for (const [k, v] of rateMap) {
      if (v.every((t) => now - t >= RATE_WINDOW_MS)) rateMap.delete(k);
    }
  }
  return false;
}

interface ChatMsg {
  role: "user" | "assistant";
  content: string;
}

function parseMessages(body: Record<string, unknown>): ChatMsg[] | null {
  if (!Array.isArray(body.messages)) return null;
  const msgs: ChatMsg[] = [];
  for (const raw of body.messages.slice(-MAX_MESSAGES)) {
    if (!raw || typeof raw !== "object") return null;
    const { role, content } = raw as { role?: unknown; content?: unknown };
    if (role !== "user" && role !== "assistant") return null;
    if (typeof content !== "string" || !content.trim()) return null;
    if (content.length > MAX_CONTENT) return null;
    msgs.push({ role, content: content.trim() });
  }
  if (msgs.length === 0 || !msgs.some((m) => m.role === "user")) return null;
  return msgs;
}

function comicCard(item: SearchableComic) {
  const c = item.comic;
  return {
    id: c.id,
    slug: c.slug,
    title: c.title,
    coverUrl: c.coverUrl ?? null,
    hue: c.hue,
    rating: c.rating,
    categories: item.categoryNames,
  };
}

export async function POST(req: Request) {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown";
  if (rateLimited(ip)) {
    return NextResponse.json(
      {
        ok: false,
        error: "Bạn hỏi hơi nhanh rồi, chờ khoảng một phút rồi hỏi tiếp nhé.",
      },
      { status: 429 },
    );
  }

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const messages = parseMessages(body);
  if (!messages) {
    return NextResponse.json(
      {
        ok: false,
        error: `Tin nhắn không hợp lệ (tối đa ${MAX_MESSAGES} tin, mỗi tin ${MAX_CONTENT} ký tự).`,
      },
      { status: 400 },
    );
  }

  // Truy hồi ứng viên: câu hỏi mới nhất + ngữ cảnh các câu hỏi trước.
  const userTexts = messages.filter((m) => m.role === "user").map((m) => m.content);
  const lastQuestion = userTexts[userTexts.length - 1];
  const retrievalQuery = [...userTexts.slice(-3)].join(" ").slice(0, 400);

  const { items } = await loadCatalog();
  const bySlug = new Map(items.map((i) => [i.comic.slug, i]));
  let queryEmbedding: number[] | null = null;
  if ((await hasGeminiKey()) && items.some((i) => i.embedding?.length)) {
    try {
      [queryEmbedding] = await embedTexts([retrievalQuery], "RETRIEVAL_QUERY");
    } catch {
      queryEmbedding = null; // lỗi embedding → thuần từ khóa
    }
  }
  let candidates = rankSearch(retrievalQuery, items, queryEmbedding, MAX_CANDIDATES)
    .map((r) => bySlug.get(r.comic.slug))
    .filter((x): x is SearchableComic => Boolean(x));
  if (candidates.length === 0) {
    // Không khớp gì: lấy truyện điểm/lượt đọc cao nhất làm ứng viên.
    candidates = [...items]
      .sort((a, b) => b.comic.rating - a.comic.rating || b.comic.views - a.comic.views)
      .slice(0, MAX_CANDIDATES);
  }

  const catalogText = candidates
    .map((item, idx) => {
      const c = item.comic;
      const syn = c.synopsis.replace(/\s+/g, " ").slice(0, 240);
      return (
        `${idx + 1}. "${c.title}" [comic:${c.slug}] — thể loại: ` +
        `${item.categoryNames.join(", ") || "chưa rõ"}, điểm ${c.rating}/10. ${syn}`
      );
    })
    .join("\n");

  const systemPrompt =
    "Bạn là trợ lý gợi ý truyện tranh của web Asura Comic Web, nói tiếng Việt thân thiện, ngắn gọn.\n" +
    "Nhiệm vụ: dựa vào gu độc giả mô tả, gợi ý 2–4 truyện hợp nhất TRONG DANH SÁCH ỨNG VIÊN dưới đây, " +
    "mỗi truyện kèm đúng 1 câu lý do vì sao hợp gu. Không spoil nội dung/kết truyện.\n" +
    "TUYỆT ĐỐI chỉ nhắc truyện có trong danh sách ứng viên, không bịa tên truyện ngoài danh sách. " +
    "Tên truyện phải chép ĐÚNG TỪNG CHỮ, đúng dấu như trong danh sách, không tự sửa hay viết tắt. " +
    "Mỗi lần nhắc một truyện, viết tên truyện rồi kèm ngay mã của nó dạng [comic:slug] " +
    "trước dấu hai chấm/số chương (ví dụ: 1. Võ Lâm Chí Tôn [comic:vo-lam-chi-ton]: lý do). " +
    "Truyện nào nhắc trong lời cũng phải có mã, không nhắc truyện mà thiếu mã.\n" +
    "Nếu gu chưa rõ, gợi ý trước 2 truyện rồi hỏi thêm một câu về thể loại/phong cách muốn đọc. " +
    "Nếu độc giả hỏi ngoài chủ đề truyện, khéo léo đưa về gợi ý truyện. " +
    "Trả lời tối đa khoảng 150 chữ, không dùng markdown tiêu đề.\n\n" +
    `DANH SÁCH ỨNG VIÊN (kho truyện thật của web):\n${catalogText}`;

  let reply = "";
  let provider: "gemini" | "openrouter" | "fallback" = "fallback";
  try {
    const r = await geminiChat(systemPrompt, messages, { maxOutputTokens: 700 });
    reply = r.text;
    provider = "gemini";
  } catch {
    try {
      const r = await chatCompletion(
        [{ role: "system", content: systemPrompt }, ...messages],
        { maxTokens: 700, temperature: 0.7 },
      );
      reply = r.text;
      provider = "openrouter";
    } catch {
      provider = "fallback";
    }
  }

  let mentioned: SearchableComic[] = [];
  if (reply) {
    // Sửa tên truyện viết sai dấu về tên đúng trong kho và lấy đúng
    // các truyện được nhắc (qua mã hoặc qua tên) theo thứ tự lời văn,
    // để thẻ kèm theo không thừa/thiếu so với câu trả lời.
    const fixed = fixChatbotReply(
      reply,
      candidates.map((i) => ({ slug: i.comic.slug, title: i.comic.title })),
    );
    reply = fixed.reply;
    mentioned = fixed.mentionedSlugs
      .map((slug) => bySlug.get(slug))
      .filter((x): x is SearchableComic => Boolean(x));
  }
  if (!reply) {
    provider = "fallback";
    const top = candidates.slice(0, 4);
    reply =
      `Mình gợi ý mấy truyện hợp với "${lastQuestion.slice(0, 80)}" nè: ` +
      top.map((i) => i.comic.title).join(", ") +
      ". Bạn bấm vào thẻ truyện bên dưới để đọc thử nhé. Muốn gu khác (hành động, ngôn tình, tu tiên...) cứ nhắn mình!";
    mentioned = top;
  }
  // Model trả lời mà không nhắc truyện nào nhận diện được: kèm 2 ứng
  // viên khớp nhất thay vì 4 thẻ thừa không liên quan lời văn.
  if (mentioned.length === 0) mentioned = candidates.slice(0, 2);

  return NextResponse.json({
    ok: true,
    reply,
    provider,
    comics: mentioned.slice(0, 4).map(comicCard),
  });
}
